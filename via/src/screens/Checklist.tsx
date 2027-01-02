import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Archive, ChevronRight, ClipboardList, Copy, FileText, Luggage, Pencil, Plane, Plus, Sparkles, Trash2, Wallet, type LucideIcon } from 'lucide-react'
import type { PackingItem, PrepTask, ReturnTask, Trip } from '../lib/types'
import { BAGS, PACK_CATEGORIES } from '../lib/types'
import { Bar, Check, Chips, Empty, FormSheet, Label, Notice, Ring, Screen, Sheet, Tabs, TripSwitch } from '../ui/kit'
import { TaskRow, useLinks, DocChip } from '../ui/blocks'
import { packFields, prepFields } from '../ui/forms'
import { dyn, useT } from '../lib/i18n'
import { add, commit, getRepo, newRecord, opSet, patch, remove, saveSettings, toast, useColl, useNow, useSettings, useStore } from '../lib/store'
import { readiness, RETURN_DEFAULTS, cityOn } from '../lib/phase'
import { suggestPacking, type PackDraft } from '../lib/packing'
import { zoned } from '../lib/time'
import { uid } from '../lib/make'
import { useWeather } from '../lib/wx'

type Tab = 'prep' | 'packing' | 'return'
export function Checklist({ trip }: { trip: Trip }) {
  const { t } = useT(), [q, setQ] = useSearchParams(), tab = (q.get('tab') as Tab) || 'prep'
  return (
    <Screen title={t('nav.checklist')}>
      <div className="-mt-2 mb-4"><TripSwitch /></div>
      <Tabs label={t('nav.checklist')} value={tab} onChange={(v) => setQ({ tab: v }, { replace: true })} options={[['prep', t('prep.title')], ['packing', t('pack.title')], ['return', t('ret.title')]]} />
      <div className="mt-6">{tab === 'prep' ? <Prep trip={trip} /> : tab === 'packing' ? <Packing trip={trip} /> : <Return trip={trip} />}</div>
    </Screen>
  )
}

const GROUPS: [string, LucideIcon, PrepTask['category'][]][] = [['documents', FileText, ['documents', 'insurance']], ['bookings', Plane, ['flights', 'accommodation', 'transport', 'reservations']], ['finance', Wallet, ['finance']], ['personal', ClipboardList, ['internet', 'apps', 'personal']]]

function Prep({ trip }: { trip: Trip }) {
  const { t } = useT(), tasks = useColl('preparationTasks'), pack = useColl('packingItems'), now = useNow()
  const [f, setF] = useState<'all' | 'open' | 'late' | string>('open'), [edit, setEdit] = useState<PrepTask | 'new' | null>(null)
  const today = zoned(now, trip.homeTimeZone).date, late = tasks.filter((x) => !x.done && x.deadline && x.deadline < today)
  const cats = GROUPS.find((g) => g[0] === f)?.[2]
  const list = tasks.filter((x) => (f === 'all' ? true : f === 'open' ? !x.done : f === 'late' ? late.includes(x) : cats!.includes(x.category))).sort((a, b) => +a.done - +b.done || (a.deadline ?? '9').localeCompare(b.deadline ?? '9'))
  const cur = edit && edit !== 'new' ? tasks.find((x) => x.id === edit.id) ?? null : null, docs = useLinks(cur?.id)
  return <>
    <div className="flex items-center gap-5"><Ring value={readiness(tasks, pack)} caption={t('prep.ready')} />
      <ul className="min-w-0 flex-1 divide-y divide-line border-l rule pl-4">{GROUPS.map(([k, I, c]) => { const g = tasks.filter((x) => c.includes(x.category)); return <li key={k}><button className="flex min-h-[42px] w-full items-center gap-2 text-left" onClick={() => setF(k)}><I size={18} strokeWidth={1.5} className="flex-none text-burgundy" /><span className="min-w-0 flex-1 leading-tight text-slate">{dyn(t, 'group', k)}</span><span className="text-mute">{g.filter((x) => x.done).length} / {g.length}</span><ChevronRight size={15} /></button></li> })}</ul></div>
    {late.length > 0 && f !== 'late' && <button className="mt-5 block w-full text-left" onClick={() => setF('late')}><Notice icon={ClipboardList} title={t('prep.lateN', { n: late.length })}>{late.slice(0, 2).map((x) => x.title).join(', ')}</Notice></button>}
    <div className="mt-5"><Chips label={t('ui.filter')} value={f} onChange={setF} options={[['open', t('prep.open')], ['all', t('ui.all')], ...(late.length ? [['late', t('prep.overdue')] as [string, string]] : []), ...GROUPS.map((g): [string, string] => [g[0], dyn(t, 'group', g[0])])]} /></div>
    <section className="mt-4"><Label>{t('prep.tasks')}</Label>{list.length ? <ul>{list.map((x) => <TaskRow key={x.id} task={x} onEdit={() => setEdit(x)} />)}</ul> : tasks.length ? <p className="py-3 text-mute">{f === 'open' ? t('prep.allDone') : t('prep.noneHere')}</p> : <Empty icon={ClipboardList} title={t('prep.emptyTitle')} text={t('prep.emptyText')}><button className="btn btn-primary" onClick={() => void seedPrep(trip, t)}>{t('prep.starter')}</button></Empty>}</section>
    <button className="btn btn-line mt-4 w-full !border-burgundy !text-burgundy" onClick={() => setEdit('new')}><Plus size={19} />{t('prep.add')}</button>
    <FormSheet key={edit === 'new' ? 'new' : cur?.id ?? 'none'} open={!!edit} onClose={() => setEdit(null)} title={cur ? t('prep.edit') : t('prep.add')} fields={prepFields(t)} initial={cur ?? { title: '', category: 'personal', priority: 'normal', deadline: '' }}
      extra={cur ? <button type="button" className="btn btn-line" aria-label={t('ui.delete')} onClick={() => { remove('preparationTasks', cur.id, t('ui.deleted')); setEdit(null) }}><Trash2 size={18} /></button> : undefined}
      onSubmit={(v) => { if (cur) void patch('preparationTasks', cur.id, v); else add('preparationTasks', v) }} />
    {cur && docs.length > 0 && <section className="mt-5"><Label>{cur.title}</Label>{docs.map((d) => <DocChip key={d.id} doc={d} />)}</section>}
  </>
}

