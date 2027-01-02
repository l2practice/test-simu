import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Archive, BookOpen, CalendarCheck, CalendarDays, CalendarPlus, CalendarSync, ChevronRight, CloudSun, Compass, Copy, FileSpreadsheet, Home, Images, Landmark, LifeBuoy, LogOut, MapPin, MountainSnow, Pencil, Plus, Receipt, RefreshCw, Search, Settings as Cog, Sparkles, Trash2, TreePine, TriangleAlert, X } from 'lucide-react'
import type { CalendarRole, City, Trip } from '../lib/types'
import { COLLECTIONS } from '../lib/types'
import { Bar, Empty, Form, Label, Logo, Notice, Out, Photo, Screen, Sheet, Spinner, Toggle, TripSwitch, type FieldDef } from '../ui/kit'
import { Insights } from '../ui/blocks'
import { CURRENCIES } from '../ui/forms'
import { VistaRail } from '../motion/VistaRail'
import { dyn, useT } from '../lib/i18n'
import { commit, getRepo, leave, newRecord, opDel, opSet, openTrip, realNow, resetDemo, saveSettings, saveTrip, signInLive, startDemo, toast, useColl, usePending, useSettings, useStore, useTrip } from '../lib/store'
import { scheduledPhase } from '../lib/phase'
import { addDays, daysBetween, fmtDate, fmtRange, fmtStamp, validTz, zoned } from '../lib/time'
import { blankTrip, chooseLang, uid } from '../lib/make'
import { detectTrips, travelWindows, type DetectedTrip } from '../lib/calendar'
import { clearTripCopies, calendarPrefs, pendingPush, pushToCalendar, refreshCalendar, useCal } from '../lib/calstore'
import { fold } from '../lib/match'
import { geocode, type PlaceHit } from '../lib/weather'
import { AIRPORTS, COUNTRIES, findCountry } from '../lib/places'
import { api, gasUrl, liveConfigured } from '../lib/gas'
import { imageCanvas } from '../lib/pdf'
import { seedPrep, seedReturn } from './Checklist'
import { guessMapping, parseSheet, planMerge, sheetIdFromUrl, specFor, type MergePlan, type ParsedSheet, type Workbook } from '../lib/importer'
import { orderFor } from '../lib/plan'
import type { Op } from '../lib/repo'

/* ---------- Login ---------- */
export function Login() {
  const { t, lang } = useT(), [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); try { await signInLive() } catch (e) { const c = (e as { code?: string }).code; if (c !== 'auth/popup-closed-by-user') toast(c === 'auth/popup-blocked' ? t('login.popup') : (e as Error).message, { tone: 'error' }) } finally { setBusy(false) } }
  return (
    <main className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.5fr_1fr]">
      <div className="h-[56dvh] min-h-[320px] lg:h-dvh"><VistaRail name={t('disc.places')} eyebrow={t('disc.guide')} vistas={[{ id: 'f', label: 'Fuji', title: 'Fuji', icon: MountainSnow, photo: '/photos/fuji.webp' }, { id: 'k', label: 'Kyoto', title: 'Kyoto', icon: Landmark, photo: '/photos/kyoto-street.webp' }, { id: 'i', label: 'Inari', title: 'Fushimi Inari', icon: TreePine, photo: '/photos/inari-fox.webp' }]} /></div>
      <div className="flex flex-1 flex-col justify-center px-7 py-7 lg:px-14"><Logo /><h1 className="mt-4 text-[2.1rem] leading-[1.1]"><em>{t('login.tag')}</em></h1><p className="mt-2 max-w-[38ch] text-mute">{t('login.body')}</p>
        <div className="mt-6 grid gap-2.5">{liveConfigured && <button className="btn btn-primary" disabled={busy} onClick={() => void go()}>{busy ? t('ui.working') : t('login.google')}</button>}<button className={`btn ${liveConfigured ? 'btn-line' : 'btn-primary'}`} onClick={() => void startDemo()}>{t('login.demo')}</button></div>
        {!liveConfigured && <p className="mt-3 text-[0.95rem] text-mute">{t('login.unconfigured')}</p>}
        <button className="mt-4 min-h-[44px] self-start text-burgundy" lang={lang === 'vi' ? 'en' : 'vi'} onClick={() => { const l = lang === 'vi' ? 'en' : 'vi'; chooseLang(l); useStore.setState((s) => ({ settings: { ...s.settings, lang: l } })) }}>{lang === 'vi' ? 'English' : 'Tiếng Việt'}</button></div>
    </main>
  )
}

