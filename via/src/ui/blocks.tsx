import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AlarmClock, CalendarCheck, CalendarClock, CalendarPlus, CalendarX2, ChevronRight, Flame, Paperclip, PlaneLanding, PlaneTakeoff, Moon, ShieldCheck, Snowflake, Ticket, Umbrella, Wind, X, type LucideIcon } from 'lucide-react'
import type { Activity, PrepTask, TravelDoc, Trip, WeatherData } from '../lib/types'
import { ACT_ICON, Check, Sheet, SkyIcon } from './kit'
import { dyn, useT, type TFn } from '../lib/i18n'
import { add, commit, newRecord, opSet, patch, saveSettings, toast, useColl, useNow, useSettings, useStore } from '../lib/store'
import { blockTime, calendarPrefs, refreshCalendar, useCal } from '../lib/calstore'
import { bookingsToImport, flightGaps, nightsWithoutHotel, prepSlots, tightReturn, tripConflicts, type PrepSlot } from '../lib/calendar'
import { fmtDate, fmtStamp, zoned } from '../lib/time'
import { advise, dayOf, type Advice } from '../lib/weather'
import { orderFor } from '../lib/plan'

export function useLinks(targetId: string | undefined): TravelDoc[] {
  const links = useColl('documentLinks'), docs = useColl('documents')
  return useMemo(() => links.filter((l) => l.targetId === targetId).map((l) => docs.find((d) => d.id === l.documentId)).filter((d): d is TravelDoc => !!d), [links, docs, targetId])
}
export function useUnlinked(): TravelDoc[] {
  const links = useColl('documentLinks'), docs = useColl('documents')
  return useMemo(() => docs.filter((d) => !links.some((l) => l.documentId === d.id)), [links, docs])
}

export function usePhoto(a: Activity | null, trip: Trip | null) {
  const dest = useColl('destinations')
  if (!a) return trip?.cover ?? null
  return dest.find((d) => d.id === a.destinationId)?.photos[0] ?? dest.find((d) => d.photos[0] && (d.name === a.place || d.name === a.title))?.photos[0] ?? dest.find((d) => d.city === a.city && d.photos[0])?.photos[0] ?? trip?.cover ?? null
}

/** Linked ticket: one tap from the itinerary to the actual document. */
export function DocChip({ doc }: { doc: TravelDoc }) {
  const { t, lang } = useT()
  const x = doc.extracted
  return (
    <Link to={`/doc/${doc.id}`} className="panel mt-2 flex min-h-[52px] items-center gap-3 px-3 py-2 transition-colors hover:border-slate/50">
      <Paperclip size={18} strokeWidth={1.5} className="flex-none text-slate" />
      <span className="min-w-0 flex-1 leading-tight"><b className="block font-bold text-slate">{dyn(t, 'docOne', doc.category)}</b><span className="block truncate text-[0.92rem] text-mute">{[x?.venue ?? (x?.from && x?.to ? `${x.from} → ${x.to}` : doc.name), x?.times[0], !x?.times[0] && x?.dates[0] && fmtDate(x.dates[0], lang)].filter(Boolean).join(' · ')}</span></span>
      <ChevronRight size={18} className="flex-none text-slate" />
    </Link>
  )
}

