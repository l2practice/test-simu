import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDownUp, CalendarSync, Footprints, GripVertical, Plus, Route, TrainFront } from 'lucide-react'
import type { Activity, ActivityType, Trip } from '../lib/types'
import { ACTIVITY_TYPES } from '../lib/types'
import { ACT_ICON, FormSheet, Out, Screen, Spinner, Tabs, TripSwitch } from '../ui/kit'
import { AdviceCards, DayWeather, dur, TimelineItem } from '../ui/blocks'
import { activityFields, num } from '../ui/forms'
import { useT } from '../lib/i18n'
import { add, commit, opPatch, patch, toast, useColl, useNow, useSettings, useTrip } from '../lib/store'
import { cityOn, sortActivities } from '../lib/phase'
import { addDays, dateRange, fmtDate, zoned } from '../lib/time'
import { estimateTravel, isFixed, orderFor, reslot } from '../lib/plan'
import { useWeather } from '../lib/wx'
import { mapsDay, mapsDirections } from '../lib/search'

const MapView = lazy(() => import('../ui/MapView'))

/** Turns form values into activity fields. Shared by create and edit. */
export const toActivity = (v: Record<string, any>): Partial<Activity> => ({ ...v, reminderMin: num(v.reminderMin), order: orderFor(v.startTime) })

export function Plan({ trip }: { trip: Trip }) {
  const { t, lang } = useT(), [q, setQ] = useSearchParams(), now = useNow(), settings = useSettings()
  const acts = useColl('itineraryActivities'), today = zoned(now, trip.timeZone).date
  const days = useMemo(() => [...new Set([...dateRange(trip.startDate, trip.endDate), ...acts.map((a) => a.date)])].sort(), [trip, acts])
  const date = q.get('date') && days.includes(q.get('date')!) ? q.get('date')! : days.includes(today) ? today : days[0]
  const view = (q.get('view') as 'day' | 'calendar' | 'map') || 'day'
  const set = (o: Record<string, string>) => setQ((p) => { const n = new URLSearchParams(p); n.delete('new'); for (const [k, v] of Object.entries(o)) n.set(k, v); return n }, { replace: true })
  const day = sortActivities(acts.filter((a) => a.date === date)), city = cityOn(trip, acts, date)
  const wx = useWeather(city?.lat ? (city as never) : null, trip)
  const [sorting, setSorting] = useState(false)
  const type = q.get('new'), creating = !!type
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = strip.current?.querySelector<HTMLElement>('[aria-current]'); if (el && strip.current) strip.current.scrollTo({ left: el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2 }) }, [date, view])
  const stops = day.filter((a) => a.status !== 'skipped' && a.type !== 'flight').map((a) => [a.place ?? a.title, a.city].filter(Boolean).join(', '))
  return (
    <Screen wide={view !== 'day'} title={t('plan.title')} right={<Link to="/calendar" className="icon-btn" aria-label={t('cal.title')}><CalendarSync size={21} strokeWidth={1.6} /></Link>}>
      <div className="-mt-2 mb-4"><TripSwitch /></div>
      <Tabs label={t('plan.view')} value={view} onChange={(v) => set({ view: v })} options={[['day', t('plan.day')], ['calendar', t('plan.calendar')], ['map', t('plan.map')]]} />
      {view !== 'calendar' && (
        <div ref={strip} className="no-bar relative -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1">
          {days.map((d) => <button key={d} aria-current={d === date ? 'date' : undefined} onClick={() => set({ date: d })} className={`min-h-[54px] w-[4.35rem] flex-none rounded-lg border leading-tight transition-colors ${d === date ? 'border-burgundy bg-burgundy text-ivory' : d === today ? 'border-burgundy text-burgundy' : 'border-[#cfc4b1] text-slate'}`}>{fmtDate(d, lang, { weekday: 'short' })}<br />{fmtDate(d, lang, { day: 'numeric', month: 'short' })}</button>)}
        </div>
      )}
      {view === 'calendar' ? <Month days={days} acts={acts} today={today} onPick={(d) => set({ view: 'day', date: d })} /> : <>
        <div className="mt-5 mb-3 flex flex-wrap items-baseline justify-between gap-x-4 border-b border-gold pb-2"><h2 className="text-[1.4rem] !text-burgundy"><em>{fmtDate(date, lang)}{city ? ` · ${city.name}` : ''}</em></h2><DayWeather w={wx.w} date={date} /></div>
        {view === 'map' ? <Suspense fallback={<Spinner label={t('plan.mapLoading')} />}><MapView day={day} trip={trip} city={city} /></Suspense>
          : sorting ? <SortDay day={day} onDone={() => setSorting(false)} /> : day.length ? <>
            <ol>{day.map((a, i) => <div key={a.id}><TimelineItem a={a} trip={trip} last={i === day.length - 1} /><Hop a={a} b={day[i + 1]} /></div>)}</ol>
            <div className="mt-3 space-y-3"><AdviceCards w={wx.w} date={date} day={day} max={1} to="/weather" /></div>
          </> : <p className="py-8 text-center text-mute">{t('plan.freeDay')}</p>}
        {!sorting && <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button className="btn btn-primary col-span-2" onClick={() => set({ new: 'sight', date })}><Plus size={19} />{t('plan.add')}</button>
          {day.length > 1 && view === 'day' && <button className="btn btn-line" onClick={() => setSorting(true)}><ArrowDownUp size={18} />{t('plan.reorder')}</button>}
          {stops.length > 1 && <Out href={mapsDay(stops)} className="btn btn-line"><Route size={18} />{t('plan.route')}</Out>}
        </div>}
      </>}
      <FormSheet open={creating} onClose={() => set({})} title={t('plan.add')} fields={activityFields(t, trip)}
        initial={{ title: '', type: ACTIVITY_TYPES.includes(type as ActivityType) ? type : 'sight', date: q.get('date') ?? date, startTime: '', endTime: '', city: city?.name ?? '', currency: trip.currency, reminderMin: String(settings.defaultActivityReminder), outdoor: ['sight', 'walk'].includes(type ?? ''), endDate: type === 'hotel' ? addDays(q.get('date') ?? date, 1) : '' }}
        onSubmit={(v) => { const a = add('itineraryActivities', toActivity(v)); set({ date: a.date }); toast(t('plan.added')) }} />
    </Screen>
  )
}

