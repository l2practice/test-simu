import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Bell, BookOpen, Car, ChevronRight, ClipboardCheck, Clock, FileText, LifeBuoy, MapPin, PlaneTakeoff, Search, Sparkles, Ticket } from 'lucide-react'
import type { Phase, Trip } from '../lib/types'
import { ACT_ICON, Bar, Check, Label, More, Notice, Out, Photo, SampleTag, Screen, SkyIcon, Sheet } from '../ui/kit'
import { AdviceCards, DocChip, dur, Insights, TaskRow, TimelineItem, useInsights, useLinks, usePhoto } from '../ui/blocks'
import { dyn, useT } from '../lib/i18n'
import { patch, realNow, saveTrip, useColl, useNow } from '../lib/store'
import { cityOn, nextActivity, readiness, scheduledPhase, sortActivities } from '../lib/phase'
import { daysBetween, fmtDate, fmtRange, fmtStamp, tzLabel, zoned } from '../lib/time'
import { useWeather } from '../lib/wx'
import { dayOf, forecastOpens, sky, withinForecast } from '../lib/weather'
import { googleSearch, mapsDirections } from '../lib/search'
import { money } from '../lib/fx'
import { Summary } from './Summary'

export function Today({ trip }: { trip: Trip }) {
  const now = useNow(), phase = trip.phaseOverride ?? scheduledPhase(trip, now)
  if (phase === 'before') return <Before trip={trip} />
  if (phase === 'after') return <Summary trip={trip} embedded />
  return <During trip={trip} leaving={phase === 'return'} />
}

/** Lets the traveller look ahead (or back) at how Today behaves in another phase. */
export function PhaseSwitch({ trip }: { trip: Trip }) {
  const { t } = useT(), auto = scheduledPhase(trip, realNow())
  return (
    <div className="mt-8 border-t rule pt-4">
      <p className="mb-2 text-mute">{trip.phaseOverride ? t('phase.preview') : t('phase.auto')}</p>
      <div role="group" aria-label={t('phase.label')} className="grid grid-cols-4 gap-1.5">
        {(['before', 'during', 'return', 'after'] as Phase[]).map((p) => <button key={p} aria-pressed={(trip.phaseOverride ?? auto) === p} className={`min-h-[44px] rounded-lg border px-1 leading-tight ${(trip.phaseOverride ?? auto) === p ? 'border-burgundy text-burgundy' : 'border-line text-mute'}`} onClick={() => { void saveTrip({ phaseOverride: p === auto ? null : p }, trip.id).done; scrollTo({ top: 0 }) }}>{dyn(t, 'phase', p)}</button>)}
      </div>
    </div>
  )
}