/** A sensible first checklist, with deadlines counted back from departure. */
export function seedPrep(trip: Trip, t: ReturnType<typeof useT>['t']) {
  const back = (n: number) => new Date(Math.max(Date.parse(trip.startDate) - n * 864e5, Date.parse(zoned(Date.now(), trip.homeTimeZone).date))).toISOString().slice(0, 10)
  const abroad = trip.timeZone !== trip.homeTimeZone || trip.currency !== trip.homeCurrency
  const list: [string, PrepTask['category'], number, PrepTask['priority'], number][] = [
    ...(abroad ? [['passport', 'documents', 60, 'high', 10], ['visa', 'documents', 30, 'high', 90], ['insurance', 'insurance', 14, 'normal', 30], ['currency', 'finance', 4, 'normal', 45], ['esim', 'internet', 5, 'normal', 20]] as typeof list : []),
    ['flights', 'flights', 45, 'high', 45], ['hotels', 'accommodation', 30, 'high', 60], ['localTransport', 'transport', 14, 'normal', 30], ['restaurants', 'reservations', 14, 'low', 30], ['apps', 'apps', 3, 'low', 20], ['cover', 'personal', 14, 'high', 30],
  ]
  return commit(list.map(([k, category, n, priority, estimateMin]) => opSet('preparationTasks', newRecord('preparationTasks', { title: dyn(t, 'seed', k), category, priority, estimateMin, deadline: back(n) }, trip))))
}