/** Travel between two consecutive stops: entered time if there is one, otherwise a marked estimate. */
function Hop({ a, b }: { a: Activity; b?: Activity }) {
  const { t } = useT()
  if (!b || a.status === 'skipped' || b.status === 'skipped' || ['flight', 'train'].includes(b.type)) return null
  const est = b.travelMin ? null : estimateTravel(a, b)
  if (!b.travelMin && (!est || est.km < 0.15)) return null
  const I = est?.walk ? Footprints : TrainFront
  return <li className="relative -mt-3 mb-2 list-none pl-[4.95rem]"><span className="absolute top-[-8px] bottom-[-12px] left-[5px] w-px bg-gold" aria-hidden /><Out href={mapsDirections([b.place ?? b.title, b.city].filter(Boolean).join(', '), [a.place ?? a.title, a.city].filter(Boolean).join(', '), est?.walk ? 'walking' : 'transit')} className="inline-flex min-h-[34px] items-center gap-1.5 text-[0.95rem] text-gold-ink"><I size={15} />{b.travelMin ? dur(t, b.travelMin) : t('plan.about', { m: dur(t, est!.min), km: est!.km.toFixed(1) })}</Out></li>
}

function SortDay({ day, onDone }: { day: Activity[]; onDone: () => void }) {
  const { t } = useT(), [ids, setIds] = useState(day.map((a) => a.id))
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const end = (e: DragEndEvent) => { if (e.over && e.active.id !== e.over.id) setIds((x) => arrayMove(x, x.indexOf(e.active.id as string), x.indexOf(e.over!.id as string))) }
  return <>
    <p className="mb-3 text-mute">{t('plan.sortHelp')}</p>
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}><SortableContext items={ids} strategy={verticalListSortingStrategy}><ul className="space-y-2">{ids.map((id) => { const a = day.find((x) => x.id === id); return a && <SortRow key={id} a={a} /> })}</ul></SortableContext></DndContext>
    <div className="mt-4 flex gap-2.5"><button className="btn btn-line flex-1" onClick={onDone}>{t('ui.cancel')}</button><button className="btn btn-primary flex-1" onClick={() => { const ch = reslot(day, ids), before = day.filter((a) => ch.some((c) => c.id === a.id)); void commit(ch.map((c) => opPatch('itineraryActivities', c.id, c.fields))); onDone(); if (ch.length) toast(t('plan.sorted'), { undo: () => void commit(before.map((a) => opPatch('itineraryActivities', a.id, { order: a.order, startTime: a.startTime, endTime: a.endTime }))) }) }}>{t('ui.save')}</button></div>
  </>
}
function SortRow({ a }: { a: Activity }) {
  const { t, lang } = useT(), trip = useTrip()!, fixed = isFixed(a), s = useSortable({ id: a.id }), days = dateRange(trip.startDate, trip.endDate)
  return <li ref={s.setNodeRef} style={{ transform: CSS.Translate.toString(s.transform), transition: s.transition }} className={`panel flex items-center gap-2 pr-3 ${s.isDragging ? 'relative z-10 shadow-lg' : ''}`}><button {...s.attributes} {...s.listeners} aria-label={t('plan.drag', { title: a.title })} className="grid h-14 w-11 flex-none cursor-grab touch-none place-items-center text-mute"><GripVertical size={20} /></button><span className="w-12 flex-none font-bold text-burgundy">{a.startTime ?? '·'}</span><span className="line-clamp-2 min-w-0 flex-1 py-1 leading-tight font-medium text-slate">{a.title}</span>{fixed ? <span className="flex-none text-[0.88rem] text-mute">{t('plan.fixed')}</span> : <select className="min-h-[44px] max-w-[6.4rem] flex-none bg-transparent text-right text-[0.95rem] text-burgundy" aria-label={t('plan.moveDay', { title: a.title })} value={a.date} onChange={(e) => { const date = e.target.value, from = a.date; void patch('itineraryActivities', a.id, { date }); toast(t('plan.movedTo', { title: a.title, d: fmtDate(date, lang) }), { undo: () => void patch('itineraryActivities', a.id, { date: from }) }) }}>{days.map((d) => <option key={d} value={d}>{fmtDate(d, lang, { day: 'numeric', month: 'short' })}</option>)}</select>}</li>
}