function Bellish() {
  const { t, lang } = useT(), [open, setOpen] = useState(false), rem = useColl('reminders'), now = useNow()
  const next = rem.filter((r) => r.status === 'scheduled' && r.fireAt > now).sort((a, b) => a.fireAt - b.fireAt)
  return <>
    <button className="icon-btn relative" aria-label={t('rem.title', { n: next.length })} onClick={() => setOpen(true)}><Bell size={22} strokeWidth={1.6} />{next.length > 0 && next[0].fireAt - now < 864e5 && <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-burgundy" />}</button>
    <Sheet open={open} onClose={() => setOpen(false)} title={t('rem.upcoming')}>
      {next.length ? <ul className="divide-y divide-line">{next.slice(0, 20).map((r) => <li key={r.id}><Link to={r.url} className="flex items-center gap-3 py-2.5"><span className="w-[5.6rem] flex-none text-[0.95rem] text-burgundy">{fmtStamp(r.fireAt, lang)}</span><span className="min-w-0 leading-snug"><b className="block text-slate">{r.title}</b><span className="text-mute">{r.body}</span></span></Link></li>)}</ul> : <p className="text-mute">{t('rem.empty')}</p>}
      <Link to="/settings" className="btn btn-line mt-4 w-full">{t('rem.settings')}</Link>
    </Sheet>
  </>
}

function Before({ trip }: { trip: Trip }) {
  const { t, lang } = useT(), now = useNow()
  const prep = useColl('preparationTasks'), pack = useColl('packingItems'), acts = useColl('itineraryActivities'), docs = useColl('documents')
  const today = zoned(now, trip.homeTimeZone).date, days = Math.max(0, daysBetween(today, trip.startDate)), ready = readiness(prep, pack)
  const next = [...prep].sort((a, b) => +a.done - +b.done || (a.deadline ?? '9').localeCompare(b.deadline ?? '9')).slice(0, 4)
  const packed = pack.filter((p) => p.packed).length
  const booked = sortActivities(acts).filter((a) => a.bookingRef || a.type === 'flight' || a.type === 'hotel').slice(0, 4)
  const city = cityOn(trip, acts, trip.startDate), wx = useWeather(city?.lat ? (city as never) : null, trip), insights = useInsights(trip).list.length
  const needs = (['passport', 'visa', 'insurance', 'flight', 'hotel'] as const).filter((c) => c !== 'visa' || prep.some((p) => /visa|thị thực/i.test(p.title)))
  return (
    <Screen wide right={<Bellish />} hero={
      <section className="relative isolate lg:mx-5 lg:overflow-hidden lg:rounded-xl">
        <Photo src={trip.cover} className="absolute inset-0 -z-10 size-full" /><div className="scrim absolute inset-0 -z-10" />
        <div className="flex min-h-[430px] flex-col justify-end px-5 pt-40 pb-5 text-white lg:min-h-[400px] lg:px-8 lg:pb-7">
          <Link to="/trips"><h1 className="text-[2.7rem] leading-none !text-white">{trip.title}</h1><p className="eyebrow mt-2.5">{fmtRange(trip.startDate, trip.endDate, lang)}</p></Link>
          <div className="mt-4 grid grid-cols-2 border-t border-white/35 pt-4">
            <div><p className="eyebrow !text-[0.72rem]">{t('today.departs')}</p><p className="mt-1"><span className="font-serif text-[3.2rem] leading-none">{days}</span> <span className="eyebrow ml-1">{t('today.days', { n: days })}</span></p></div>
            <Link to="/checklist" className="border-l border-white/35 pl-5"><p className="eyebrow !text-[0.72rem]">{t('today.readiness')}</p><p className="mt-1 mb-2 font-serif text-[2.2rem] leading-none">{ready}%</p><Bar value={ready} label={t('today.readiness')} /></Link>
          </div>
        </div>
      </section>}>
      <div className="grid gap-x-12 gap-y-8 pt-6 lg:grid-cols-2">
        <div className="space-y-8">
          <section><Label right={<Link to="/checklist" className="eyebrow inline-flex min-h-[40px] items-center gap-1 text-burgundy">{t('ui.viewAll')}<ArrowRight size={14} /></Link>}>{t('today.nextUp')}</Label>{next.length ? <ul>{next.map((x) => <TaskRow key={x.id} task={x} strike />)}</ul> : <p className="text-mute">{t('today.noTasks')} <Link className="text-burgundy" to="/checklist">{t('prep.add')}</Link></p>}</section>
          {insights > 0 && <section><Label right={insights > 3 ? <More to="/calendar">{t('ui.allN', { n: insights })}</More> : undefined}>{t('cal.suggest')}</Label><Insights trip={trip} limit={3} /></section>}
        </div>
        <div className="space-y-8">
          <section><Label right={<More to="/checklist?tab=packing">{pack.length ? `${packed} / ${pack.length}` : t('pack.add')}</More>}>{t('pack.title')}</Label>{pack.length > 0 && <div className="py-2"><Bar value={(100 * packed) / pack.length} label={t('pack.title')} /></div>}</section>
          <section>
            <Label right={<More to="/weather">{t('wx.title')}</More>}>{t('today.wxAt', { city: city?.name ?? trip.title })}</Label>
            {withinForecast(wx.w, trip.startDate) ? <div className="flex items-center gap-4 py-2"><SkyIcon code={dayOf(wx.w!, trip.startDate)!.code} size={38} /><span className="font-serif text-[1.9rem] text-slate">{Math.round(dayOf(wx.w!, trip.startDate)!.min)}° / {Math.round(dayOf(wx.w!, trip.startDate)!.max)}°</span><span className="text-mute">{fmtDate(trip.startDate, lang)}<br /><SampleTag provider={wx.w!.provider} /></span></div>
              : wx.w?.climate ? <p>{t('wx.climate', { min: wx.w.climate.min, max: wx.w.climate.max, wet: wx.w.climate.wetDays, days: wx.w.climate.days })}<span className="block text-mute">{t('wx.opens', { date: fmtDate(forecastOpens(trip.startDate), lang) })}</span></p>
              : <p className="text-mute">{wx.located ? t('wx.opens', { date: fmtDate(forecastOpens(trip.startDate), lang) }) : t('wx.noCity')}</p>}
          </section>
          <section><Label right={<More to="/vault">{t('nav.vault')}</More>}>{t('today.papers')}</Label>
            <ul className="divide-y divide-line">{needs.map((c) => { const d = docs.find((x) => x.category === c); return <li key={c}><Link to={d ? `/doc/${d.id}` : `/vault/add?category=${c}`} className="flex min-h-[46px] items-center gap-3"><FileText size={19} strokeWidth={1.5} className="text-burgundy" /><span className="flex-1 font-medium text-slate">{dyn(t, 'doc', c)}</span><span className={d ? 'text-gold-ink' : 'text-burgundy'}>{d ? t('today.saved') : t('today.addDoc')}</span><ChevronRight size={17} /></Link></li> })}</ul>
          </section>
          {booked.length > 0 && <section><Label right={<More to="/plan">{t('nav.plan')}</More>}>{t('today.bookings')}</Label><ul className="divide-y divide-line">{booked.map((a) => { const I = ACT_ICON[a.type]; return <li key={a.id}><Link to={`/activity/${a.id}`} className="flex min-h-[50px] items-center gap-3"><I size={20} strokeWidth={1.5} className="flex-none text-burgundy" /><span className="min-w-0 flex-1 truncate font-medium text-slate">{a.title}</span><span className="flex-none text-mute">{fmtDate(a.date, lang, { day: 'numeric', month: 'short' })}</span></Link></li> })}</ul></section>}
        </div>
      </div>
      <PhaseSwitch trip={trip} />
    </Screen>
  )
}

export function GoogleBar({ initial = '' }: { initial?: string }) {
  const { t } = useT(), [q, setQ] = useState(initial)
  return (
    <form role="search" action="https://www.google.com/search" target="_blank" rel="noopener" onSubmit={(e) => { e.preventDefault(); if (q.trim()) window.open(googleSearch(q.trim()), '_blank', 'noopener') }} className="flex h-[48px] items-center gap-2 rounded-[10px] bg-sand pr-1 pl-3.5">
      <Search size={19} className="flex-none text-burgundy" /><input value={q} onChange={(e) => setQ(e.target.value)} type="search" name="q" enterKeyHint="search" aria-label={t('search.google')} placeholder={t('search.google')} className="h-full min-w-0 flex-1 bg-transparent text-[max(16px,1rem)] outline-none placeholder:text-mute" />
      {q.trim() && <button className="icon-btn" aria-label={t('search.go')}><ArrowRight size={19} /></button>}
    </form>
  )
}

function During({ trip, leaving }: { trip: Trip; leaving: boolean }) {
  const { t, lang } = useT(), now = useNow(), acts = useColl('itineraryActivities'), dest = useColl('destinations')
  const z = zoned(now, trip.timeZone), day = sortActivities(acts.filter((a) => a.date === z.date)), city = cityOn(trip, acts, z.date)
  const next = nextActivity(acts, trip, now), nextToday = next?.date === z.date, photo = usePhoto(next, trip), nextDocs = useLinks(next?.id)
  const wx = useWeather(city?.lat ? (city as never) : null, trip), wd = wx.w && dayOf(wx.w, z.date), hour = wx.w?.hourly.find((h) => h.time === `${z.date}T${z.time.slice(0, 2)}:00`)
  const live = !trip.phaseOverride && wx.w?.current && wx.w.provider !== 'demo'
  const temp = live ? wx.w!.current!.temp : hour?.temp ?? wd?.max
  const tips = dest.filter((d) => day.some((a) => a.destinationId === d.id || a.place === d.name)).flatMap((d) => [...d.tips, ...d.etiquette].slice(0, 2).map((x) => ({ x, d })))
  const left = day.filter((a) => a.status === 'planned')
  return (
    <Screen wide right={<Bellish />}>
      <GoogleBar />
      <div className="mt-5 flex items-end justify-between gap-3">
        <div><h1 className="text-[2.2rem] leading-[1.08]">{leaving ? t('ret.title') : t('today.in', { city: city?.name ?? trip.title })}</h1>
          <p className="mt-1 text-mute">{fmtDate(z.date, lang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}<span className="mx-2 text-line">|</span>{t('today.dayOf', { n: daysBetween(trip.startDate, z.date) + 1, total: daysBetween(trip.startDate, trip.endDate) + 1 })}</p>
          <p className="text-mute"><Clock size={15} className="mr-1.5 inline -translate-y-px" />{z.time}, {tzLabel(trip.timeZone, now)}</p></div>
        <Link to="/trips" className="mb-1 flex-none text-burgundy"><em className="font-serif text-[1.1rem]">{trip.title}</em></Link>
      </div>
      {leaving && <ReturnBlock trip={trip} />}
      <div className="mt-4 grid gap-x-12 gap-y-7 lg:grid-cols-2">
        <div className="space-y-4">
          <Link to="/weather" className="grid min-h-[76px] grid-cols-2 items-center rounded-[10px] bg-sand px-4 py-3">
            {wx.w && temp !== undefined ? <>
              <span className="flex items-center gap-3"><SkyIcon code={live ? wx.w.current!.code : hour?.code ?? wd!.code} size={42} /><span className="font-serif text-[2.3rem] leading-none text-slate">{Math.round(temp)}°C</span></span>
              <span className="border-l border-[#c9bda8] pl-4 leading-snug"><b className="block text-slate">{dyn(t, 'sky', sky(live ? wx.w.current!.code : hour?.code ?? wd!.code))}</b>{wd && <span className="block">{t('wx.chance', { p: wd.rain })}</span>}<SampleTag provider={wx.w.provider} />{wx.stale && <span className="block text-[0.9rem] text-burgundy">{t('wx.cached', { at: fmtStamp(wx.w.fetchedAt, lang) })}</span>}</span>
            </> : <span className="col-span-2 text-mute">{!wx.located ? t('wx.noCity') : wx.loading ? t('wx.loading') : t('wx.none')}</span>}
          </Link>
          {next ? (
            <Link to={`/activity/${next.id}`} className="relative isolate block overflow-hidden rounded-xl">
              <Photo src={photo} className="absolute inset-0 -z-10 size-full" /><div className="scrim absolute inset-0 -z-10" />
              <div className="flex min-h-[220px] items-end gap-3 p-4 text-white lg:min-h-[290px]">
                <div className="min-w-0 flex-1"><p>{t('today.next')} · {nextToday ? next.startTime ?? '' : `${fmtDate(next.date, lang)} ${next.startTime ?? ''}`}</p><p className="font-serif text-[1.7rem] leading-tight">{next.title}</p><p className="mt-0.5 flex items-center gap-1.5"><MapPin size={16} />{[next.place !== next.title && next.place, next.city].filter(Boolean).join(', ') || trip.title}</p></div><ChevronRight />
              </div>
            </Link>
          ) : <Notice icon={BookOpen} title={t('today.nothingLeft')} tone="sand">{t('today.nothingLeftBody')}</Notice>}
          {next && <div className={`grid gap-2.5 ${nextDocs.length ? 'grid-cols-2' : ''}`}>
            {nextDocs[0] && <Link to={`/doc/${nextDocs[0].id}`} className="btn btn-primary"><Ticket size={19} />{t('today.openTicket', { n: 1 })}</Link>}
            <Out href={mapsDirections([next.place ?? next.title, next.address ?? next.city].filter(Boolean).join(', '), null, 'transit')} className="btn btn-line"><MapPin size={18} />{t('today.route')}{next.travelMin ? ` · ${dur(t, next.travelMin)}` : ''}</Out>
          </div>}
          <AdviceCards w={wx.w} date={z.date} day={day} after={z.time} to="/weather" />
        </div>
        <div className="space-y-7">
          <section><div className="mb-2 flex items-baseline justify-between"><h2 className="text-[1.45rem]">{t('today.timeline')}</h2><More to="/plan">{t('today.seePlan')}</More></div>
            {day.length ? <ol>{day.map((a, i) => <TimelineItem key={a.id} a={a} trip={trip} compact last={i === day.length - 1} now={nextToday ? next?.id : undefined} />)}</ol> : <p className="text-mute">{t('plan.freeDay')}</p>}
          </section>
          <Link to={`/assistant?q=${encodeURIComponent(t('ai.briefQ'))}`} className="flex items-center gap-3 rounded-[10px] border border-gold/70 bg-paper p-3.5"><Sparkles size={22} strokeWidth={1.5} className="flex-none text-gold-ink" /><span className="flex-1 leading-snug"><b className="block text-slate">{t('today.brief')}</b><span className="text-mute">{t('today.briefBody', { n: left.length })}</span></span><ChevronRight size={19} /></Link>
          {tips.length > 0 && <section><Label>{t('today.tips')}</Label><ul className="space-y-1.5">{tips.slice(0, 4).map(({ x, d }) => <li key={d.id + x}><Link to={`/guide/${d.id}`}>{x} <span className="text-mute">{d.name}</span></Link></li>)}</ul></section>}
          <nav aria-label={t('today.quick')} className="grid grid-cols-3 gap-2 text-center leading-tight">{([['/discover', Search, t('disc.title')], ['/expenses', ClipboardCheck, t('exp.title')], ['/emergency', LifeBuoy, t('sos.title')]] as const).map(([to, I, l]) => <Link key={to} to={to} className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[10px] bg-sand px-1 text-slate"><I size={21} strokeWidth={1.5} className="text-burgundy" />{l}</Link>)}</nav>
        </div>
      </div>
      <PhaseSwitch trip={trip} />
    </Screen>
  )
}

/** Return-home panel: countdown, what to catch, where to be, and the last checklist. */
export function ReturnBlock({ trip }: { trip: Trip }) {
  const { t, lang } = useT(), now = useNow(), acts = sortActivities(useColl('itineraryActivities')), tasks = useColl('returnTasks'), exp = useColl('expenses'), docs = useColl('documents')
  const today = zoned(now, trip.timeZone).date, days = Math.max(0, daysBetween(today, trip.endDate))
  const flight = acts.filter((a) => a.type === 'flight').at(-1), hotel = acts.filter((a) => a.type === 'hotel' && a.endDate).at(-1), ride = acts.filter((a) => a.type === 'transfer' && a.date >= today).at(-1)
  const flightDocs = useLinks(flight?.id), passport = docs.find((d) => d.category === 'passport'), boarding = docs.filter((d) => d.category === 'boarding' && !flightDocs.includes(d))
  const done = tasks.filter((x) => x.done).length, unpaid = exp.filter((e) => e.estimated)
  const row = (I: typeof Car, title: string, body: string, to: string) => <li key={title}><Link to={to} className="flex min-h-[62px] items-center gap-3.5 border-b rule py-2"><span className="grid size-11 flex-none place-items-center rounded-lg bg-sand text-gold-ink"><I size={22} strokeWidth={1.6} /></span><span className="min-w-0 flex-1 leading-snug"><b className="block text-slate">{title}</b><span className="text-mute">{body}</span></span><ChevronRight size={19} /></Link></li>
  return (
    <section className="mt-5 border-t rule pt-4">
      <p className="flex items-baseline gap-3"><span className="font-serif text-[3.2rem] leading-none text-burgundy">{days}</span><span className="leading-snug"><span className="block font-serif text-[1.6rem] leading-tight text-burgundy">{t('ret.toGo', { n: days })}</span>{t('ret.until', { date: fmtDate(trip.endDate, lang) })}</span></p>
      <div className="mt-3 grid gap-x-12 gap-y-6 lg:grid-cols-2">
        <div><ul>
          {flight ? row(PlaneTakeoff, t('ret.flight'), `${flight.title} · ${fmtDate(flight.date, lang)}, ${flight.startTime ?? ''}`, `/activity/${flight.id}`) : row(PlaneTakeoff, t('ret.flight'), t('ret.noFlight'), `/plan?new=flight&date=${trip.endDate}`)}
          {hotel && row(ACT_ICON.hotel as never, t('ret.checkout'), `${hotel.place ?? hotel.title} · ${fmtDate(hotel.endDate!, lang)}`, `/activity/${hotel.id}`)}
          {ride ? row(Car, t('ret.transfer'), `${ride.title} · ${fmtDate(ride.date, lang)}, ${ride.startTime ?? ''}`, `/activity/${ride.id}`) : row(Car, t('ret.transfer'), t('ret.noTransfer'), `/plan?new=transfer&date=${trip.endDate}`)}
        </ul>
          {[...flightDocs, ...boarding, ...(passport ? [passport] : [])].map((d) => <DocChip key={d.id} doc={d} />)}
          {unpaid.length > 0 && <Link to="/expenses" className="mt-3 block text-burgundy">{t('ret.unpaid', { n: unpaid.length, sum: money(unpaid.reduce((s, e) => s + e.amount * (e.rate ?? 1), 0), trip.currency, lang) })}</Link>}
        </div>
        <div><div className="flex items-baseline justify-between"><h2 className="text-[1.45rem]">{t('ret.checklist')}</h2><Link to="/checklist?tab=return" className="text-mute">{t('ret.progress', { a: done, b: tasks.length })}</Link></div>
          <ul>{[...tasks].sort((a, b) => a.order - b.order).map((x) => <li key={x.id} className="flex items-center gap-1 border-b rule last:border-0"><Check on={x.done} label={x.title} onChange={(v) => void patch('returnTasks', x.id, { done: v })} /><span className={`leading-snug ${x.done ? 'text-mute line-through' : 'text-slate'}`}>{x.title}</span></li>)}</ul>
          {!tasks.length && <Link to="/checklist?tab=return" className="text-burgundy">{t('ret.create')}</Link>}
        </div>
      </div>
    </section>
  )
}