/* ---------- My Trips ---------- */
export function Trips() {
  const { t, lang } = useT(), nav = useNavigate(), trips = useStore((s) => s.trips), ready = useStore((s) => s.tripsReady), now = realNow(), events = useCal((s) => s.events), settings = useSettings()
  const [q, setQ] = useState<string | null>(null), [menu, setMenu] = useState<Trip | null>(null), [making, setMaking] = useState<string | null>(null)
  useEffect(() => { void refreshCalendar() }, [])
  const today = zoned(now, settings.homeTimeZone).date
  const found = useMemo(() => detectTrips(events, calendarPrefs(), trips, today).filter((d) => !settings.dismissed.includes(`trip_${d.event.id}`)), [events, trips, today, settings])
  const list = q ? trips.filter((x) => `${x.title} ${x.cities.map((c) => c.name).join(' ')}`.toLowerCase().includes(q.toLowerCase())) : trips
  const ph = (x: Trip) => (x.status === 'archived' ? 'after' : scheduledPhase(x, now)), up = list.filter((x) => ph(x) !== 'after').sort((a, b) => a.startDate.localeCompare(b.startDate)), past = list.filter((x) => ph(x) === 'after').sort((a, b) => b.startDate.localeCompare(a.startDate))
  const open = (x: Trip) => { openTrip(x.id); nav('/') }
  const [main, ...later] = up
  const accept = async (d: DetectedTrip) => { setMaking(d.event.id); const id = await createFromCalendar(d, t); setMaking(null); openTrip(id); nav('/'); toast(t('trips.created')) }
  const days = (x: Trip) => t('ui.days', { n: daysBetween(x.startDate, x.endDate) + 1 })
  const row = (x: Trip, tag?: string) => <li key={x.id} className="flex items-center gap-1"><button className="flex min-w-0 flex-1 items-center gap-4 py-2.5 text-left" onClick={() => open(x)}><Photo src={x.cover} className="h-16 w-24 flex-none rounded-md" /><span className="min-w-0 flex-1 leading-tight">{tag && <span className="eyebrow !text-[0.68rem] text-mute">{tag}</span>}<b className="block truncate font-serif text-[1.25rem] font-medium text-slate">{x.title}</b><span className="text-[0.95rem] text-mute">{fmtRange(x.startDate, x.endDate, lang)} · {days(x)}</span></span></button><button className="icon-btn" aria-label={t('trips.options', { title: x.title })} onClick={() => setMenu(x)}><ChevronRight size={20} /></button></li>
  return (
    <Screen title={t('trips.title')} back="/" right={<button className="icon-btn" aria-label={t('search.go')} onClick={() => setQ((v) => (v === null ? '' : null))}><Search size={21} strokeWidth={1.6} /></button>}>
      {q !== null && <input autoFocus type="search" className="field mb-4" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('trips.search')} aria-label={t('trips.search')} />}
      {found.map((d) => <section key={d.event.id} className="mb-5 rounded-xl border border-gold bg-[#f3ead8] p-4"><p className="eyebrow text-gold-ink">{t('trips.found')}</p><p className="mt-1 font-serif text-[1.4rem] leading-tight text-slate">{d.title}</p><p>{fmtRange(d.startDate, d.endDate, lang)}{d.flights.length ? ` · ${t('trips.flights', { n: d.flights.length })}` : ''}</p>{d.cities.length > 0 && <p className="text-mute">{d.cities.map((c) => c.name).join(' → ')}</p>}<div className="mt-3 flex gap-2.5"><button className="btn btn-primary flex-1" disabled={!!making} onClick={() => void accept(d)}>{making === d.event.id ? t('ui.working') : t('trips.make')}</button><button className="btn btn-line" onClick={() => void saveSettings({ dismissed: [...settings.dismissed, `trip_${d.event.id}`] })}>{t('ui.notNow')}</button></div></section>)}
      {!ready ? <Spinner label={t('ui.loading')} /> : !trips.length ? <Empty icon={Compass} title={t('trips.emptyTitle')} text={t('trips.emptyText')} /> : <>
        {main && <div className="overflow-hidden rounded-xl border rule"><button className="relative isolate block w-full text-left" onClick={() => open(main)}><Photo src={main.cover} className="absolute inset-0 -z-10 size-full" /><div className="scrim absolute inset-0 -z-10" /><span className="flex min-h-[230px] flex-col justify-between p-4 text-white"><span className="eyebrow self-start rounded bg-burgundy px-2.5 py-1.5 !text-[0.7rem]">{ph(main) === 'before' ? t('trips.upcoming') : t('trips.now')}</span><span><b className="block font-serif text-[2.1rem] leading-none font-medium">{main.title}</b><span className="eyebrow mt-2 block !text-[0.74rem]">{fmtRange(main.startDate, main.endDate, lang)} · {days(main)}</span></span></span></button><div className="flex items-center gap-3 bg-paper pl-4"><span className="whitespace-nowrap">{t('today.readiness')} <b>{main.readiness ?? 0}%</b></span><Bar value={main.readiness ?? 0} label={t('today.readiness')} /><button className="icon-btn" aria-label={t('trips.options', { title: main.title })} onClick={() => setMenu(main)}><ChevronRight size={20} /></button></div></div>}
        {later.length > 0 && <ul className="mt-3 divide-y divide-line">{later.map((x) => row(x, t('trips.future')))}</ul>}
        {past.length > 0 && <section className="mt-5 border-t rule pt-4"><Label>{t('trips.past')}</Label><ul className="divide-y divide-line">{past.map((x) => row(x))}</ul></section>}
      </>}
      <div className="mt-5 grid gap-2.5"><Link to="/trip/new" className="btn btn-primary"><Plus size={19} />{t('trips.new')}</Link><div className="grid grid-cols-2 gap-2.5"><Link to="/import" className="btn btn-line"><FileSpreadsheet size={18} />{t('imp.short')}</Link><Link to="/calendar#when" className="btn btn-line"><CalendarDays size={18} />{t('trips.when')}</Link></div></div>
      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title ?? ''}>{menu && <ul className="divide-y divide-line">
        {([[Home, t('trips.open'), () => open(menu)], [Pencil, t('trips.edit'), () => nav(`/trip/${menu.id}/edit`)], [Copy, t('ui.duplicate'), async () => { await duplicateTrip(menu); setMenu(null); toast(t('trips.duplicated')) }], [Archive, menu.status === 'archived' ? t('trips.unarchive') : t('trips.archive'), () => { void saveTrip({ status: menu.status === 'archived' ? 'active' : 'archived' }, menu.id).done; setMenu(null) }], [Trash2, t('trips.delete'), async () => { if (!confirm(t('trips.deleteAsk', { title: menu.title }))) return; await deleteTrip(menu); setMenu(null); toast(t('ui.deleted')) }]] as [typeof Home, string, () => void][]).map(([I, l, f]) => <li key={l}><button className="flex min-h-[52px] w-full items-center gap-3 text-left text-slate" onClick={f}><I size={20} strokeWidth={1.5} className="text-burgundy" />{l}</button></li>)}</ul>}</Sheet>
    </Screen>
  )
}

async function createFromCalendar(d: DetectedTrip, t: ReturnType<typeof useT>['t']) {
  const s = useStore.getState().settings, base = blankTrip(s, d.startDate)
  if (!d.cities.length) {
    // "Du lịch Đà Lạt" names the place even when no flight does.
    const name = d.title.replace(/^(du lịch|đi chơi|chuyến đi|đi|trip to|travel to|holiday in|vacation in|visit)\s+/i, '').replace(/[\d/–-]+\s*$/, '').trim()
    const a = AIRPORTS.find((x) => fold(x.city) === fold(name)), known = findCountry(name), isCountry = COUNTRIES.some((c) => [c.en, c.vi].some((n) => fold(n) === fold(name)))
    const g = a || isCountry || !name || (name === d.title && !known) ? null : (await geocode(name).catch(() => []))[0]
    if (a) d = { ...d, cities: [{ name: a.city, country: a.country, lat: a.lat, lon: a.lon }], timeZone: d.timeZone ?? a.tz }
    else if (g) d = { ...d, cities: [{ name: g.name, country: g.country, lat: g.lat, lon: g.lon }], timeZone: d.timeZone ?? g.timeZone }
    else if (known && !isCountry) d = { ...d, cities: [{ name, country: known.code, lat: null, lon: null }], timeZone: d.timeZone ?? known.tz }
  }
  const { id, done } = saveTrip({ ...base, title: d.title, startDate: d.startDate, endDate: d.endDate, timeZone: d.timeZone ?? s.homeTimeZone, homeTimeZone: s.homeTimeZone, currency: d.currency ?? base.currency, cities: d.cities, cover: d.country === 'JP' ? '/photos/fuji.webp' : d.country === 'TW' ? '/photos/taipei.webp' : null, calendarEventId: d.event.id })
  await done
  openTrip(id)
  // Flights and bookings are left for the traveller to review on Today, not added silently.
  const trip = { ...base, ...d, id, tripId: id, ownerId: useStore.getState().user?.uid ?? '', timeZone: d.timeZone ?? s.homeTimeZone, createdAt: 0, updatedAt: 0 } as unknown as Trip
  await seedPrep(trip, t); await seedReturn(trip, t)
  return id
}