function Month({ days, acts, today, onPick }: { days: string[]; acts: Activity[]; today: string; onPick: (d: string) => void }) {
  const { lang, t } = useT(), dow = (d: string) => (new Date(d).getUTCDay() + 6) % 7
  const cells = dateRange(addDays(days[0], -dow(days[0])), addDays(days.at(-1)!, 6 - dow(days.at(-1)!)))
  return <div className="mt-4">
    <div className="grid grid-cols-7 text-center text-[0.9rem] text-mute">{cells.slice(0, 7).map((d) => <span key={d} className="py-1">{fmtDate(d, lang, { weekday: 'narrow' })}</span>)}</div>
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-[10px] border rule bg-line">{cells.map((d) => { const on = days.includes(d), list = sortActivities(acts.filter((a) => a.date === d && a.status !== 'skipped')); return (
      <button key={d} disabled={!on} onClick={() => onPick(d)} aria-label={`${fmtDate(d, lang)}: ${t('plan.count', { n: list.length })}`} className={`flex min-h-[92px] flex-col items-stretch gap-1 p-1.5 text-left align-top lg:min-h-[128px] ${on ? 'bg-paper hover:bg-sand' : 'bg-ivory text-mute/50'}`}>
        <span className={`self-start rounded px-1 font-serif text-[1.05rem] ${d === today ? 'bg-burgundy text-ivory' : ''}`}>{+d.slice(8)}</span>
        <span className="flex flex-wrap gap-0.5 md:hidden">{list.slice(0, 6).map((a) => { const I = ACT_ICON[a.type]; return <I key={a.id} size={13} strokeWidth={1.8} className="text-burgundy" /> })}</span>
        <span className="hidden flex-col gap-0.5 md:flex">{list.slice(0, 4).map((a) => <span key={a.id} className="truncate text-[0.86rem] leading-tight"><b className="text-burgundy">{a.startTime}</b> {a.title}</span>)}{list.length > 4 && <span className="text-[0.82rem] text-mute">+{list.length - 4}</span>}</span>
      </button>) })}</div>
  </div>
}