export function TimelineItem({ a, last, compact, now, trip }: { a: Activity; last: boolean; compact?: boolean; now?: string; trip: Trip }) {
  const { t } = useT(), docs = useLinks(a.id), I = ACT_ICON[a.type]
  const done = a.status !== 'planned', current = now === a.id
  return (
    <li className="relative flex gap-3">
      <div className="relative w-3 flex-none" aria-hidden>{!last && <span className="absolute top-4 bottom-[-12px] left-[5px] w-px bg-gold" />}<span className={`absolute top-[9px] left-0 size-[11px] rounded-full border-[1.5px] border-burgundy ${current || (compact && done) ? 'bg-burgundy' : 'bg-ivory'}`} /></div>
      <div className={`min-w-0 flex-1 ${compact ? 'pb-2' : 'pb-5'}`}>
        <Link to={`/activity/${a.id}`} className="group flex items-start gap-3 py-0.5">
          <span className="w-[3.1rem] flex-none font-bold text-burgundy">{a.startTime ?? '·'}</span>
          <span className={`min-w-0 flex-1 ${done ? 'opacity-60' : ''}`}>
            <b className={`block leading-snug font-bold text-slate group-hover:text-burgundy ${compact ? '' : 'font-serif text-[1.1rem] !font-semibold'} ${a.status === 'skipped' ? 'line-through' : ''}`}>{a.title}</b>
            <span className="block text-[0.95rem] leading-snug text-mute">{[dyn(t, 'act', a.type), a.durationMin ? dur(t, a.durationMin) : null, !compact && a.transport, a.status !== 'planned' && dyn(t, 'status', a.status), a.timeZone && a.timeZone !== trip.timeZone ? t('act.localTime') : null].filter(Boolean).join(' · ')}</span>
          </span>
          <I size={21} strokeWidth={1.5} className="mt-0.5 flex-none text-slate" aria-hidden />
        </Link>
        {!compact && <div className="pl-[3.85rem]">{docs.map((d) => <DocChip key={d.id} doc={d} />)}</div>}
        {compact && docs.length > 0 && <Link to={docs.length === 1 ? `/doc/${docs[0].id}` : `/activity/${a.id}`} className="ml-[3.85rem] inline-flex min-h-[36px] items-center gap-1.5 text-burgundy"><Ticket size={16} />{t('today.openTicket', { n: docs.length })}</Link>}
      </div>
    </li>
  )
}
export const dur = (t: TFn, m: number) => { const h = Math.floor(m / 60), r = m % 60; return [h && t('ui.h', { n: h }), (r || !h) && t('ui.min', { n: r })].filter(Boolean).join(' ') }

export function TaskRow({ task, strike, onEdit }: { task: PrepTask; strike?: boolean; onEdit?: () => void }) {
  const { t, lang } = useT(), now = useNow(), docs = useLinks(task.id)
  const today = zoned(now, useSettings().homeTimeZone).date
  const late = !task.done && !!task.deadline && task.deadline < today
  return (
    <li className="flex items-center gap-1 border-b rule last:border-0">
      <Check on={task.done} onChange={(v) => void patch('preparationTasks', task.id, { done: v })} label={task.title} />
      <button className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 py-1.5 text-left" onClick={onEdit} disabled={!onEdit}>
        <span className="min-w-0 flex-1 leading-snug"><span className={`block font-medium text-slate ${strike && task.done ? 'line-through opacity-60' : ''}`}>{task.title}</span>{onEdit && <span className="block text-[0.92rem] text-mute">{dyn(t, 'prep', task.category)}{task.priority === 'high' && !task.done ? ` · ${t('prio.high')}` : ''}{docs.length ? ` · ${t('ui.docs', { n: docs.length })}` : ''}</span>}</span>
        <span className={`eyebrow flex-none !text-[0.74rem] !tracking-[0.08em] ${task.done ? 'text-gold-ink' : 'text-burgundy'}`}>{task.done ? t('ui.done') : late ? t('prep.overdue') : task.deadline ? t('prep.by', { d: fmtDate(task.deadline, lang, { day: 'numeric', month: 'short' }) }) : ''}</span>
        {onEdit && <ChevronRight size={18} className="flex-none text-slate" />}
      </button>
      {docs[0] && <Link to={`/doc/${docs[0].id}`} className="icon-btn" aria-label={t('today.openTicket', { n: 1 })}><Paperclip size={18} /></Link>}
    </li>
  )
}

