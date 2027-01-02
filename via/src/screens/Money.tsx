import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bed, Bus, FileSpreadsheet, LifeBuoy, Paperclip, Pencil, Phone, Plane, Plus, ShoppingBag, Trash2, Utensils, Wallet, Ticket, type LucideIcon } from 'lucide-react'
import type { EmergencyInfo, Expense, Trip } from '../lib/types'
import { EXPENSE_CATEGORIES } from '../lib/types'
import { Bar, Empty, Ext, FormSheet, Label, Out, Screen, TripSwitch, type FieldDef } from '../ui/kit'
import { useLinks } from '../ui/blocks'
import { expenseFields } from '../ui/forms'
import { dyn, useT } from '../lib/i18n'
import { add, commit, opSet, patch, remove, saveTrip, toast, useColl, useNow, useStore } from '../lib/store'
import { getRates, money, type Rates } from '../lib/fx'
import { dateRange, fmtDate, zoned } from '../lib/time'
import { api } from '../lib/gas'
import { link, saveDraft, draft } from '../lib/docs'

const ICON: Record<Expense['category'], LucideIcon> = { flights: Plane, hotel: Bed, food: Utensils, transport: Bus, shopping: ShoppingBag, attractions: Ticket, misc: Wallet }
export const inTrip = (e: Expense, trip: Trip) => (e.currency === trip.currency ? e.amount : e.rate ? e.amount * e.rate : null)