function Packing({ trip }: { trip: Trip }) {
  const { t, lang } = useT(), items = useColl('packingItems'), acts = useColl('itineraryActivities'), settings = useSettings(), trips = useStore((s) => s.trips)
  const [bag, setBag] = useState<PackingItem['bag']>('carryon'), [edit, setEdit] = useState<PackingItem | 'new' | null>(null), [sug, setSug] = useState<PackDraft[] | null>(null), [pick, setPick] = useState<Set<string>>(new Set()), [tpl, setTpl] = useState(false)
  const city = cityOn(trip, acts, trip.startDate), { w } = useWeather(city?.lat ? (city as never) : null, trip)
  const packed = items.filter((i) => i.packed).length, mine = items.filter((i) => i.bag === bag), cur = edit && edit !== 'new' ? items.find((x) => x.id === edit.id) : null
  const addMany = (list: Pick<PackingItem, 'name' | 'quantity' | 'category' | 'bag'>[]) => { const have = new Set(items.map((i) => i.name.toLowerCase())); const fresh = list.filter((x) => !have.has(x.name.toLowerCase())); void commit(fresh.map(({ name, quantity, category, bag }) => opSet('packingItems', newRecord('packingItems', { name, quantity, category, bag }, trip)))); toast(t('pack.added', { n: fresh.length })) }
  return <>
    <div className="flex items-end justify-between gap-4"><p className="text-mute">{t('pack.progress')}</p><p className="font-serif text-[1.3rem] text-slate">{packed} / {items.length}</p></div>
    <div className="mt-1.5 mb-5"><Bar value={items.length ? (100 * packed) / items.length : 0} label={t('pack.progress')} /></div>
    <Tabs label={t('f.bag')} value={bag} onChange={setBag} options={BAGS.map((b) => [b, `${dyn(t, 'bag', b)} (${items.filter((i) => i.bag === b).length})`])} />
    {!items.length && <Empty icon={Luggage} title={t('pack.emptyTitle')} text={t('pack.emptyText')} />}
    {PACK_CATEGORIES.map((c) => { const g = mine.filter((i) => i.category === c); return g.length > 0 && <section key={c} className="mt-5"><Label>{dyn(t, 'pack', c)}</Label><ul>{g.map((i) => (
      <li key={i.id} className="flex items-center gap-1 border-b rule"><Check on={i.packed} label={i.name} onChange={(v) => void patch('packingItems', i.id, { packed: v, ...(v ? { prepared: true } : {}) })} /><button className="flex min-h-[46px] min-w-0 flex-1 items-center gap-2 py-1 text-left" onClick={() => setEdit(i)}><span className={`min-w-0 flex-1 leading-snug ${i.packed ? 'text-mute' : 'text-slate'}`}>{i.name}{i.quantity > 1 && <span className="text-mute"> × {i.quantity}</span>}{(i.traveller || (i.prepared && !i.packed)) && <span className="block text-[0.9rem] text-gold-ink">{[i.traveller, i.prepared && !i.packed && t('pack.readyToPack')].filter(Boolean).join(' · ')}</span>}</span><Pencil size={15} className="flex-none text-mute" /></button></li>))}</ul></section> })}
    <div className="mt-6 grid grid-cols-2 gap-2.5">
      <button className="btn btn-line col-span-2 !border-burgundy !text-burgundy" onClick={() => setEdit('new')}><Plus size={19} />{t('pack.add')}</button>
      <button className="btn btn-quiet" onClick={() => { const s = suggestPacking(trip, acts, w, items, lang); setSug(s); setPick(new Set(s.map((x) => x.name))) }}><Sparkles size={18} />{t('pack.suggest')}</button>
      <button className="btn btn-quiet" onClick={() => setTpl(true)}><Archive size={18} />{t('pack.templates')}</button>
    </div>
    <FormSheet key={edit === 'new' ? 'new' : cur?.id ?? 'none'} open={!!edit} onClose={() => setEdit(null)} title={cur ? t('pack.edit') : t('pack.add')} fields={packFields(t, trip)} initial={cur ?? { name: '', quantity: 1, category: 'other', bag, traveller: '' }}
      extra={cur ? <button type="button" className="btn btn-line" aria-label={t('ui.delete')} onClick={() => { remove('packingItems', cur.id, t('ui.deleted')); setEdit(null) }}><Trash2 size={18} /></button> : undefined}
      onSubmit={(v) => { v.quantity ??= 1; if (cur) void patch('packingItems', cur.id, v); else add('packingItems', v) }} />
    <Sheet open={!!sug} onClose={() => setSug(null)} title={t('pack.suggest')} footer={<button className="btn btn-primary flex-1" disabled={!pick.size} onClick={() => { addMany(sug!.filter((x) => pick.has(x.name))); setSug(null) }}>{t('pack.addN', { n: pick.size })}</button>}>
      <p className="mb-2 text-mute">{w ? t('pack.basis') : t('pack.noBasis')}</p>
      {sug?.length ? <ul className="divide-y divide-line">{sug.map((s) => <li key={s.name} className="flex items-center gap-1"><Check on={pick.has(s.name)} label={s.name} onChange={(v) => setPick((p) => { const n = new Set(p); if (v) n.add(s.name); else n.delete(s.name); return n })} /><span className="py-2 leading-snug"><span className="text-slate">{s.name}{s.quantity > 1 && ` × ${s.quantity}`}</span><span className="block text-[0.94rem] text-mute">{s.why} · {dyn(t, 'bag', s.bag)}</span></span></li>)}</ul> : <p>{t('pack.allCovered')}</p>}
    </Sheet>
    <Sheet open={tpl} onClose={() => setTpl(false)} title={t('pack.templates')}>
      <button className="btn btn-line w-full" disabled={!items.length} onClick={() => { const name = prompt(t('pack.tplName'), trip.title)?.trim(); if (name) { void saveSettings({ packingTemplates: [...settings.packingTemplates, { id: uid(), name, items: items.map(({ name, quantity, category, bag }) => ({ name, quantity, category, bag })) }] }); toast(t('pack.tplSaved')) } }}><Plus size={18} />{t('pack.tplSave')}</button>
      {settings.packingTemplates.length > 0 && <ul className="mt-4 divide-y divide-line">{settings.packingTemplates.map((x) => <li key={x.id} className="flex items-center gap-2"><button className="min-h-[50px] flex-1 text-left" onClick={() => { addMany(x.items); setTpl(false) }}><b className="text-slate">{x.name}</b><span className="text-mute"> · {t('ui.items', { n: x.items.length })}</span></button><button className="icon-btn" aria-label={`${t('ui.delete')} ${x.name}`} onClick={() => void saveSettings({ packingTemplates: settings.packingTemplates.filter((y) => y.id !== x.id) })}><Trash2 size={18} /></button></li>)}</ul>}
      {trips.length > 1 && <><h3 className="mt-6 text-[1.15rem]">{t('pack.fromTrip')}</h3><ul className="divide-y divide-line">{trips.filter((x) => x.id !== trip.id).map((x) => <li key={x.id}><button className="flex min-h-[48px] w-full items-center gap-2 text-left text-slate" onClick={async () => { const d = await getRepo().readTrip(x.id); addMany(d.packingItems as PackingItem[]); setTpl(false) }}><Copy size={16} />{x.title}</button></li>)}</ul></>}
    </Sheet>
  </>
}