const ADVICE_ICON: Record<Advice['kind'], LucideIcon> = { umbrella: Umbrella, warm: Snowflake, heat: Flame, wind: Wind }
export function AdviceCards({ w, date, day, after, max = 2, to }: { w: WeatherData | null; date: string; day: Activity[]; after?: string; max?: number; to?: string }) {
  const { t } = useT()
  if (!w) return null
  return <>{advise(w, date, day, after).slice(0, max).map((a) => {
    const I = ADVICE_ICON[a.kind]
    const text = a.kind === 'umbrella' ? t('wx.rainBody', { p: a.value, a: a.spell!.from, b: a.spell!.to }) : dyn2(t, a.kind, a.value)
    return (
      <div key={a.kind} className="rounded-[10px] bg-blush p-3.5">
        <div className="flex gap-3"><I size={26} strokeWidth={1.5} className="mt-0.5 flex-none text-burgundy" /><div className="min-w-0 flex-1"><b className="block font-serif text-[1.1rem] leading-snug font-semibold text-burgundy">{a.kind === 'umbrella' ? t('wx.umbrella', { time: a.spell!.from }) : t(`wx.${a.kind}` as never)}</b><span className="block leading-snug">{text}</span></div>{to && <Link to={to} className="icon-btn -my-1 self-center" aria-label={t('wx.title')}><ChevronRight size={20} /></Link>}</div>
        {a.affects.length > 0 && <div className="mt-2.5 border-t border-burgundy/15 pt-2 pl-[38px]">{a.affects.map((x) => <Link key={x.id} to={`/activity/${x.id}`} className="block py-1 font-medium text-slate underline decoration-burgundy/30 underline-offset-4">{t('wx.affects', { title: x.title, time: x.startTime ?? '' })}</Link>)}<Link to={`/assistant?q=${encodeURIComponent(t('ai.askRain'))}`} className="block py-1 font-medium text-burgundy">{t('wx.indoor')}</Link></div>}
      </div>
    )
  })}</>
}
const dyn2 = (t: TFn, k: string, v: number) => t(`wx.${k}Body` as never, { v })

export function DayWeather({ w, date }: { w: WeatherData | null; date: string }) {
  const { t } = useT(), d = w && dayOf(w, date)
  if (!d) return null
  return <span className="inline-flex items-center gap-2"><SkyIcon code={d.code} />{Math.round(d.min)}° / {Math.round(d.max)}°<span className="inline-flex items-center gap-1 text-mute"><Umbrella size={15} aria-label={t('wx.rain')} />{d.rain}%</span></span>
}

/* ---- calendar-aware suggestions ---- */
export interface Insight { id: string; icon: LucideIcon; title: string; body: string; action?: { label: string; run: () => void }; rows?: string[]; slot?: PrepSlot }

