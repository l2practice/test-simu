import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRight, Bookmark, Building2, Bus, CalendarCheck, Camera, Check, ChevronRight, Clock, Compass, Droplets, Footprints, Globe, Landmark, Lightbulb, MapPin, Mountain, Pencil, Plus, RefreshCw, Search, Send, Sparkles, Trash2, TreePine, TriangleAlert, Umbrella, Utensils, Wallet, Waves, Wind, type LucideIcon } from 'lucide-react'
import type { Activity, AiMessage, Destination, Proposal, Trip } from '../lib/types'
import { Empty, Ext, FormSheet, Label, Notice, Out, Photo, SampleTag, Screen, SkyIcon, Spinner, Star, TripSwitch } from '../ui/kit'
import { AdviceCards, DayWeather, DocChip, useLinks } from '../ui/blocks'
import { MosaicField } from '../motion/MosaicField'
import { PhotoStack } from '../motion/PhotoStack'
import { VistaRail, type Vista } from '../motion/VistaRail'
import { dyn, has, useT } from '../lib/i18n'
import { add, commit, newRecord, opDel, opPatch, opSet, patch, remove, saveSettings, toast, useColl, useNow, useSettings, useStore } from '../lib/store'
import { cityOn, sortActivities } from '../lib/phase'
import { fmtDate, fmtStamp, zoned } from '../lib/time'
import { useWeather } from '../lib/wx'
import { dayOf, forecastOpens, hoursOf, sky } from '../lib/weather'
import { googleSearch, mapsSearch, topicUrl, type Topic } from '../lib/search'
import { enrich } from '../lib/guide'
import { ask } from '../lib/ai'
import { orderFor } from '../lib/plan'