/** Copies the plan, never the history: statuses reset, and tickets, references and spending stay behind. */
async function duplicateTrip(src: Trip) {
  const all = await getRepo().readTrip(src.id), id = uid(), { id: _, ...rest } = src
  await saveTripAs({ ...rest, title: `${src.title} (2)`, status: 'active', phaseOverride: null, calendarEventId: null, readiness: 0 } as Partial<Trip>, id)
  const t2 = { ...src, id, tripId: id }, ops: Op[] = [], map = new Map<string, string>()
  for (const d of all.destinations) { const n = uid(); map.set(d.id, n); ops.push(opSet('destinations', newRecord('destinations', { ...(d as object), id: n }, t2))) }
  for (const a of all.itineraryActivities as any[]) ops.push(opSet('itineraryActivities', newRecord('itineraryActivities', { ...a, id: uid(), status: 'planned', bookingRef: null, calendarEventId: null, calendarHash: null, importMeta: null, destinationId: map.get(a.destinationId) ?? null }, t2)))
  for (const a of all.preparationTasks) ops.push(opSet('preparationTasks', newRecord('preparationTasks', { ...(a as object), id: uid(), done: false, blockedAt: null, importMeta: null }, t2)))
  for (const a of all.packingItems) ops.push(opSet('packingItems', newRecord('packingItems', { ...(a as object), id: uid(), packed: false, prepared: false, importMeta: null }, t2)))
  for (const a of all.returnTasks) ops.push(opSet('returnTasks', newRecord('returnTasks', { ...(a as object), id: uid(), done: false, importMeta: null }, t2)))
  await commit(ops)
}
const saveTripAs = (t: Partial<Trip>, id: string) => commit([{ kind: 'set', coll: 'trips', tripId: id, id, data: { ...t, id, tripId: id, createdAt: realNow(), updatedAt: realNow() } }])
async function deleteTrip(x: Trip) {
  const all = await getRepo().readTrip(x.id)
  if (useStore.getState().mode === 'live' && gasUrl) for (const d of all.documents as any[]) if (d.driveFileId) await api.removeFile(d.driveFileId).catch(() => {})
  if (useStore.getState().mode === 'live' && gasUrl) await clearTripCopies(x.id).catch((e) => console.warn('calendar copies', e))
  await commit([...COLLECTIONS.flatMap((c) => all[c].map((r) => opDel(c, r.id, x.id))), { kind: 'del', coll: 'trips', tripId: x.id, id: x.id }])
}

/* ---------- Create / edit trip ---------- */
function CityPicker({ value, onChange }: { value: City[]; onChange: (c: City[], hint?: { timeZone?: string; country?: string }) => void }) {
  const { t, lang } = useT(), [q, setQ] = useState(''), [hits, setHits] = useState<PlaceHit[]>([]), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (q.trim().length < 2) return setHits([])
    const near = [...new Map(AIRPORTS.filter((a) => a.city.toLowerCase().startsWith(q.trim().toLowerCase())).map((a) => [a.city, { name: a.city, country: a.country, countryName: COUNTRIES.find((c) => c.code === a.country)?.en ?? '', region: '', lat: a.lat, lon: a.lon, timeZone: a.tz }])).values()].slice(0, 3)
    setHits(near); setBusy(true)
    const h = setTimeout(() => void geocode(q.trim(), lang).then((r) => { if (r.length) setHits(r) }, () => {}).finally(() => setBusy(false)), 350)
    return () => clearTimeout(h)
  }, [q, lang])
  const pick = (c: City, hint?: { timeZone?: string; country?: string }) => { onChange([...value.filter((x) => x.name !== c.name), c], hint); setQ(''); setHits([]) }
  return <div>
    {value.length > 0 && <ul className="mb-2 flex flex-wrap gap-2">{value.map((c) => <li key={c.name} className="inline-flex items-center rounded-full bg-sand pl-3.5 text-slate">{c.name}<button type="button" className="grid size-10 place-items-center" aria-label={`${t('ui.remove')} ${c.name}`} onClick={() => onChange(value.filter((x) => x !== c))}><X size={15} /></button></li>)}</ul>}
    <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('trips.cityPh')} aria-label={t('trips.cityPh')} autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const h = hits[0]; if (h) pick({ name: h.name, country: h.country, lat: h.lat, lon: h.lon }, h) } }} />
    {q.trim().length > 1 && <ul className="panel mt-1 divide-y divide-line">{hits.map((h, i) => <li key={i}><button type="button" className="flex min-h-[46px] w-full items-center gap-2 px-3 text-left" onClick={() => pick({ name: h.name, country: h.country, lat: h.lat, lon: h.lon }, h)}><MapPin size={16} className="text-burgundy" /><span><b className="text-slate">{h.name}</b> <span className="text-mute">{[h.region, h.countryName].filter(Boolean).join(', ')}</span></span></button></li>)}{!busy && !hits.length && <li><button type="button" className="min-h-[46px] w-full px-3 text-left" onClick={() => pick({ name: q.trim(), lat: null, lon: null })}>{t('trips.addAsTyped', { q: q.trim() })}</button></li>}</ul>}
  </div>
}