export function useInsights(trip: Trip | null): { list: Insight[]; importer: ReturnType<typeof bookingsToImport> } {
  const { t, lang } = useT(), now = useNow(), nav = useNavigate()
  const events = useCal((s) => s.events), settings = useSettings(), mode = useStore((s) => s.mode)
  const acts = useColl('itineraryActivities'), prep = useColl('preparationTasks')
  const minute = Math.floor(now / 6e4)
  useEffect(() => { if (mode) void refreshCalendar() }, [mode])
  return useMemo(() => {
    if (!trip || !events.length) return { list: [], importer: [] }
    const prefs = calendarPrefs(), list: Insight[] = [], hide = new Set(settings.dismissed), home = trip.homeTimeZone
    const today = zoned(now, home).date, span = (e: { start: number; end: number; allDay: boolean; startDate: string | null }) => (e.allDay ? fmtDate(e.startDate!, lang) : `${fmtDate(zoned(e.start, home).date, lang)}, ${zoned(e.start, home).time}–${zoned(e.end, home).time}`)
    const importer = trip.endDate >= today ? bookingsToImport(trip, events, prefs, acts) : []
    if (importer.length) list.push({ id: `imp_${trip.id}_${importer.map((b) => b.event.id).join()}`, icon: CalendarPlus, title: t('cal.bookings', { n: importer.length }), body: importer.map((b) => b.activity.title).join(' · ') })
    if (trip.startDate > today) {
      const gaps = flightGaps(trip, acts, events, settings.homeAirports)
      const addFlight = (date: string) => () => nav(`/plan?new=flight&date=${date}`)
      if (gaps.outbound) list.push({ id: `out_${trip.id}`, icon: PlaneTakeoff, title: t('cal.noOutbound'), body: t('cal.noOutboundBody', { city: settings.homeCity }), action: { label: t('cal.addFlight'), run: addFlight(trip.startDate) } })
      if (gaps.inbound) list.push({ id: `in_${trip.id}`, icon: PlaneLanding, title: t('cal.noInbound'), body: t('cal.noInboundBody', { date: fmtDate(trip.endDate, lang) }), action: { label: t('cal.addFlight'), run: addFlight(trip.endDate) } })
      const clash = tripConflicts(trip, events, prefs)
      if (clash.length) list.push({ id: `clash_${trip.id}_${clash.length}`, icon: CalendarX2, title: t('cal.clash', { n: clash.length }), body: t('cal.clashBody'), rows: clash.slice(0, 6).map((e) => `${e.title} · ${span(e)}`), action: prep.some((p) => p.id === `cover_${trip.id}`) ? undefined : { label: t('cal.clashAction'), run: () => { add('preparationTasks', { id: `cover_${trip.id}`, title: t('cal.clashTask'), description: clash.map((e) => `${e.title} · ${span(e)}`).join('\n'), category: 'personal', priority: 'high', deadline: today > trip.startDate ? null : zoned(now + (Date.parse(trip.startDate) - Date.parse(today)) / 2, home).date, estimateMin: 30 }); toast(t('cal.taskAdded')) } } })
      const nights = nightsWithoutHotel(trip, acts)
      if (nights.length && acts.length) list.push({ id: `bed_${trip.id}_${nights.length}`, icon: Moon, title: t('cal.nights', { n: nights.length }), body: nights.slice(0, 5).map((d) => fmtDate(d, lang, { day: 'numeric', month: 'short' })).join(', ') + (nights.length > 5 ? '…' : ''), action: { label: t('cal.addHotel'), run: () => nav(`/plan?new=hotel&date=${nights[0]}`) } })
    }
    if (trip.endDate >= today) {
      const tight = tightReturn(trip, events, prefs)
      if (tight) list.push({ id: `tight_${trip.id}_${tight.id}`, icon: AlarmClock, title: t('cal.tight'), body: t('cal.tightBody', { title: tight.title, time: zoned(tight.start, home).time, date: fmtDate(zoned(tight.start, home).date, lang) }) })
    }
    // Warnings first, suggestions after them.
    if (trip.startDate > today) {
      for (const s of prepSlots(prep, events, prefs, trip, settings, now).slice(0, 5)) {
        const d = zoned(s.start, home)
        list.push({ id: `slot_${s.task.id}_${d.date}`, icon: CalendarClock, slot: s, title: s.task.title, body: `${fmtDate(d.date, lang)}, ${d.time}–${zoned(s.end, home).time}. ${s.late ? t('cal.slotLate') : s.before && s.after ? t('cal.slotBetween', { a: s.before.title, b: s.after.title }) : s.before ? t('cal.slotAfter', { a: s.before.title }) : s.after ? t('cal.slotBefore', { b: s.after.title }) : t('cal.slotFree')}` })
      }
    }
    return { list: list.filter((i) => !hide.has(i.id)), importer }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, events, settings, acts, prep, minute, lang])
}