/* ---------- Weather Hub ---------- */
export function Weather({ trip }: { trip: Trip }) {
  const { t, lang } = useT(), now = useNow(), acts = useColl('itineraryActivities'), z = zoned(now, trip.timeZone)
  const inTrip = z.date >= trip.startDate && z.date <= trip.endDate, focus = inTrip ? z.date : trip.startDate
  const [name, setName] = useState<string | null>(null), city = trip.cities.find((c) => c.name === name) ?? trip.cities.find((c) => c.name === cityOn(trip, acts, focus)?.name) ?? trip.cities[0] ?? null
  const { w, error, stale, loading, located, retry } = useWeather(city, trip)
  const first = w && !dayOf(w, focus) ? w.daily[0]?.date ?? focus : focus, d = w && dayOf(w, first), day = acts.filter((a) => a.date === first && (a.city === city?.name || !a.city))
  const live = w?.current && w.provider !== 'demo' && !trip.phaseOverride, nowH = w?.hourly.find((h) => h.time === `${first}T${z.time.slice(0, 2)}:00`)
  const hours = w ? hoursOf(w, first).filter((h) => !inTrip || h.time.slice(11, 13) >= z.time.slice(0, 2)) : []
  const temp = live ? w!.current!.temp : inTrip ? nowH?.temp : d?.max, code = live ? w!.current!.code : nowH?.code ?? d?.code ?? 3
  return (
    <Screen back title={t('wx.title')} right={<button className="icon-btn" aria-label={t('wx.refresh')} onClick={retry}><RefreshCw size={19} strokeWidth={1.6} className={loading ? 'animate-spin' : ''} /></button>}>
      {trip.cities.length > 0 && <label className="relative block"><MapPin size={19} className="absolute top-3.5 left-3.5 text-slate" /><span className="sr-only">{t('f.city')}</span><select className="field !pl-11 font-serif text-[1.15rem]" value={city?.name} onChange={(e) => setName(e.target.value)}>{trip.cities.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>}
      {!located ? <Empty icon={Umbrella} title={t('wx.noCityTitle')} text={t('wx.noCity')}><Link className="btn btn-primary" to={`/trip/${trip.id}/edit`}>{t('trips.edit')}</Link></Empty> : !w ? (error ? <Empty icon={Umbrella} title={t('wx.none')} text={t('wx.noneBody')}><button className="btn btn-primary" onClick={retry}>{t('ui.retry')}</button></Empty> : <Spinner label={t('wx.loading')} />) : <>
        {first !== focus && <p className="mt-4 rounded-[10px] bg-sand p-3.5">{w.climate ? t('wx.climate', { min: w.climate.min, max: w.climate.max, wet: w.climate.wetDays, days: w.climate.days }) + ' ' : ''}{t('wx.opens', { date: fmtDate(forecastOpens(trip.startDate), lang) })} {t('wx.nowThere')}</p>}
        <div className="relative isolate -mx-5 mt-4 overflow-hidden px-5 pt-3 pb-24 lg:mx-0 lg:rounded-xl"><Photo src="/photos/kyoto-skyline.webp" className="absolute inset-x-0 bottom-0 -z-20 h-44 w-full object-[50%_30%]" /><div className="absolute inset-0 -z-10 bg-linear-to-b from-ivory from-30% to-transparent" />
          <div className="grid grid-cols-[1.15fr_1fr] items-center gap-3"><div className="flex items-center gap-3"><SkyIcon code={code} size={48} /><span className="font-serif text-[3rem] leading-none text-slate">{Math.round(temp ?? 0)}°C</span></div><div className="border-l border-[#b9ad99] pl-4 leading-snug"><b className="block text-slate">{dyn(t, 'sky', sky(code))}</b>{d && <span className="flex items-center gap-1.5"><Droplets size={16} />{t('wx.chance', { p: d.rain })}</span>}{live && <span className="block">{t('wx.feels', { v: Math.round(w.current!.feels) })}</span>}<span className="flex items-center gap-1.5"><Wind size={16} />{Math.round(live ? w.current!.wind : d?.wind ?? 0)} km/h</span></div></div>
          <p className="mt-2 text-slate">{fmtDate(first, lang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · {city!.name}</p></div>
        <p className={`mt-2 text-[0.95rem] ${stale ? 'text-burgundy' : 'text-mute'}`}>{stale ? t('wx.cached', { at: fmtStamp(w.fetchedAt, lang) }) : t('wx.updated', { at: fmtStamp(w.fetchedAt, lang) })} · {w.provider === 'demo' ? <SampleTag provider="demo" /> : w.provider}</p>
        {w.alerts.map((a) => <div key={a.title} className="mt-4"><Notice icon={TriangleAlert} title={a.title}>{a.body.slice(0, 400)} <span className="text-mute">{a.source}</span></Notice></div>)}
        {hours.length > 0 && <section className="mt-5"><h2 className="text-[1.35rem]">{t('wx.hourly')}</h2><div className="no-bar -mx-5 mt-1 flex divide-x divide-line overflow-x-auto px-5" tabIndex={0} role="region" aria-label={t('wx.hourly')}>{hours.map((h) => <div key={h.time} className="flex w-[4.4rem] flex-none flex-col items-center gap-1 py-2"><span>{h.time.slice(11, 16)}</span><SkyIcon code={h.code} size={25} /><b className="text-slate">{Math.round(h.temp)}°C</b><span className={`text-[0.93rem] ${h.rain >= 50 ? 'font-bold text-burgundy' : 'text-mute'}`}>{h.rain}%</span></div>)}</div></section>}
        <section className="mt-6 space-y-3"><AdviceCards w={w} date={first} day={day} after={inTrip ? z.time : undefined} max={4} /></section>
        <section className="mt-6"><h2 className="text-[1.35rem]">{t('wx.daily')}</h2><ul className="divide-y divide-line">{w.daily.filter((x) => x.date >= first).slice(0, 10).map((x) => <li key={x.date} className="grid grid-cols-[6rem_1.7rem_minmax(0,1fr)_auto_2.6rem] items-center gap-2 py-2"><span className={x.date >= trip.startDate && x.date <= trip.endDate ? 'font-bold text-burgundy' : ''}>{fmtDate(x.date, lang)}</span><SkyIcon code={x.code} size={23} /><span className="leading-tight">{dyn(t, 'sky', sky(x.code))}</span><span>{Math.round(x.min)}° / {Math.round(x.max)}°</span><span className="text-right text-mute">{x.rain}%</span></li>)}</ul></section>
      </>}
    </Screen>
  )
}

/* ---------- Discover ---------- */
const CITY_ICON: LucideIcon[] = [Landmark, Mountain, Building2, TreePine, Waves]
const CITY_PHOTO = ['/photos/kyoto-street.webp', '/photos/fuji.webp', '/photos/torii.webp', '/photos/sakura.webp', '/photos/panorama.webp']
export function Discover({ trip }: { trip: Trip }) {
  const { t, lang } = useT(), nav = useNavigate(), dest = useColl('destinations'), acts = useColl('itineraryActivities'), now = useNow(), city = cityOn(trip, acts, zoned(now, trip.timeZone).date)
  const [q, setQ] = useState('')
  const withPhoto = [...dest].filter((d) => d.photos[0]).sort((a, b) => +b.bookmarked - +a.bookmarked).slice(0, 4)
  const vistas: Vista[] = withPhoto.length ? withPhoto.map((d, i) => ({ id: d.id, label: d.name, title: d.name, icon: CITY_ICON[i % 5], photo: d.photos[0] })) : trip.cities.slice(0, 4).map((c, i) => ({ id: c.name, label: c.name, title: c.name, icon: CITY_ICON[i % 5], photo: CITY_PHOTO[i % 5] }))
  const create = (name: string) => { const old = dest.find((d) => d.name.toLowerCase() === name.toLowerCase()); nav(`/guide/${(old ?? add('destinations', { name, city: city?.name ?? null })).id}`) }
  const plans = sortActivities(acts).filter((a) => ['sight', 'museum', 'walk', 'shopping'].includes(a.type) && !dest.some((d) => d.id === a.destinationId || d.name === a.place || d.name === a.title))
  return (
    <Screen back title={t('disc.title')} sub={t('disc.sub')} wide>
      {vistas.length > 0 && <div className="-mx-5 h-[min(56dvh,420px)] overflow-hidden lg:mx-0 lg:rounded-xl"><VistaRail key={vistas.map((v) => v.id).join()} vistas={vistas} name={t('disc.places')} eyebrow={t('disc.guide')} onOpen={(v) => { if (dest.some((d) => d.id === v.id)) nav(`/guide/${v.id}`); else create(v.title) }} /></div>}
      <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) create(q.trim()) }}><input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('disc.ph')} aria-label={t('disc.ph')} enterKeyHint="go" /><button className="btn btn-primary" aria-label={t('disc.open')}><ArrowRight size={19} /></button></form>
      {q.trim() && <div className="mt-2.5 flex flex-wrap gap-2"><Out className="btn btn-quiet" href={googleSearch(q)}><Search size={17} />Google</Out><Out className="btn btn-quiet" href={mapsSearch(q)}><MapPin size={17} />Google Maps</Out></div>}
      <div className="mt-7 grid gap-x-12 gap-y-7 lg:grid-cols-2">
        <section><Label>{t('disc.saved')}</Label>{dest.length ? <ul className="divide-y divide-line">{dest.map((d) => <li key={d.id}><Link to={`/guide/${d.id}`} className="flex items-center gap-3.5 py-2.5"><Photo src={d.photos[0]} className="h-[58px] w-[86px] flex-none rounded-md" /><span className="min-w-0 flex-1 leading-snug"><b className="block font-serif text-[1.12rem] font-semibold text-slate">{d.name}</b><span className="text-mute">{[d.city, d.kind].filter(Boolean).join(' · ')}</span></span>{d.bookmarked && <Bookmark size={17} className="fill-burgundy text-burgundy" />}<ChevronRight size={18} /></Link></li>)}</ul> : <p className="text-mute">{t('disc.none')}</p>}</section>
        {plans.length > 0 && <section><Label>{t('disc.fromPlan')}</Label><ul className="divide-y divide-line">{plans.slice(0, 10).map((a) => <li key={a.id}><button className="flex min-h-[50px] w-full items-center gap-3 text-left" onClick={() => { const d = add('destinations', { name: a.place ?? a.title, city: a.city, lat: a.lat, lon: a.lon }); void patch('itineraryActivities', a.id, { destinationId: d.id }); nav(`/guide/${d.id}`) }}><Plus size={18} className="text-burgundy" /><span className="flex-1 text-slate">{a.place ?? a.title}</span><span className="text-mute">{fmtDate(a.date, lang)}</span></button></li>)}</ul></section>}
      </div>
    </Screen>
  )
}