export const seedReturn = (trip: Trip, t: ReturnType<typeof useT>['t']) => commit(RETURN_DEFAULTS.map((key, order) => opSet('returnTasks', newRecord('returnTasks', { key, title: dyn(t, 'retseed', key), order }, trip))))

function Return({ trip }: { trip: Trip }) {
  const { t } = useT(), tasks = useColl('returnTasks'), [edit, setEdit] = useState<ReturnTask | 'new' | null>(null)
  const cur = edit && edit !== 'new' ? tasks.find((x) => x.id === edit.id) : null
  const fields = [{ name: 'title', label: t('f.title'), required: true }, { name: 'due', label: t('f.deadline'), type: 'date' as const }, { name: 'notes', label: t('f.notes'), type: 'textarea' as const }]
  return <>
    {tasks.length ? <><Label right={<span className="text-mute">{t('ret.progress', { a: tasks.filter((x) => x.done).length, b: tasks.length })}</span>}>{t('ret.checklist')}</Label><ul>{[...tasks].sort((a, b) => a.order - b.order).map((x) => <ReturnRow key={x.id} x={x} onEdit={() => setEdit(x)} />)}</ul></> : <Empty icon={Luggage} title={t('ret.emptyTitle')} text={t('ret.emptyText')}><button className="btn btn-primary" onClick={() => void seedReturn(trip, t)}>{t('ret.create')}</button></Empty>}
    <button className="btn btn-line mt-4 w-full !border-burgundy !text-burgundy" onClick={() => setEdit('new')}><Plus size={19} />{t('prep.add')}</button>
    <FormSheet key={edit === 'new' ? 'new' : cur?.id ?? 'none'} open={!!edit} onClose={() => setEdit(null)} title={cur ? t('prep.edit') : t('prep.add')} fields={fields} initial={cur ?? { title: '' }} extra={cur ? <button type="button" className="btn btn-line" aria-label={t('ui.delete')} onClick={() => { remove('returnTasks', cur.id, t('ui.deleted')); setEdit(null) }}><Trash2 size={18} /></button> : undefined} onSubmit={(v) => { if (cur) void patch('returnTasks', cur.id, v); else add('returnTasks', { ...v, order: tasks.length }) }} />
  </>
}
function ReturnRow({ x, onEdit }: { x: ReturnTask; onEdit: () => void }) {
  const docs = useLinks(x.id)
  return <li className="border-b rule"><div className="flex items-center gap-1"><Check on={x.done} label={x.title} onChange={(v) => void patch('returnTasks', x.id, { done: v })} /><button className={`min-h-[48px] flex-1 text-left leading-snug ${x.done ? 'text-mute line-through' : 'text-slate'}`} onClick={onEdit}>{x.title}{x.notes && <span className="block text-[0.92rem] text-mute">{x.notes}</span>}</button></div>{docs.length > 0 && <div className="pb-2 pl-9">{docs.map((d) => <DocChip key={d.id} doc={d} />)}</div>}</li>
}