export function Insights({ trip, limit }: { trip: Trip; limit?: number }) {
  const { t, lang } = useT(), settings = useSettings(), { list, importer } = useInsights(trip)
  const [importing, setImporting] = useState(false), [pick, setPick] = useState<Set<string>>(new Set()), [busy, setBusy] = useState<string | null>(null)
  const dismiss = (id: string) => { const old = settings.dismissed; void saveSettings({ dismissed: [...old, id].slice(-200) }); toast(t('ui.hidden'), { undo: () => void saveSettings({ dismissed: old }) }) }
  const block = async (i: Insight) => {
    const s = i.slot!, target = settings.syncCalendarId ?? calendarPrefs().find((c) => c.role === 'travel')?.id ?? 'primary'
    setBusy(i.id)
    try { await blockTime(target, s.task.title, s.start, s.end, trip.homeTimeZone, s.task.id); await patch('preparationTasks', s.task.id, { blockedAt: new Date(s.start).toISOString() }); toast(t('cal.blocked')) } catch (e) { toast((e as Error).message, { tone: 'error' }) } finally { setBusy(null) }
  }
  const shown = limit ? list.slice(0, limit) : list
  return (
    <>
      {!shown.length && !limit && <p className="flex items-center gap-2 py-4 text-mute"><CalendarCheck size={20} />{t('cal.clear')}</p>}
      <ul className="divide-y divide-line">
        {shown.map((i) => (
          <li key={i.id} className="flex gap-3 py-3">
            <i.icon size={22} strokeWidth={1.5} className="mt-0.5 flex-none text-burgundy" />
            <div className="min-w-0 flex-1 leading-snug">
              <b className="block font-serif text-[1.08rem] font-semibold text-slate">{i.slot ? t('cal.slotTitle', { title: i.title }) : i.title}</b>
              <span className="text-mute">{i.body}</span>
              {i.rows && <ul className="mt-1 text-[0.95rem]">{i.rows.map((r) => <li key={r}>{r}</li>)}</ul>}
              <div className="mt-1.5 flex flex-wrap gap-x-4">
                {i.id.startsWith('imp_') && <button className="min-h-[40px] font-medium text-burgundy" onClick={() => { setPick(new Set(importer.map((b) => b.event.id))); setImporting(true) }}>{t('cal.reviewAdd')}</button>}
                {i.slot && <button className="min-h-[40px] font-medium text-burgundy" disabled={busy === i.id} onClick={() => void block(i)}>{busy === i.id ? t('ui.working') : t('cal.block')}</button>}
                {i.action && <button className="min-h-[40px] font-medium text-burgundy" onClick={i.action.run}>{i.action.label}</button>}
              </div>
            </div>
            <button className="icon-btn -mt-2 -mr-2 text-mute" aria-label={t('ui.hide')} onClick={() => dismiss(i.id)}><X size={17} /></button>
          </li>
        ))}
      </ul>
      <Sheet open={importing} onClose={() => setImporting(false)} title={t('cal.fromCalendar')} footer={<button className="btn btn-primary flex-1" disabled={!pick.size} onClick={async () => {
        await commit(importer.filter((b) => pick.has(b.event.id)).map((b) => opSet('itineraryActivities', newRecord('itineraryActivities', { ...b.activity, order: orderFor(b.activity.startTime ?? null), calendarEventId: b.event.id, calendarId: b.event.calendarId, reminderMin: settings.defaultActivityReminder }, trip))))
        setImporting(false); toast(t('cal.added', { n: pick.size }))
      }}>{t('cal.addN', { n: pick.size })}</button>}>
        <p className="mb-2 text-mute">{t('cal.importHelp')}</p>
        <ul className="divide-y divide-line">{importer.map((b) => { const I = ACT_ICON[b.activity.type]; return <li key={b.event.id} className="flex items-center gap-2 py-1"><Check on={pick.has(b.event.id)} label={b.activity.title} onChange={(v) => setPick((p) => { const n = new Set(p); if (v) n.add(b.event.id); else n.delete(b.event.id); return n })} /><I size={20} strokeWidth={1.5} className="flex-none text-burgundy" /><span className="leading-snug"><b className="block text-slate">{b.activity.title}</b><span className="text-mute">{fmtDate(b.activity.date, lang)}{b.activity.startTime ? `, ${b.activity.startTime}–${b.activity.endTime}` : ''}</span></span></li> })}</ul>
      </Sheet>
    </>
  )
}

export function Offline({ on }: { on: boolean }) { const { t } = useT(); return on ? <span className="inline-flex items-center gap-1 whitespace-nowrap text-gold-ink"><ShieldCheck size={15} strokeWidth={1.7} />{t('ui.offline')}</span> : null }
export const stamp = fmtStamp