export function Expenses({ trip }: { trip: Trip }) {
  const { t, lang } = useT(), list = useColl('expenses'), now = useNow(), mode = useStore((s) => s.mode), [edit, setEdit] = useState<Expense | 'new' | null>(null), [budget, setBudget] = useState(false), [all, setAll] = useState(false), [rates, setRates] = useState<Rates | null>(null), [pick, setPick] = useState<string | null>(null)
  useEffect(() => { void getRates(trip.currency).then(setRates) }, [trip.currency])
  // Entries made offline in another currency get their rate as soon as one is available.
  useEffect(() => { if (!rates) return; for (const e of list) if (e.currency !== trip.currency && !e.rate && rates.rates[e.currency]) void patch('expenses', e.id, { rate: 1 / rates.rates[e.currency], rateDate: rates.date }) }, [rates, list, trip.currency])
  const m = (n: number) => money(Math.round(n), trip.currency, lang)
  const real = list.filter((e) => !e.estimated), sum = (x: Expense[]) => x.reduce((s, e) => s + (inTrip(e, trip) ?? 0), 0), spent = sum(real), planned = sum(list.filter((e) => e.estimated)), unknown = list.filter((e) => inTrip(e, trip) === null)
  const cats = EXPENSE_CATEGORIES.map((c) => ({ c, v: sum(real.filter((e) => e.category === c)) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v)
  const days = useMemo(() => dateRange(trip.startDate, trip.endDate).map((d) => ({ d, v: sum(real.filter((e) => e.date === d)) })), [list, trip]), top = Math.max(1, ...days.map((d) => d.v)), peak = days.reduce((a, b) => (b.v > a.v ? b : a), days[0])
  const recent = [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), cur = edit && edit !== 'new' ? list.find((e) => e.id === edit.id) : null, docs = useLinks(cur?.id)
  const home = rates?.rates[trip.homeCurrency], shown = days.find((d) => d.d === pick)
  return (
    <Screen back title={t('exp.title')}>
      <div className="-mt-2 mb-4"><TripSwitch /></div>
      <button className="block w-full text-left" onClick={() => setBudget(true)}><span className="flex items-baseline justify-between gap-3"><span className="eyebrow text-slate">{t('exp.budget')}</span><span><b className="text-[1.15rem] text-slate">{m(spent)}</b>{trip.budget ? ` / ${m(trip.budget)}` : ''}</span></span><span className="mt-2 block"><Bar value={trip.budget ? (100 * spent) / trip.budget : 0} label={t('exp.budget')} /></span><span className={`mt-1.5 block ${trip.budget && spent > trip.budget ? 'font-medium text-burgundy' : 'text-mute'}`}>{trip.budget ? (spent > trip.budget ? t('exp.over', { v: m(spent - trip.budget) }) : t('exp.left', { p: Math.round((100 * spent) / trip.budget), v: m(trip.budget - spent) })) : t('exp.setBudget')}</span></button>
      {home && trip.homeCurrency !== trip.currency && <p className="mt-2 text-[0.95rem] text-mute">≈ {money(Math.round(spent * home), trip.homeCurrency, lang)}. {t('exp.rate', { a: `1 ${trip.currency} = ${home >= 10 ? home.toFixed(1) : home.toPrecision(3)} ${trip.homeCurrency}`, date: fmtDate(rates!.date, lang), src: rates!.source })}</p>}
      {planned > 0 && <p className="mt-1 text-mute">{t('exp.planned', { v: m(planned) })}</p>}{unknown.length > 0 && <p className="mt-1 text-burgundy">{t('exp.noRate', { n: unknown.length })}</p>}
      {!list.length ? <Empty icon={Wallet} title={t('exp.emptyTitle')} text={t('exp.emptyText')} /> : <>
        {cats.length > 0 && <section className="mt-6"><Label>{t('exp.byCat')}</Label><ul>{cats.map(({ c, v }) => { const I = ICON[c]; return <li key={c} className="border-b rule py-2.5"><div className="flex items-center gap-3"><I size={19} strokeWidth={1.5} className="flex-none text-slate" /><span className="flex-1 text-slate">{dyn(t, 'exp', c)}</span><span className="text-slate">{m(v)}</span><span className="w-12 text-right text-mute">{Math.round((100 * v) / spent)}%</span></div><div className="mt-1.5 ml-8 h-1.5" aria-hidden><div className="h-full rounded-r-[4px] bg-burgundy" style={{ width: `${(100 * v) / cats[0].v}%` }} /></div></li> })}</ul></section>}
        {spent > 0 && <section className="mt-6"><Label right={<span className="text-mute" aria-live="polite">{shown ? `${fmtDate(shown.d, lang)}: ${m(shown.v)}` : ''}</span>}>{t('exp.byDay')}</Label><div className="mt-5 flex h-32 items-end gap-[2px] border-b border-[#b9ad99]">{days.map(({ d, v }) => <button key={d} aria-label={`${fmtDate(d, lang)}: ${m(v)}`} title={`${fmtDate(d, lang)}: ${m(v)}`} onMouseEnter={() => setPick(d)} onMouseLeave={() => setPick(null)} onFocus={() => setPick(d)} onClick={() => setPick(d)} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">{d === peak.d && <span className={`absolute text-[0.85rem] whitespace-nowrap text-slate ${d === days[0].d ? 'left-0' : d === days[days.length - 1].d ? 'right-0' : ''}`} style={{ bottom: `calc(${(100 * v) / top}% + 2px)` }}>{m(v)}</span>}<span className={`w-full max-w-[26px] rounded-t-[4px] transition-colors ${pick && pick !== d ? 'bg-burgundy/45' : 'bg-burgundy'}`} style={{ height: `${(100 * v) / top}%` }} /></button>)}</div><div className="flex gap-[2px] text-center text-[0.85rem] text-mute">{days.map(({ d }, i) => <span key={d} className="min-w-0 flex-1">{days.length < 11 || i % Math.ceil(days.length / 8) === 0 ? +d.slice(8) : ''}</span>)}</div></section>}
        <section className="mt-6"><Label right={recent.length > 5 && <button className="min-h-[36px] text-burgundy" onClick={() => setAll(!all)}>{all ? t('ui.less') : t('ui.allN', { n: recent.length })}</button>}>{t('exp.recent')}</Label><ul>{recent.slice(0, all ? 999 : 5).map((e) => { const I = ICON[e.category]; return <li key={e.id}><button className="flex min-h-[56px] w-full items-center gap-3.5 border-b rule py-1.5 text-left" onClick={() => setEdit(e)}><I size={19} strokeWidth={1.5} className="flex-none text-slate" /><span className="min-w-0 flex-1 leading-snug"><span className="block truncate text-slate">{e.title}</span><span className="text-[0.94rem] text-mute">{fmtDate(e.date, lang, { day: 'numeric', month: 'short' })} · {dyn(t, 'exp', e.category)}{e.estimated ? ` · ${t('exp.est')}` : ''}</span></span><span className="text-right leading-snug text-slate">{money(e.amount, e.currency, lang)}{e.currency !== trip.currency && inTrip(e, trip) !== null && <span className="block text-[0.9rem] text-mute">≈ {m(inTrip(e, trip)!)}</span>}</span></button></li> })}</ul></section>
      </>}
      <button className="btn btn-primary mt-5 w-full" onClick={() => setEdit('new')}><Plus size={19} />{t('exp.add')}</button>
      {list.length > 0 && <button className="btn btn-line mt-2.5 w-full" onClick={async () => {
        const rows = [['Date', 'Title', 'Category', 'Amount', 'Currency', `In ${trip.currency}`, 'Rate', 'Rate date', 'Method', 'Location', 'Estimated'], ...recent.map((e) => [e.date, e.title, e.category, e.amount, e.currency, inTrip(e, trip) ?? '', e.currency === trip.currency ? 1 : e.rate ?? '', e.rateDate ?? '', e.method, e.location ?? '', e.estimated ? 'yes' : 'no'])]
        if (mode === 'live') { try { const r = await api.exportExpenses(`VIA · ${trip.title}`, rows); window.open(r.url, '_blank', 'noopener'); toast(t('exp.exported')) } catch (e) { toast((e as Error).message, { tone: 'error' }) } return }
        const csv = '\ufeff' + rows.map((r) => r.map((c) => { const s = String(c); return `"${(/^[=+\-@]/.test(s) && typeof c === 'string' ? "'" + s : s).replace(/"/g, '""')}"` }).join(',')).join('\r\n'), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `${trip.title} expenses.csv`; a.click()
      }}><FileSpreadsheet size={18} />{mode === 'live' ? t('exp.export') : t('exp.csv')}</button>}
      <FormSheet key={edit === 'new' ? 'new' : cur?.id ?? 'none'} open={!!edit} onClose={() => setEdit(null)} title={cur ? t('exp.edit') : t('exp.add')} fields={[...expenseFields(t, trip), ...(cur ? [{ name: '_r', label: t('exp.receipt'), render: () => <div>{docs.map((d) => <Link key={d.id} to={`/doc/${d.id}`} className="flex min-h-[40px] items-center gap-2 text-burgundy"><Paperclip size={16} />{d.name}</Link>)}<label className="btn btn-quiet w-full cursor-pointer"><Paperclip size={17} />{t('exp.attach')}<input type="file" className="sr-only" accept="image/*,application/pdf" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const d = await draft(f, f.name); d.category = 'other'; const r = await saveDraft(d, false); await commit([opSet('documentLinks', link(r.doc.id, 'expense', cur.id, 'manual'))]); toast(t('exp.attached')) } catch (x) { toast((x as Error).message, { tone: 'error' }) } }} /></label></div> } as FieldDef] : [])]}
        initial={cur ?? { title: '', amount: '', currency: trip.currency, category: 'food', date: zoned(now, trip.timeZone).date, method: 'card' }}
        extra={cur ? <button type="button" className="btn btn-line" aria-label={t('ui.delete')} onClick={() => { remove('expenses', cur.id, t('ui.deleted')); setEdit(null) }}><Trash2 size={18} /></button> : undefined}
        validate={(v) => (Number(v.amount) > 0 ? {} : { amount: t('exp.positive') }) as Record<string, string>}
        onSubmit={({ _r, ...v }) => { const r = v.currency === trip.currency ? 1 : rates?.rates[v.currency] ? 1 / rates.rates[v.currency] : null, f = { ...v, ...(cur && cur.currency === v.currency && cur.rate ? {} : { rate: r, rateDate: r === 1 ? v.date : rates?.date ?? null }) }; if (cur) void patch('expenses', cur.id, f); else add('expenses', f) }} />
      <FormSheet open={budget} onClose={() => setBudget(false)} title={t('exp.budget')} fields={[{ name: 'budget', label: `${t('exp.budget')} (${trip.currency})`, type: 'number', min: 0 }]} initial={{ budget: trip.budget ?? '' }} onSubmit={(v) => void saveTrip({ budget: v.budget }, trip.id).done} />
    </Screen>
  )
}

const KINDS = ['local', 'embassy', 'hotel', 'insurance', 'personal', 'phrase'] as const
/** National numbers from official tourism or government pages. Countries not listed are left for the traveller to fill in. */
const NATIONAL: Record<string, { list: [string, string, string][]; src: string; url: string }> = {
  JP: { list: [['police', '110', ''], ['ambulance', '119', '']], src: 'Japan National Tourism Organization', url: 'https://www.japan.travel/en/plan/emergencies/' },
  TW: { list: [['police', '110', ''], ['ambulance', '119', '']], src: 'Taiwan Tourism Administration', url: 'https://eng.taiwan.net.tw/' },
  KR: { list: [['police', '112', ''], ['ambulance', '119', '']], src: 'Korea Tourism Organization', url: 'https://english.visitkorea.or.kr/' },
  VN: { list: [['police', '113', ''], ['fire', '114', ''], ['medical', '115', '']], src: 'Cổng thông tin Chính phủ', url: 'https://chinhphu.vn/' },
}
export function Emergency({ trip }: { trip: Trip }) {
  const { t } = useT(), list = useColl('emergencyInfo'), acts = useColl('itineraryActivities'), [edit, setEdit] = useState<EmergencyInfo | 'new' | null>(null), cur = edit && edit !== 'new' ? list.find((e) => e.id === edit.id) : null
  const codes = [...new Set(trip.cities.map((c) => c.country).filter((c): c is string => !!c && !!NATIONAL[c]))], missing = codes.flatMap((c) => NATIONAL[c].list.filter(([, n]) => !list.some((e) => e.value === n)).map((x) => ({ c, x })))
  const hotels = acts.filter((a) => a.type === 'hotel' && !list.some((e) => e.label === a.place))
  const dial = (e: EmergencyInfo) => (e.kind !== 'phrase' && /^[+\d][\d\s()-]{2,}$/.test(e.value) ? `tel:${e.value.replace(/[^\d+]/g, '')}` : null)
  return (
    <Screen back title={t('sos.title')} sub={t('sos.sub')}>
      <div className="-mt-1 mb-4"><TripSwitch /></div>
      {!list.length && !missing.length && <Empty icon={LifeBuoy} title={t('sos.emptyTitle')} text={t('sos.emptyText')} />}
      {KINDS.map((k) => { const g = list.filter((e) => e.kind === k); return g.length > 0 && <section key={k} className="mb-6"><Label>{dyn(t, 'sos', k)}</Label><ul>{g.map((e) => { const d = dial(e); return <li key={e.id} className="flex items-center gap-2 border-b rule py-2"><div className="min-w-0 flex-1 leading-snug"><span className="text-mute">{e.label}</span><b className={`block break-words text-slate ${k === 'local' ? 'font-serif text-[1.7rem] leading-tight font-medium' : 'text-[1.15rem]'}`}>{e.value}</b>{e.detail && <span className="block">{e.detail}</span>}{e.sourceUrl ? <Out href={e.sourceUrl} className="text-[0.92rem] text-mute underline underline-offset-2">{t('sos.source')}: {e.sourceTitle ?? e.sourceUrl} <Ext /></Out> : ['local', 'embassy'].includes(k) && <span className="text-[0.92rem] text-burgundy">{t('sos.noSource')}</span>}</div>{d && <a href={d} className="btn btn-primary !min-h-[48px]" aria-label={`${t('sos.call')} ${e.label}`}><Phone size={19} />{t('sos.call')}</a>}<button className="icon-btn" aria-label={`${t('ui.edit')} ${e.label}`} onClick={() => setEdit(e)}><Pencil size={17} /></button></li> })}</ul></section> })}
      <div className="grid gap-2.5">{missing.length > 0 && <button className="btn btn-primary" onClick={() => missing.forEach(({ c, x }) => add('emergencyInfo', { kind: 'local', label: `${dyn(t, 'sosn', x[0])}${codes.length > 1 ? ` (${c})` : ''}`, value: x[1], sourceTitle: NATIONAL[c].src, sourceUrl: NATIONAL[c].url }))}>{t('sos.addNational')}</button>}{hotels.length > 0 && <button className="btn btn-line" onClick={() => hotels.forEach((h) => add('emergencyInfo', { kind: 'hotel', label: h.place ?? h.title, value: h.address ?? h.place ?? h.title, detail: h.city }))}>{t('sos.addHotels')}</button>}<button className="btn btn-line" onClick={() => setEdit('new')}><Plus size={19} />{t('sos.add')}</button></div>
      <p className="mt-4 text-mute">{t('sos.offline')}</p>
      <FormSheet key={edit === 'new' ? 'new' : cur?.id ?? 'none'} open={!!edit} onClose={() => setEdit(null)} title={cur ? t('ui.edit') : t('sos.add')} initial={cur ?? { kind: 'embassy' }} fields={[{ name: 'kind', label: t('f.type'), type: 'select', options: KINDS.map((k) => [k, dyn(t, 'sos', k)]) }, { name: 'label', label: t('f.name'), required: true }, { name: 'value', label: t('sos.value'), required: true }, { name: 'detail', label: t('f.notes'), type: 'textarea' }, { name: 'sourceTitle', label: t('sos.srcName'), show: (v) => ['local', 'embassy'].includes(v.kind) }, { name: 'sourceUrl', label: t('sos.srcUrl'), type: 'url', show: (v) => ['local', 'embassy'].includes(v.kind), hint: t('sos.srcHint') }]}
        extra={cur ? <button type="button" className="btn btn-line" aria-label={t('ui.delete')} onClick={() => { remove('emergencyInfo', cur.id, t('ui.deleted')); setEdit(null) }}><Trash2 size={18} /></button> : undefined} onSubmit={(v) => { if (v.sourceUrl && !/^https?:\/\//.test(v.sourceUrl)) v.sourceUrl = null; if (cur) void patch('emergencyInfo', cur.id, v); else add('emergencyInfo', v) }} />
    </Screen>
  )
}