const FACT_ICON: Record<string, LucideIcon> = { hours: Clock, admission: Wallet, duration: Footprints, elevation: Mountain }
export function Guide({ trip }: { trip: Trip }) {
  const { id } = useParams(), { t, lang } = useT(), nav = useNavigate(), settings = useSettings(), mode = useStore((s) => s.mode), online = useStore((s) => s.online)
  const d = useColl('destinations').find((x) => x.id === id), acts = useColl('itineraryActivities'), act = sortActivities(acts).find((a) => a.destinationId === id || (d && (a.place === d.name || a.title === d.name))), docs = useLinks(act?.id)
  const city = trip.cities.find((c) => c.name === d?.city) ?? trip.cities[0] ?? null, { w } = useWeather(city?.lat ? city : null, trip)
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [edit, setEdit] = useState(false), [q, setQ] = useState(d?.name ?? '')
  const run = async () => { if (!d) return; setBusy(true); setErr(''); try { await patch('destinations', d.id, await enrich(d, lang, settings.aiConsent)) } catch (e) { setErr((e as Error).message === 'nothing-found' ? t('guide.nothing') : (e as Error).message) } finally { setBusy(false) } }
  const fresh = !!d && !d.enrichedAt && !d.intro
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) setQ(d.name); if (fresh && online && mode === 'live') void run() }, [d?.id])
  if (!d) return <Screen back="/discover"><Empty icon={Compass} title={t('guide.gone')} /></Screen>
  const Group = ({ title, list, icon: I }: { title: string; list: string[]; icon: LucideIcon }) => list.length ? <section className="border-t rule pt-3.5"><h2 className="eyebrow mb-1.5 flex items-center gap-2 !font-sans !tracking-[0.13em]"><I size={16} strokeWidth={1.6} className="text-burgundy" />{title}</h2><ul className="list-disc space-y-1 pl-5 marker:text-burgundy">{list.map((x) => <li key={x}>{x}</li>)}</ul></section> : null
  const common: [Topic, LucideIcon][] = [['hours', Clock], ['tips', Lightbulb], ['prices', Wallet], ['restaurants', Utensils], ['transit', Bus], ['photos', Camera]]
  return (
    <Screen back wide right={<button className="icon-btn" aria-pressed={d.bookmarked} aria-label={t('guide.bookmark')} onClick={() => void patch('destinations', d.id, { bookmarked: !d.bookmarked })}><Bookmark size={22} strokeWidth={1.6} className={d.bookmarked ? 'fill-burgundy text-burgundy' : ''} /></button>}
      hero={d.photos.length ? <MosaicField photos={d.photos} alt={d.name} className="h-[230px] lg:mx-5 lg:h-[380px] lg:rounded-xl" /> : undefined}>
      <div className="grid gap-x-12 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <p className="eyebrow mt-4 text-burgundy">{[d.city, d.kind].filter(Boolean).join(' · ') || t('disc.title')}</p><h1 className="mt-1 text-[2.1rem] leading-[1.1]">{d.name}</h1>
          {d.address && <p className="mt-1 flex items-start gap-1.5"><MapPin size={17} className="mt-0.5 flex-none text-burgundy" />{d.address}</p>}
          {act && <Link to={`/activity/${act.id}`} className="mt-3 flex items-center gap-2 text-slate"><CalendarCheck size={18} className="text-burgundy" /><span>{fmtDate(act.date, lang)}{act.startTime ? `, ${act.startTime}` : ''}</span><DayWeather w={w} date={act.date} /></Link>}
          {docs.map((x) => <DocChip key={x.id} doc={x} />)}
          {d.intro && <p className="mt-4 font-serif text-[1.12rem] leading-relaxed">{d.intro}</p>}
          {d.history && <details className="mt-2"><summary className="min-h-[40px] cursor-pointer py-2 text-burgundy">{t('guide.history')}</summary><p className="whitespace-pre-line">{d.history}</p></details>}
          {!d.intro && !busy && <p className="mt-4 text-mute">{t('guide.empty')}</p>}
          {d.facts.length > 0 && <section className="mt-5"><Label>{t('guide.facts')}</Label><dl>{d.facts.map((f) => { const I = FACT_ICON[f.key] ?? Landmark; return <div key={f.key} className="border-b rule py-2"><div className="flex items-baseline gap-2.5"><I size={17} strokeWidth={1.6} className="flex-none translate-y-0.5 text-burgundy" /><dt className="w-[7rem] flex-none font-medium text-slate">{has(`fact.${f.key}`) ? dyn(t, 'fact', f.key) : f.key}</dt><dd className="min-w-0 flex-1">{f.value}</dd></div><p className="pl-[1.7rem] text-[0.9rem] text-mute">{f.sourceUrl ? <Out href={f.sourceUrl} className="underline underline-offset-2">{f.sourceTitle ?? new URL(f.sourceUrl).hostname} <Ext /></Out> : t('guide.unverified')} · {t('guide.checked', { at: fmtDate(zoned(f.checkedAt, trip.homeTimeZone).date, lang) })}</p></div> })}</dl></section>}
          {d.transport && <section className="mt-5"><Label>{t('guide.transport')}</Label><p>{d.transport}</p></section>}
          <div className="mt-5 grid gap-4 sm:grid-cols-2"><Group title={t('guide.tips')} list={d.tips} icon={Lightbulb} /><Group title={t('guide.etiquette')} list={d.etiquette} icon={Landmark} /><Group title={t('guide.avoid')} list={d.avoid} icon={TriangleAlert} /><Group title={t('guide.special')} list={d.special} icon={Sparkles} /><Group title={t('guide.photo')} list={d.photoSpots} icon={Camera} /></div>
        </div>
        <div className="lg:pt-5">
          <form className="mt-6 flex h-[48px] items-center gap-2 rounded-[10px] border border-[#b9ad99] pr-1 pl-3.5 lg:mt-0" onSubmit={(e) => { e.preventDefault(); window.open(googleSearch(q), '_blank', 'noopener') }}><Search size={18} /><input aria-label={t('search.google')} className="min-w-0 flex-1 bg-transparent text-[max(16px,1rem)] outline-none" value={q} onChange={(e) => setQ(e.target.value)} /></form>
          <div className="mt-2.5 grid grid-cols-3 gap-2.5 text-center leading-tight"><Out href={googleSearch(q || d.name)} className="flex min-h-[74px] flex-col items-center justify-center gap-1.5 rounded-[10px] bg-burgundy px-1 text-ivory"><Search size={20} />{t('search.gsearch')}</Out><Out href={mapsSearch([d.name, d.city].filter(Boolean).join(', '), d.lat, d.lon)} className="flex min-h-[74px] flex-col items-center justify-center gap-1.5 rounded-[10px] bg-sand px-1 text-slate"><MapPin size={20} />Google Maps</Out><Out href={d.website ?? topicUrl('official', d.name, d.city, lang)} className="flex min-h-[74px] flex-col items-center justify-center gap-1.5 rounded-[10px] bg-sand px-1 text-slate"><Globe size={20} />{t('search.official')}</Out></div>
          <h2 className="mt-5 text-[1.3rem]">{t('search.common')}</h2><ul className="divide-y divide-line">{common.map(([k, I]) => <li key={k}><Out href={topicUrl(k, d.name, d.city, lang)} className="flex min-h-[46px] items-center gap-3"><I size={19} strokeWidth={1.5} className="text-slate" /><span className="flex-1">{dyn(t, 'topic', k)}</span><ChevronRight size={17} /></Out></li>)}</ul>
          {d.photos.length > 1 && <section className="mt-6"><Label>{t('guide.photos')}</Label><div className="flex justify-center"><PhotoStack photos={d.photos} label={d.name} /></div></section>}
          {d.sources.length > 0 && <section className="mt-4"><Label>{t('guide.sources')}</Label><ul>{d.sources.map((s) => <li key={s.url}><Out href={s.url} className="inline-flex min-h-[36px] items-center gap-1.5 text-burgundy underline-offset-4 hover:underline">{s.title} <Ext /></Out></li>)}</ul></section>}
          {d.aiWritten && <p className="mt-2 text-[0.95rem] text-mute">{t('guide.aiNote')}</p>}
          {err && <p role="alert" className="mt-3 text-burgundy">{err}</p>}
          <div className="mt-5 grid gap-2.5"><button className="btn btn-line" disabled={busy || !online} onClick={() => void run()}><RefreshCw size={18} className={busy ? 'animate-spin' : ''} />{busy ? t('guide.looking') : d.enrichedAt ? t('guide.update') : t('guide.lookup')}</button><Link to="/plan" className="btn btn-quiet"><CalendarCheck size={18} />{t('guide.back')}</Link></div>
          <div className="mt-3 flex gap-5"><button className="inline-flex min-h-[44px] items-center gap-1.5 text-slate" onClick={() => setEdit(true)}><Pencil size={16} />{t('ui.edit')}</button><button className="inline-flex min-h-[44px] items-center gap-1.5 text-burgundy" onClick={() => { remove('destinations', d.id, t('ui.deleted')); nav('/discover', { replace: true }) }}><Trash2 size={16} />{t('ui.delete')}</button></div>
        </div>
      </div>
      <FormSheet open={edit} onClose={() => setEdit(false)} title={t('ui.edit')} initial={{ ...d, tips: d.tips.join('\n'), etiquette: d.etiquette.join('\n'), avoid: d.avoid.join('\n'), photoSpots: d.photoSpots.join('\n'), photo: d.photos.join('\n') }}
        fields={[{ name: 'name', label: t('f.name'), required: true }, { name: 'city', label: t('f.city'), half: true }, { name: 'kind', label: t('f.type'), half: true }, { name: 'intro', label: t('guide.about'), type: 'textarea' }, { name: 'address', label: t('f.address') }, { name: 'website', label: t('search.official'), type: 'url' }, { name: 'transport', label: t('guide.transport'), type: 'textarea' }, { name: 'tips', label: t('guide.tips'), type: 'textarea', hint: t('f.onePerLine') }, { name: 'etiquette', label: t('guide.etiquette'), type: 'textarea' }, { name: 'avoid', label: t('guide.avoid'), type: 'textarea' }, { name: 'photoSpots', label: t('guide.photo'), type: 'textarea' }, { name: 'photo', label: t('f.photoUrls'), type: 'textarea', hint: t('f.onePerLine') }]}
        onSubmit={(v) => { const lines = (s: string | null) => (s ?? '').split('\n').map((x) => x.trim()).filter(Boolean); const { photo, ...r } = v; void patch('destinations', d.id, { ...r, tips: lines(v.tips), etiquette: lines(v.etiquette), avoid: lines(v.avoid), photoSpots: lines(v.photoSpots), photos: lines(photo), website: /^https?:\/\//.test(v.website ?? '') ? v.website : null } as Partial<Destination>) }} />
    </Screen>
  )
}

/* ---------- AI Travel Assistant ---------- */
export function Assistant({ trip }: { trip: Trip }) {
  const { t } = useT(), now = useNow(), [sp, setSp] = useSearchParams(), settings = useSettings(), mode = useStore((s) => s.mode), online = useStore((s) => s.online)
  const msgs = [...useColl('aiConversations')].sort((a, b) => a.createdAt - b.createdAt), [q, setQ] = useState(sp.get('q') ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs.length, busy])
  const send = async (text: string) => {
    const s = text.trim(); if (!s || busy) return
    setQ(''); setErr(''); setBusy(true); if (sp.has('q')) setSp({}, { replace: true })
    add('aiConversations', { role: 'user', text: s, proposals: null, applied: false })
    try { const r = await ask(s, trip, now); add('aiConversations', { role: 'assistant', text: r.reply, proposals: r.proposals.length ? r.proposals : null, applied: false, demo: r.demo }) } catch (e) { setErr(has(`aiErr.${(e as { code?: string }).code}`) ? dyn(t, 'aiErr', (e as { code: string }).code) : (e as Error).message); setQ(s) } finally { setBusy(false) }
  }
  const ideas = ['brief', 'rain', 'optimise', 'etiquette', 'pack', 'return'] as const
  if (mode === 'live' && !settings.aiConsent) return <Screen back title={t('ai.title')}><Empty icon={Sparkles} title={t('ai.consentTitle')} text={t('ai.consentBody')}><button className="btn btn-primary" onClick={() => void saveSettings({ aiConsent: true })}>{t('ai.consentYes')}</button><Link to="/settings" className="btn btn-line">{t('set.title')}</Link></Empty></Screen>
  return (
    <Screen back title={t('ai.title')} sub={t('ai.sub')} right={msgs.length ? <button className="icon-btn" aria-label={t('ai.clear')} onClick={() => { if (confirm(t('ai.clearAsk'))) void commit(msgs.map((m) => opDel('aiConversations', m.id))) }}><Trash2 size={19} strokeWidth={1.6} /></button> : undefined}>
      <div className="-mt-1 mb-4"><TripSwitch /></div>
      <div aria-live="polite" className="space-y-4">{msgs.map((m) => <Message key={m.id} m={m} trip={trip} />)}{busy && <div className="flex items-center gap-3 text-mute"><span className="grid size-9 flex-none animate-pulse place-items-center rounded-full bg-burgundy"><Star size={18} /></span>{t('ai.thinking')}</div>}{err && <p role="alert" className="rounded-[10px] bg-blush p-3.5">{err}</p>}</div>
      {!msgs.length && !busy && <ul className="divide-y divide-line border-y rule">{ideas.map((k) => <li key={k}><button className="flex min-h-[50px] w-full items-center gap-3 text-left text-slate" onClick={() => void send(dyn(t, 'aiIdea', k))}><Sparkles size={17} strokeWidth={1.5} className="flex-none text-gold-ink" />{dyn(t, 'aiIdea', k)}</button></li>)}</ul>}
      <div ref={end} className="h-24" />
      <form className="fixed inset-x-0 bottom-[calc(66px+env(safe-area-inset-bottom))] z-20 bg-ivory/95 px-5 py-2.5 backdrop-blur lg:bottom-0 lg:left-60" onSubmit={(e) => { e.preventDefault(); void send(q) }}><div className="mx-auto flex max-w-[720px] gap-2"><label className="sr-only" htmlFor="ask">{t('ai.ph')}</label><textarea id="ask" rows={1} className="field max-h-32 resize-none [field-sizing:content]" placeholder={online || mode === 'demo' ? t('ai.ph') : t('ai.offline')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(q) } }} /><button className="btn btn-primary !px-4" disabled={busy || !q.trim()} aria-label={t('ai.send')}><Send size={19} /></button></div></form>
    </Screen>
  )
}