export function TripForm() {
  const { id } = useParams(), { t } = useT(), nav = useNavigate(), settings = useSettings(), trips = useStore((s) => s.trips), old = trips.find((x) => x.id === id), [, force] = useState(0)
  const from = new URLSearchParams(location.search), today = zoned(realNow(), settings.homeTimeZone).date
  const initial: Record<string, any> = old ?? { ...blankTrip(settings, today), ...(from.get('from') ? { startDate: from.get('from'), endDate: from.get('to') } : {}), starter: true }
  if (id && !old) return <Screen back="/trips"><Spinner label={t('ui.loading')} /></Screen>
  const cur: [string, string][] = CURRENCIES.map((c) => [c, c])
  const fields: FieldDef[] = [
    { name: 'title', label: t('trips.name'), required: true },
    { name: 'startDate', label: t('trips.depart'), type: 'date', required: true, half: true }, { name: 'endDate', label: t('trips.return'), type: 'date', required: true, half: true },
    { name: 'cities', label: t('trips.cities'), render: (v, set) => <CityPicker value={v.cities ?? []} onChange={(cities, hint) => { const c = COUNTRIES.find((x) => x.code === hint?.country); set({ cities, ...(hint?.timeZone && !v.cities?.length ? { timeZone: hint.timeZone, ...(c ? { currency: c.currency } : {}) } : {}) }) }} /> },
    { name: 'cover', label: t('trips.cover'), render: (v, set) => <CoverPicker value={v.cover} onChange={(cover) => { set({ cover }); force((n) => n + 1) }} /> },
    { name: 'travellers', label: t('trips.travellers'), type: 'tags', hint: t('f.comma') },
    { name: 'timeZone', label: t('trips.tz'), half: true, required: true }, { name: 'homeTimeZone', label: t('trips.homeTz'), half: true, required: true },
    { name: 'currency', label: t('trips.currency'), type: 'select', options: cur, half: true }, { name: 'homeCurrency', label: t('trips.homeCurrency'), type: 'select', options: cur, half: true },
    { name: 'budget', label: t('exp.budget'), type: 'number', min: 0, half: true }, { name: 'returnLeadDays', label: t('trips.lead'), type: 'number', min: 0, half: true },
    ...(!old ? [{ name: 'starter', label: t('trips.starter'), type: 'switch' as const }] : []),
  ]
  return (
    <Screen back title={old ? t('trips.edit') : t('trips.new')}>
      <Form id="trip" fields={fields} initial={initial} validate={(v) => ({ ...(v.endDate < v.startDate ? { endDate: t('trips.endBefore') } : {}), ...(!validTz(v.timeZone) ? { timeZone: t('trips.badTz') } : {}), ...(!validTz(v.homeTimeZone) ? { homeTimeZone: t('trips.badTz') } : {}) }) as Record<string, string>}
        onSubmit={async (v) => {
          const { starter, ...f } = v
          if (old) { const diff = Object.fromEntries(Object.entries(f).filter(([k, x]) => JSON.stringify(x ?? null) !== JSON.stringify((old as any)[k] ?? null))); await saveTrip(diff, old.id).done; toast(t('ui.saved')); return nav(-1) }
          const s = saveTrip({ ...blankTrip(settings, today), ...f }); await s.done
          openTrip(s.id)
          if (starter) { const trip = { ...f, id: s.id, tripId: s.id } as Trip; await seedPrep(trip, t); await seedReturn(trip, t) }
          nav('/'); toast(t('trips.created'))
        }} />
      <button form="trip" className="btn btn-primary mt-6 w-full">{old ? t('ui.save') : t('trips.createBtn')}</button>
    </Screen>
  )
}

const COVERS = ['fuji', 'kyoto-street', 'torii', 'inari-fox', 'kyoto-skyline', 'taipei', 'sakura', 'autumn']
function CoverPicker({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { t } = useT()
  return <div className="no-bar -mx-1 flex gap-2 overflow-x-auto p-1">
    <label className="grid h-16 w-24 flex-none cursor-pointer place-content-center justify-items-center rounded-md border border-dashed border-[#b9ad99] text-center text-[0.9rem] leading-tight text-slate focus-within:outline-2 focus-within:outline-burgundy"><Plus size={18} />{t('trips.ownPhoto')}<input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { onChange((await imageCanvas(f, 1000)).toDataURL('image/webp', 0.72)) } catch { toast(t('vaultErr.type'), { tone: 'error' }) } }} /></label>
    {[...(value?.startsWith('data:') ? [value] : []), ...COVERS.map((c) => `/photos/${c}.webp`)].map((c, i) => <button type="button" key={c.slice(0, 40)} aria-pressed={c === value} aria-label={t('trips.coverN', { n: i + 1 })} onClick={() => onChange(c === value ? null : c)} className={`flex-none rounded-md ${c === value ? 'outline-2 outline-offset-2 outline-burgundy' : ''}`}><Photo src={c} className="h-16 w-24 rounded-md" /></button>)}
  </div>
}

