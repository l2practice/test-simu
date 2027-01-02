import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BookOpen, Check, Copy, Link2, MapPin, Navigation, Pencil, Plus, Search, SkipForward, Trash2, Undo2, Unlink } from 'lucide-react'
import type { Trip } from '../lib/types'
import { Empty, FormSheet, Label, Out, Photo, Screen, Sheet } from '../ui/kit'
import { AdviceCards, DayWeather, DocChip, dur, useLinks, usePhoto } from '../ui/blocks'
import { activityFields } from '../ui/forms'
import { toActivity } from './Plan'
import { dyn, useT } from '../lib/i18n'
import { add, commit, opDel, opSet, patch, remove, toast, useColl } from '../lib/store'
import { link } from '../lib/docs'
import { fmtDate } from '../lib/time'
import { mapsDirections, topicUrl } from '../lib/search'
import { money } from '../lib/fx'
import { useWeather } from '../lib/wx'

export function ActivityScreen({ trip }: { trip: Trip }) {
  const { id } = useParams(), { t, lang } = useT(), nav = useNavigate()
  const acts = useColl('itineraryActivities'), a = acts.find((x) => x.id === id) ?? null
  const docs = useLinks(id), allDocs = useColl('documents'), links = useColl('documentLinks'), dest = useColl('destinations'), photo = usePhoto(a, trip)
  const [edit, setEdit] = useState(false), [linking, setLinking] = useState(false)
  const city = trip.cities.find((c) => c.name === a?.city) ?? trip.cities[0] ?? null, wx = useWeather(city?.lat ? city : null, trip)
  if (!a) return <Screen back title=""><Empty icon={MapPin} title={t('act.gone')}><Link to="/plan" className="btn btn-primary">{t('nav.plan')}</Link></Empty></Screen>
  const guide = dest.find((d) => d.id === a.destinationId || d.name === a.place || d.name === a.title), where = [a.place ?? a.title, a.address ?? a.city].filter(Boolean).join(', ')
  const openGuide = () => { if (guide) return nav(`/guide/${guide.id}`); const d = add('destinations', { name: a.place ?? a.title, city: a.city, lat: a.lat, lon: a.lon }); void patch('itineraryActivities', a.id, { destinationId: d.id }); nav(`/guide/${d.id}`) }
  const setStatus = (status: typeof a.status) => { const old = a.status; void patch('itineraryActivities', a.id, { status }); toast(dyn(t, 'statusToast', status), { undo: () => void patch('itineraryActivities', a.id, { status: old }) }) }
  const facts: [string, React.ReactNode][] = ([
    [t('f.place'), a.place], [t('f.address'), a.address], [t('f.duration0'), a.durationMin && dur(t, a.durationMin)], [t('f.transport'), a.transport], [t('f.travel0'), a.travelMin && dur(t, a.travelMin)],
    [t('f.ref'), a.bookingRef && <b className="tracking-wide">{a.bookingRef}</b>], [t('f.checkout'), a.endDate && fmtDate(a.endDate, lang)], [t('f.cost'), a.cost && money(a.cost, a.currency ?? trip.currency, lang)], [t('f.tz'), a.timeZone !== trip.timeZone && a.timeZone], [t('f.reminder'), a.reminderMin !== null && (a.reminderMin ? t('act.before', { m: dur(t, a.reminderMin) }) : t('rem.atTime'))],
  ] as [string, React.ReactNode][]).filter(([, v]) => v)
  return (
    <Screen back right={<button className="icon-btn" aria-label={t('ui.edit')} onClick={() => setEdit(true)}><Pencil size={20} strokeWidth={1.6} /></button>}
      hero={<div className="relative isolate lg:mx-5 lg:overflow-hidden lg:rounded-xl"><Photo src={photo} className="absolute inset-0 -z-10 size-full" /><div className="scrim absolute inset-0 -z-10" /><div className="flex min-h-[230px] flex-col justify-end px-5 pb-4 text-white"><p className="eyebrow">{dyn(t, 'act', a.type)}{a.city ? ` · ${a.city}` : ''}</p><h1 className="mt-1 text-[2.1rem] leading-[1.08] !text-white">{a.title}</h1></div></div>}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-gold py-3.5"><p className="font-serif text-[1.25rem] text-burgundy">{fmtDate(a.date, lang)}{a.startTime ? `, ${a.startTime}${a.endTime ? `–${a.endTime}` : ''}` : ''}</p><DayWeather w={wx.w} date={a.date} /></div>
      {a.status !== 'planned' && <p className="mt-3 font-medium text-gold-ink">{dyn(t, 'status', a.status)}</p>}
      <section className="mt-4"><Label right={<button className="inline-flex min-h-[40px] items-center gap-1.5 text-burgundy" onClick={() => setLinking(true)}><Link2 size={17} />{t('act.link')}</button>}>{t('act.docs')}</Label>{docs.length ? docs.map((d) => <DocChip key={d.id} doc={d} />) : <p className="text-mute">{t('act.noDocs')}</p>}</section>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Out href={mapsDirections(where, null, 'transit')} className="btn btn-primary"><Navigation size={18} />{t('act.go')}</Out>
        <button className="btn btn-line" onClick={openGuide}><BookOpen size={18} />{t('act.guide')}</button>
        {a.status === 'planned' ? <><button className="btn btn-line" onClick={() => setStatus('done')}><Check size={18} />{t('act.markDone')}</button><button className="btn btn-line" onClick={() => setStatus('skipped')}><SkipForward size={18} />{t('act.skip')}</button></> : <button className="btn btn-line col-span-2" onClick={() => setStatus('planned')}><Undo2 size={18} />{t('act.reopen')}</button>}
      </div>
      <div className="mt-4 space-y-3"><AdviceCards w={wx.w} date={a.date} day={[a]} max={1} /></div>
      {facts.length > 0 && <dl className="mt-5 border-t rule">{facts.map(([k, v]) => <div key={k} className="flex gap-4 border-b rule py-2.5"><dt className="w-[8.5rem] flex-none text-mute">{k}</dt><dd className="min-w-0 flex-1 text-slate">{v}</dd></div>)}</dl>}
      {a.notes && <p className="mt-4 whitespace-pre-line">{a.notes}</p>}
      <section className="mt-5"><Label>{t('search.quick')}</Label><div className="flex flex-wrap gap-2 pt-1">{(['hours', 'prices', 'restaurants', 'transit'] as const).map((k) => <Out key={k} href={topicUrl(k, a.place ?? a.title, a.city, lang)} className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-sand px-3.5 text-slate"><Search size={15} className="text-burgundy" />{dyn(t, 'topic', k)}</Out>)}</div></section>
      <div className="mt-7 flex flex-wrap gap-x-5 border-t rule pt-2">
        <button className="inline-flex min-h-[44px] items-center gap-1.5 text-slate" onClick={() => { const { id: _i, createdAt: _c, updatedAt: _u, calendarEventId: _e, calendarHash: _h, importMeta: _m, ...copy } = a; const n = add('itineraryActivities', { ...copy, status: 'planned', bookingRef: null }); toast(t('act.copied')); nav(`/activity/${n.id}`, { replace: true }) }}><Copy size={17} />{t('ui.duplicate')}</button>
        <button className="inline-flex min-h-[44px] items-center gap-1.5 text-burgundy" onClick={() => { remove('itineraryActivities', a.id, t('act.deleted')); nav('/plan', { replace: true }) }}><Trash2 size={17} />{t('ui.delete')}</button>
      </div>
      <FormSheet open={edit} onClose={() => setEdit(false)} title={t('act.edit')} fields={activityFields(t, trip)} initial={{ ...a, currency: a.currency ?? trip.currency, reminderMin: a.reminderMin === null ? '' : String(a.reminderMin) }}
        onSubmit={(v) => {
          // Write only what changed, so an edit here never overwrites a different field changed on another device.
          const next = toActivity(v) as Record<string, unknown>, diff = Object.fromEntries(Object.entries(next).filter(([k, x]) => (x ?? null) !== ((a as unknown as Record<string, unknown>)[k] ?? null)))
          if (Object.keys(diff).length) void patch('itineraryActivities', a.id, diff)
          if (diff.startTime !== undefined || diff.date !== undefined) toast(t('act.moved'))
        }} />
      <Sheet open={linking} onClose={() => setLinking(false)} title={t('act.link')} footer={<Link to={`/vault/add?activity=${a.id}`} className="btn btn-primary flex-1"><Plus size={18} />{t('vault.add')}</Link>}>
        {allDocs.length ? <ul className="divide-y divide-line">{allDocs.map((d) => { const l = links.find((x) => x.documentId === d.id && x.targetId === a.id); return <li key={d.id}><button className="flex min-h-[52px] w-full items-center gap-3 py-2 text-left" onClick={() => void commit([l ? opDel('documentLinks', l.id) : opSet('documentLinks', link(d.id, 'activity', a.id, 'manual'))])}><span className="min-w-0 flex-1 leading-snug"><b className="block truncate text-slate">{d.name}</b><span className="text-mute">{dyn(t, 'doc', d.category)}</span></span><span className={`inline-flex items-center gap-1 ${l ? 'text-mute' : 'text-burgundy'}`}>{l ? <><Unlink size={16} />{t('act.unlink')}</> : <><Link2 size={16} />{t('act.linkThis')}</>}</span></button></li> })}</ul> : <p className="text-mute">{t('vault.empty')}</p>}
      </Sheet>
    </Screen>
  )
}