function Message({ m, trip }: { m: AiMessage; trip: Trip }) {
  const { t, lang } = useT(), acts = useColl('itineraryActivities')
  if (m.role === 'user') return <div className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-[#e9dfcd] px-4 py-3 whitespace-pre-line">{m.text}</div>
  const line = (p: Proposal): [string, string] => { const a = acts.find((x) => x.id === p.activityId); if (p.op === 'remove') return [`${a?.title}`, t('ai.remove')]; const f = p.fields, when = `${fmtDate(f.date ?? a?.date ?? trip.startDate, lang)} ${f.startTime ?? a?.startTime ?? ''}`; return p.op === 'add' ? [`${f.title}`, `${t('ai.add')} · ${when}`] : [f.title && f.title !== a?.title ? `${a?.title} → ${f.title}` : `${a?.title}`, `${when}${(f.startTime && f.startTime !== a?.startTime) || (f.date && f.date !== a?.date) ? ` (${t('ai.was', { when: `${fmtDate(a!.date, lang)} ${a?.startTime ?? ''}` })})` : ''}`] }
  const apply = async () => {
    const before = acts, ops = m.proposals!.flatMap((p) => {
      if (p.op === 'add') return [opSet('itineraryActivities', newRecord('itineraryActivities', { ...p.fields, order: orderFor(p.fields.startTime ?? null) }, trip))]
      const a = before.find((x) => x.id === p.activityId); if (!a) return []
      // Removing by suggestion marks as skipped: tickets and history stay, and it can be reopened.
      return [opPatch('itineraryActivities', a.id, p.op === 'remove' ? { status: 'skipped' } : { ...p.fields, ...(p.fields.startTime ? { order: orderFor(p.fields.startTime) } : {}), ...(p.fields.place && p.fields.lat === undefined ? { lat: null, lon: null } : {}) } as Partial<Activity>)]
    })
    const undo = ops.flatMap((o) => { const a = before.find((x) => x.id === o.id); return a ? [opSet('itineraryActivities', a)] : [opDel('itineraryActivities', o.id)] })
    await commit([...ops, opPatch('aiConversations', m.id, { applied: true })])
    toast(t('ai.applied'), { undo: () => void commit([...undo, opPatch('aiConversations', m.id, { applied: false })]) })
  }
  return (
    <div className="flex gap-3"><span className="grid size-9 flex-none place-items-center rounded-full bg-burgundy"><Star size={18} /></span><div className="min-w-0 flex-1"><div className="w-fit max-w-full rounded-xl rounded-tl-sm bg-paper px-4 py-3 whitespace-pre-line ring-1 ring-line">{m.text}{m.demo && <span className="mt-1.5 block text-[0.9rem] text-gold-ink">{t('ai.demo')}</span>}</div>
      {m.proposals && <div className="mt-3 rounded-[10px] bg-sand p-4"><p className="eyebrow text-burgundy">{t('ai.proposed')}</p><ul className="mt-1.5 divide-y divide-[#d3c8b4]">{m.proposals.map((p, i) => { const [a, b] = line(p), act = acts.find((x) => x.id === p.activityId); return <li key={i} className="py-2 leading-snug"><b className="block text-slate">{a}</b><span className="block">{b}</span><span className="block text-mute">{p.reason}</span>{act?.bookingRef && <span className="block text-burgundy">{t('ai.booked', { ref: act.bookingRef })}</span>}</li> })}</ul><button className="btn btn-primary mt-3 w-full" disabled={m.applied} onClick={() => void apply()}>{m.applied ? <><Check size={18} />{t('ai.done')}</> : t('ai.apply')}</button></div>}
    </div></div>
  )
}