/* ---------- Import Google Sheets ---------- */
interface Loaded { book: Workbook; map: Record<string, Record<string, number>>; off: Set<string> }
export function Import() {
  const { t, lang } = useT(), nav = useNavigate(), trip = useTrip(), mode = useStore((s) => s.mode), data = useStore((s) => s.data), settings = useSettings()
  const [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [l, setL] = useState<Loaded | null>(null), [into, setInto] = useState<'new' | 'current'>('new'), [mapping, setMapping] = useState<string | null>(null), [twins, setTwins] = useState(false)
  const load = async (f: () => Promise<Workbook>) => {
    setBusy(true); setErr(''); setL(null)
    try {
      const book = await f(), map: Loaded['map'] = {}
      for (const s of book.sheets) { const spec = specFor(s.name); if (spec) map[s.name] = guessMapping(spec, s.headers) }
      if (!Object.keys(map).length) throw new Error(t('imp.noSheets'))
      if (trip && data.importHistory.some((h) => h.sourceId === book.id)) setInto('current')
      else if (!Object.keys(map).some((n) => specFor(n)!.coll === 'trip') && trip) setInto('current')
      setL({ book, map, off: new Set() })
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const fromFile = async (f: File): Promise<Workbook> => {
    const { default: readXlsx } = await import('read-excel-file/browser')
    const sheets = (await readXlsx(f)) as unknown as { sheet: string; data: unknown[][] }[]
    return { id: `file:${f.name}`, title: f.name.replace(/\.xlsx$/i, ''), modified: f.lastModified, sheets: sheets.map((s) => ({ name: s.sheet, headers: (s.data[0] ?? []).map((h) => String(h ?? '')), rows: s.data.slice(1) })) }
  }
  const view = useMemo(() => {
    if (!l) return null
    const parsed: Record<string, ParsedSheet> = {}, tripSheet = l.book.sheets.find((s) => l.map[s.name] && specFor(s.name)!.coll === 'trip')
    const info = tripSheet ? parseSheet(specFor(tripSheet.name)!, vertical(tripSheet), vertical(tripSheet) === tripSheet ? l.map[tripSheet.name] : guessMapping(specFor(tripSheet.name)!, vertical(tripSheet).headers)) : null
    const head = info?.rows[0]?.fields as Record<string, any> | undefined
    const range = into === 'current' && trip ? trip : head?.startDate ? { startDate: head.startDate, endDate: head.endDate } : null
    for (const s of l.book.sheets) if (l.map[s.name] && !l.off.has(s.name) && s !== tripSheet) parsed[s.name] = parseSheet(specFor(s.name)!, s, l.map[s.name], range)
    const plans: Record<string, MergePlan> = {}
    for (const [n, p] of Object.entries(parsed)) plans[n] = planMerge(p, into === 'current' ? (data[p.spec.coll as never] as any[]) : [], l.book.id)
    return { parsed, plans, head, info, issues: [...(info && into === 'new' ? info.issues : []), ...Object.values(parsed).flatMap((p) => p.issues)] }
  }, [l, into, data, trip])
  const errors = view?.issues.filter((i) => i.level === 'error') ?? [], twinN = view ? Object.values(view.plans).reduce((n, p) => n + p.lookalikes.length, 0) : 0, conflicts = view ? Object.values(view.plans).flatMap((p) => p.conflicts) : []
  const total = view ? Object.values(view.plans).reduce((n, p) => n + p.add.length + p.update.length, 0) : 0, canNew = !!view?.head?.startDate
  const save = async () => {
    if (!l || !view) return
    setBusy(true)
    try {
      let target = trip!
      if (into === 'new') {
        const h = view.head!, today = zoned(realNow(), settings.homeTimeZone).date, c = findCountry(`${h.title} ${h.cities ?? ''}`), names = String(h.cities ?? '').split(/[,;]/).map((x) => x.trim()).filter(Boolean)
        const cities = await Promise.all(names.map(async (name): Promise<City> => { const a = AIRPORTS.find((x) => x.city.toLowerCase() === name.toLowerCase()); const g = a ? null : (await geocode(name).catch(() => []))[0]; return { name, country: a?.country ?? g?.country, lat: a?.lat ?? g?.lat ?? null, lon: a?.lon ?? g?.lon ?? null } }))
        const f: Partial<Trip> = { ...blankTrip(settings, today), title: h.title, startDate: h.startDate, endDate: h.endDate, timeZone: validTz(h.timeZone ?? '') && h.timeZone ? h.timeZone : c?.tz ?? settings.homeTimeZone, currency: h.currency ?? c?.currency ?? 'VND', budget: h.budget ?? null, cities, travellers: String(h.travellers ?? '').split(/[,;]/).map((x) => x.trim()).filter(Boolean), cover: c?.code === 'JP' ? '/photos/fuji.webp' : null }
        const s = saveTrip(f); await s.done; target = { ...f, id: s.id, tripId: s.id } as Trip
      }
      const version = data.importHistory.filter((h) => h.sourceId === l.book.id).length + 1, ops: Op[] = []
      let added = 0, updated = 0
      for (const p of Object.values(view.plans)) {
        for (const a of p.add) { added++; const f: any = { ...a.fields, id: a.id, importMeta: { sourceId: l.book.id, rowKey: a.rowKey, version, snapshot: a.snapshot } }; if (p.coll === 'itineraryActivities') { f.order = orderFor(f.startTime ?? null); f.reminderMin = settings.defaultActivityReminder } if (p.coll === 'documents') { f.extracted = null; f.mimeType = 'application/pdf'; f.size = 0; f.upload = 'device'; f.sensitive = ['passport', 'visa'].includes(f.category) } if (p.coll === 'expenses') { f.date ??= target.startDate; f.currency ??= target.currency } if (p.coll === 'returnTasks') f.order = a.fields.order ?? added; ops.push(opSet(p.coll, newRecord(p.coll, f, target))) }
        for (const u of p.update) { updated++; const f: any = { ...u.fields, importMeta: { sourceId: l.book.id, rowKey: u.rowKey, version, snapshot: u.snapshot }, updatedAt: realNow() }; if (p.coll === 'itineraryActivities' && 'startTime' in u.fields) f.order = orderFor(u.fields.startTime as string | null); ops.push({ kind: 'patch', coll: p.coll, tripId: target.id, id: u.id, data: f }) }
      }
      ops.push(opSet('importHistory', newRecord('importHistory', { sourceId: l.book.id, title: l.book.title, version, added, updated, conflicts: conflicts.length }, target)))
      await commit(ops); openTrip(target.id); nav('/plan'); toast(t('imp.done', { a: added, u: updated }))
    } finally { setBusy(false) }
  }
  const mSheet = l?.book.sheets.find((s) => s.name === mapping), mSpec = mSheet && specFor(mSheet.name)
  return (
    <Screen back title={t('imp.title')} sub={t('imp.sub')}>
      <form onSubmit={(e) => { e.preventDefault(); const id = sheetIdFromUrl(url); if (!id) return setErr(t('imp.badUrl')); void load(() => api.sheet(id)) }}><label className="eyebrow mb-1.5 block text-slate" htmlFor="sheet">{t('imp.link')}</label><div className="flex gap-2"><input id="sheet" className="field" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" disabled={mode === 'demo'} /><button className="btn btn-primary" disabled={busy || mode === 'demo' || !url}>{t('imp.read')}</button></div>{mode === 'demo' && <p className="mt-1.5 text-mute">{t('imp.demo')}</p>}</form>
      <div className="mt-3 flex flex-wrap gap-x-5"><label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-burgundy focus-within:underline"><FileSpreadsheet size={18} />{t('imp.file')}<input type="file" accept=".xlsx" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(() => fromFile(f)); e.target.value = '' }} /></label><a className="inline-flex min-h-[44px] items-center text-burgundy" href="/templates/via-trip-template.xlsx" download>{t('imp.template')}</a>{mode === 'live' && gasUrl && <button className="min-h-[44px] text-burgundy" disabled={busy} onClick={async () => { setBusy(true); try { const r = await api.sheetTemplate(); setUrl(r.url); window.open(r.url, '_blank', 'noopener') } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }}>{t('imp.makeSheet')}</button>}</div>
      {err && <p role="alert" className="mt-3 rounded-[10px] bg-blush p-3.5">{err}</p>}{busy && <Spinner label={t('ui.working')} />}
      {l && view && <>
        <div className="panel mt-4 flex items-center gap-3 p-3.5"><FileSpreadsheet size={28} strokeWidth={1.4} className="flex-none text-[#2c7a4b]" /><span className="min-w-0 flex-1 leading-snug"><b className="block truncate text-slate">{l.book.title}</b><span className="text-mute">{l.book.modified ? t('imp.edited', { at: fmtStamp(l.book.modified, lang) }) + ' · ' : ''}{t('imp.sheets', { n: l.book.sheets.length })}</span></span><button className="icon-btn -mr-2" aria-label={t('ui.remove')} onClick={() => setL(null)}><X size={18} /></button></div>
        {trip && <div className="mt-4"><label className="mb-1 block font-medium text-slate" htmlFor="into">{t('imp.into')}</label><select id="into" className="field" value={into} onChange={(e) => setInto(e.target.value as never)}><option value="new" disabled={!canNew}>{t('imp.newTrip')}{view.head?.title ? `: ${view.head.title}` : ''}</option><option value="current">{trip.title}</option></select></div>}
        <section className="mt-5"><Label>{t('imp.preview')}</Label><ul className="panel divide-y divide-line">{l.book.sheets.map((s) => { const spec = specFor(s.name), p = view.plans[s.name]; return <li key={s.name} className="flex min-h-[58px] items-center gap-3 px-3.5 py-2">{spec && spec.coll !== 'trip' && <input type="checkbox" className="size-5 accent-burgundy" aria-label={s.name} checked={!l.off.has(s.name)} onChange={() => setL({ ...l, off: new Set(l.off.has(s.name) ? [...l.off].filter((x) => x !== s.name) : [...l.off, s.name]) })} />}<span className="min-w-0 flex-1 leading-snug"><b className="text-slate">{s.name}</b><span className="block text-mute">{!spec ? t('imp.ignored') : spec.coll === 'trip' ? (view.head ? `${view.head.title} · ${view.head.startDate} → ${view.head.endDate}` : t('imp.tripBad')) : p ? ([['nNew', p.add.length], ['nUpd', p.update.length], ['nSame', p.same]] as const).filter(([, n]) => n).map(([k, n]) => dyn(t, 'imp', k).replace('#', String(n))).join(' · ') || t('imp.nothing') : t('imp.off')}</span></span>{spec && spec.coll !== 'trip' && <button className="min-h-[44px] text-burgundy" onClick={() => setMapping(s.name)}>{t('imp.columns')}</button>}</li> })}</ul></section>
        {view.issues.length > 0 && <details className="mt-4 rounded-[10px] bg-sand p-3.5" open={errors.length > 0}><summary className="cursor-pointer font-medium text-slate">{t('imp.issues', { e: errors.length, w: view.issues.length - errors.length })}</summary><ul className="mt-2 space-y-1">{view.issues.slice(0, 30).map((i, k) => <li key={k} className={i.level === 'error' ? 'text-burgundy' : ''}>{t('imp.at', { sheet: i.sheet, row: i.row, field: i.field })}: {dyn(t, 'issue', i.code)}{i.value ? ` (${i.value})` : ''}</li>)}</ul></details>}
        {twinN > 0 && <button className="mt-4 block w-full text-left" onClick={() => setTwins(true)}><Notice icon={TriangleAlert} title={t('imp.dupes')}>{t('imp.dupesBody', { n: twinN })}</Notice></button>}
        {conflicts.length > 0 && <div className="mt-4"><Notice icon={TriangleAlert} title={t('imp.conflicts', { n: conflicts.length })} tone="sand">{conflicts.slice(0, 5).map((c, i) => <span key={i} className="block">{c.label}: {c.field} · {t('imp.keep', { yours: String(c.yours ?? '–'), sheet: String(c.sheet ?? '–') })}</span>)}</Notice></div>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy || (into === 'new' && !canNew) || (into === 'current' && !total)} onClick={() => void save()}>{into === 'current' && !total ? t('imp.nothing') : t('imp.go', { n: total })}</button>
      </>}
      <Sheet open={!!mapping} onClose={() => setMapping(null)} title={t('imp.mapTitle', { sheet: mapping ?? '' })} footer={<button className="btn btn-primary flex-1" onClick={() => setMapping(null)}>{t('ui.doneBtn')}</button>}>{mSheet && mSpec && <div className="space-y-2">{mSpec.cols.map((c) => <label key={c.field} className="grid grid-cols-[1fr_1.3fr] items-center gap-3"><span className="text-slate">{c.names[0]}{c.required && <span className="text-burgundy"> *</span>}</span><select className="field" value={l!.map[mSheet.name][c.field] ?? -1} onChange={(e) => setL({ ...l!, map: { ...l!.map, [mSheet.name]: { ...l!.map[mSheet.name], [c.field]: +e.target.value } } })}><option value={-1}>{t('imp.noCol')}</option>{mSheet.headers.map((h, i) => <option key={i} value={i}>{h || `#${i + 1}`}</option>)}</select></label>)}</div>}</Sheet>
      <Sheet open={twins} onClose={() => setTwins(false)} title={t('imp.dupes')}><p className="mb-2 text-mute">{t('imp.dupesHelp')}</p><ul className="divide-y divide-line">{view && Object.entries(view.plans).flatMap(([n, p]) => p.lookalikes.map((x) => <li key={n + x.rowKey} className="py-2"><b className="text-slate">{x.label}</b> <span className="text-mute">{n}</span></li>))}</ul></Sheet>
    </Screen>
  )
}
/** The Trip sheet may be one row, or "Field | Value" down the page. */
function vertical(s: Workbook['sheets'][number]) {
  if (s.headers.filter(Boolean).length > 2) return s
  const all = [s.headers as unknown[], ...s.rows]
  return { name: s.name, headers: all.map((r) => String(r[0] ?? '')), rows: [all.map((r) => r[1])] }
}

/* ---------- Calendar ---------- */
export function Calendar() {
  const { t, lang } = useT(), trip = useTrip(), nav = useNavigate(), cal = useCal(), settings = useSettings(), mode = useStore((s) => s.mode), acts = useColl('itineraryActivities'), [len, setLen] = useState(5), [busy, setBusy] = useState(false)
  useEffect(() => { void refreshCalendar() }, [])
  useEffect(() => { if (location.hash === '#when') document.getElementById('when')?.scrollIntoView() }, [])
  const confirmed = useStore((s) => s.planConfirmed), prefs = calendarPrefs(), today = zoned(realNow(), settings.homeTimeZone).date
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const windows = useMemo(() => (cal.events.length ? travelWindows(cal.events, prefs, settings.homeTimeZone, addDays(today, 7), 170, len) : []), [cal.events, settings, today, len])
  const wait = trip ? pendingPush(trip, acts, cal.mine, confirmed) : null, n = (wait?.upsert.length ?? 0) + (wait?.remove.length ?? 0), target = settings.syncCalendarId ?? prefs.find((p) => p.role === 'travel')?.id ?? ''
  if (cal.status === 'unconfigured') return <Screen back title={t('cal.title')}><Empty icon={CalendarSync} title={t('cal.offTitle')} text={t('cal.offBody')} /></Screen>
  return (
    <Screen back title={t('cal.title')} sub={t('cal.sub')} right={<button className="icon-btn" aria-label={t('wx.refresh')} onClick={() => void refreshCalendar(true)}><RefreshCw size={19} strokeWidth={1.6} className={cal.status === 'loading' ? 'animate-spin' : ''} /></button>}>
      {mode === 'demo' && <p className="mb-4 rounded-[10px] bg-sand p-3.5">{t('cal.demo')}</p>}
      {cal.status === 'error' && <div className="mb-4"><Notice icon={TriangleAlert} title={t('cal.error')}>{cal.error}</Notice></div>}
      {cal.fetchedAt && <p className="-mt-2 mb-4 text-[0.95rem] text-mute">{t('wx.updated', { at: fmtStamp(cal.fetchedAt, lang) })}{cal.error ? ` · ${t('ui.offlineShort')}` : ''}</p>}
      {trip && <section><Label>{t('cal.forTrip', { title: trip.title })}</Label><Insights trip={trip} /></section>}
      {trip && <section className="mt-7"><Label>{t('cal.syncOut')}</Label><p className="mb-3 text-mute">{t('cal.syncOutBody')}</p><label className="mb-1 block font-medium text-slate" htmlFor="tocal">{t('cal.target')}</label><select id="tocal" className="field" value={target} onChange={(e) => void saveSettings({ syncCalendarId: e.target.value })}><option value="" disabled>{t('cal.choose')}</option>{prefs.filter((p) => p.role !== 'info' && p.role !== 'ignore').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="btn btn-primary mt-3 w-full" disabled={!n || !target || busy} onClick={async () => { setBusy(true); try { const k = await pushToCalendar(trip, acts, target); toast(t('cal.pushed', { n: k })) } catch (e) { toast((e as Error).message, { tone: 'error' }) } finally { setBusy(false) } }}>{busy ? t('ui.working') : n ? <><CalendarPlus size={18} />{t('cal.push', { n })}</> : <><CalendarCheck size={18} />{t('cal.inSync')}</>}</button><Toggle on={settings.autoSyncCalendar} onChange={(v) => void saveSettings({ autoSyncCalendar: v })} label={t('cal.auto')} hint={t('cal.autoHint')} /></section>}
      <section id="when" className="mt-7"><Label>{t('cal.when')}</Label><p className="text-mute">{t('cal.whenBody')}</p><label className="mt-3 flex items-center gap-3"><span className="font-medium whitespace-nowrap text-slate">{t('cal.length', { n: len })}</span><input type="range" min={2} max={21} value={len} onChange={(e) => setLen(+e.target.value)} className="h-11 flex-1 accent-burgundy" aria-label={t('cal.length', { n: len })} /></label>
        <ol className="divide-y divide-line border-y rule">{windows.map((w, i) => <li key={w.startDate} className="flex items-start gap-4 py-3.5"><span className="font-serif text-[1.7rem] leading-none text-burgundy">{i + 1}</span><span className="min-w-0 flex-1 leading-snug"><b className="block font-serif text-[1.2rem] font-semibold text-slate">{fmtRange(w.startDate, w.endDate, lang)}</b><span className="block">{w.clashes.length ? t('cal.nClash', { n: w.clashes.length }) : t('cal.noClash')}{w.holidays.length ? ` · ${w.holidays.slice(0, 2).join(', ')}` : ''}</span>{w.clashes.length > 0 && <span className="block text-mute">{w.clashes.slice(0, 3).map((c) => `${c.title} (${fmtDate(zoned(c.start, settings.homeTimeZone).date, lang)})`).join(', ')}{w.clashes.length > 3 ? '…' : ''}</span>}</span><button className="min-h-[44px] text-burgundy" onClick={() => nav(`/trip/new?from=${w.startDate}&to=${w.endDate}`)}>{t('cal.planIt')}</button></li>)}{!windows.length && <li className="py-3 text-mute">{cal.status === 'loading' ? t('ui.loading') : t('cal.noEvents')}</li>}</ol></section>
      <section className="mt-7"><Label>{t('cal.roles')}</Label><p className="mb-1 text-mute">{t('cal.rolesBody')}</p><ul className="divide-y divide-line">{prefs.map((p) => <li key={p.id} className="flex items-center gap-3 py-2"><label className="min-w-0 flex-1 truncate text-slate" htmlFor={`r${p.id}`}>{p.name}</label><select id={`r${p.id}`} className="field !w-[11.5rem]" value={p.role} onChange={async (e) => { const was = p.role; await saveSettings({ calendars: prefs.map((x) => (x.id === p.id ? { ...x, role: e.target.value as CalendarRole } : x)) }); if (was === 'ignore') void refreshCalendar(true) }}>{(['busy', 'travel', 'info', 'ignore'] as const).map((r) => <option key={r} value={r}>{dyn(t, 'role', r)}</option>)}</select></li>)}</ul></section>
    </Screen>
  )
}

/* ---------- More & Settings ---------- */
export function More() {
  const { t } = useT(), trip = useTrip(), mode = useStore((s) => s.mode), user = useStore((s) => s.user)
  const groups: [typeof Home, string, string][][] = [
    [[CalendarSync, t('cal.title'), '/calendar'], [Sparkles, t('ai.title'), '/assistant'], [CloudSun, t('wx.title'), '/weather'], [Compass, t('disc.title'), '/discover']],
    [[Receipt, t('exp.title'), '/expenses'], [Images, t('jour.title'), '/summary'], [LifeBuoy, t('sos.title'), '/emergency'], [Home, t('ret.title'), '/return']],
    [[BookOpen, t('trips.title'), '/trips'], [FileSpreadsheet, t('imp.title'), '/import'], [Cog, t('set.title'), '/settings']],
  ]
  return <Screen title={t('nav.more')} sub={mode === 'demo' ? t('set.demoMode') : user?.email}>{trip && <div className="-mt-2 mb-2"><TripSwitch /></div>}<div className="grid gap-x-12 md:grid-cols-2">{groups.map((g, i) => <ul key={i} className="divide-y divide-line border-b rule py-2">{g.map(([I, l, to]) => <li key={to}><Link to={to} className="flex min-h-[54px] items-center gap-4"><I size={22} strokeWidth={1.5} className="text-burgundy" /><span className="flex-1 font-medium text-slate">{l}</span><ChevronRight size={18} /></Link></li>)}</ul>)}</div></Screen>
}

export function Settings() {
  const { t, lang } = useT(), s = useSettings(), mode = useStore((x) => x.mode), user = useStore((x) => x.user), pending = usePending(), online = useStore((x) => x.online), [status, setStatus] = useState<string | null>(null), [wiping, setWiping] = useState(false)
  const notify = async (on: boolean) => {
    if (!on) return saveSettings({ notify: false })
    if (!('Notification' in window)) return toast(t('set.noNotif'), { tone: 'error' })
    if (mode === 'live') {
      const fb = await import('../lib/firebase'), r = await fb.registerPush().catch((e) => ({ reason: (e as Error).message }))
      if ('token' in r) { await new fb.FirestoreRepo(user!.uid, () => {}).saveDevice(r.token); await saveSettings({ notify: true }); return toast(t('set.pushOn')) }
      if (r.reason === 'denied') return toast(t('set.denied'), { tone: 'error' })
      if ((await Notification.requestPermission()) === 'granted') { await saveSettings({ notify: true }); toast(t('set.foreground')) }
      return
    }
    if ((await Notification.requestPermission()) === 'granted') { await saveSettings({ notify: true }); toast(t('set.foreground')) } else toast(t('set.denied'), { tone: 'error' })
  }
  return (
    <Screen back title={t('set.title')}>
      <section><Label>{t('set.language')}</Label><div className="grid grid-cols-2 gap-2.5">{([['vi', 'Tiếng Việt'], ['en', 'English']] as const).map(([k, l]) => <button key={k} lang={k} aria-pressed={lang === k} className={`btn ${lang === k ? 'btn-primary' : 'btn-line'}`} onClick={() => { chooseLang(k); void saveSettings({ lang: k }) }}>{l}</button>)}</div></section>
      <section className="mt-7"><Label>{t('set.home')}</Label><Form id="home" key={s.homeCity + s.homeTimeZone + s.homeAirports} initial={s} fields={[{ name: 'homeCity', label: t('f.city'), half: true }, { name: 'homeAirports', label: t('set.airports'), type: 'tags', half: true }, { name: 'homeTimeZone', label: t('trips.homeTz'), required: true }, { name: 'workStart', label: t('set.from'), type: 'time', half: true, required: true }, { name: 'workEnd', label: t('set.to'), type: 'time', half: true, required: true }, { name: 'defaultActivityReminder', label: t('set.defRem'), type: 'number', min: 0 }]} validate={(v) => (!validTz(v.homeTimeZone) ? { homeTimeZone: t('trips.badTz') } : {}) as Record<string, string>} onSubmit={(v) => { void saveSettings({ ...v, homeAirports: v.homeAirports.map((x: string) => x.toUpperCase()) }); toast(t('ui.saved')) }} /><p className="mt-2 text-[0.95rem] text-mute">{t('set.hoursHint')}</p><button form="home" className="btn btn-line mt-3 w-full">{t('ui.save')}</button></section>
      <section className="mt-7"><Label>{t('set.reminders')}</Label><Toggle on={s.notify} onChange={(v) => void notify(v)} label={t('set.push')} hint={t('set.pushHint')} />{mode === 'live' && <Toggle on={s.notifyEmail} onChange={(v) => void saveSettings({ notifyEmail: v })} label={t('set.email')} hint={t('set.emailHint')} />}<Link to="/calendar" className="inline-flex min-h-[44px] items-center text-burgundy">{t('set.calHint')}</Link></section>
      <section className="mt-7"><Label>{t('set.privacy')}</Label><Toggle on={s.aiConsent} onChange={(v) => void saveSettings({ aiConsent: v, ...(v ? {} : { aiSensitiveConsent: false, calendarConsentAi: false }) })} label={t('set.ai')} hint={t('set.aiHint')} />{s.aiConsent && <><Toggle on={s.calendarConsentAi} onChange={(v) => void saveSettings({ calendarConsentAi: v })} label={t('set.aiCal')} hint={t('set.aiCalHint')} /><Toggle on={s.aiSensitiveConsent} onChange={(v) => void saveSettings({ aiSensitiveConsent: v })} label={t('set.aiSens')} hint={t('set.aiSensHint')} /></>}</section>
      <section className="mt-7"><Label>{t('set.status')}</Label><dl className="divide-y divide-line border-y rule">{([[t('set.connection'), online ? t('set.online') : t('ui.offlineShort')], [t('set.changes'), pending ? t('set.waiting') : t('set.synced')], [t('set.mode'), mode === 'demo' ? t('set.demoMode') : user?.email ?? '']] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-mute">{k}</dt><dd className="text-slate">{v}</dd></div>)}</dl>{mode === 'live' && <button className="min-h-[44px] text-burgundy" onClick={async () => { setStatus(t('ui.working')); try { const r = await api.ping(); setStatus(`${r.email}${r.owner ? '' : ` (${t('set.notOwner')})`}: ${Object.entries(r.features).map(([k, v]) => `${k} ${v ? '✓' : '✗'}`).join(', ')}`) } catch (e) { setStatus((e as Error).message) } }}>{t('set.test')}</button>}{status && <p role="status" className="text-mute">{status}</p>}</section>
      <section className="mt-7"><Label>{t('set.account')}</Label>
        <button className="flex min-h-[48px] items-center gap-2.5 text-slate" onClick={() => void leave()}><LogOut size={19} />{mode === 'demo' ? t('set.leaveDemo') : t('set.signOut')}</button>
        {mode === 'demo' ? <button className="flex min-h-[48px] items-center gap-2.5 text-burgundy" onClick={() => { if (confirm(t('set.resetAsk'))) void resetDemo() }}><RefreshCw size={19} />{t('set.reset')}</button>
          : <button className="flex min-h-[48px] items-center gap-2.5 text-burgundy" disabled={wiping} onClick={async () => { if (prompt(t('set.wipeAsk')) !== 'DELETE') return; setWiping(true); try { if (gasUrl) { await refreshCalendar(true); for (const x of useStore.getState().trips) await clearTripCopies(x.id).catch(() => {}); await api.wipe() } const fb = await import('../lib/firebase'); await new fb.FirestoreRepo(user!.uid, () => {}).wipe(); indexedDB.deleteDatabase('via-files'); indexedDB.deleteDatabase('keyval-store'); await leave() } catch (e) { toast((e as Error).message, { tone: 'error' }); setWiping(false) } }}><Trash2 size={19} />{wiping ? t('ui.working') : t('set.wipe')}</button>}
      </section>
      <p className="mt-8 text-[0.92rem] text-mute">{t('set.credits')} <Out href="https://open-meteo.com/" className="underline">Open-Meteo</Out>, <Out href="https://www.exchangerate-api.com" className="underline">ExchangeRate-API</Out>, <Out href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</Out>, Wikipedia.</p>
    </Screen>
  )
}
