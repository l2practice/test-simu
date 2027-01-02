import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import { COLLECTIONS, type Base, type Coll, type Collections, type Settings, type Trip } from './types'
import { LocalRepo, type Op, type Repo } from './repo'
import { complete, DEFAULT_SETTINGS, uid } from './make'
import { DEMO_NOW, DEMO_TRIP, demoSeed } from './demo'
import { effectiveNow, readiness, scheduledPhase } from './phase'
import { heldIds } from './files'
import { liveConfigured } from './gas'

type Data = { [K in Coll]: Collections[K][] }
const emptyData = () => Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Data

export interface Toast { id: number; text: string; undo?: () => void; tone?: 'error' }
interface State {
  mode: 'demo' | 'live' | null
  booting: boolean
  user: { uid: string; name: string; email: string; photo: string | null } | null
  trips: Trip[]
  tripsReady: boolean
  tripId: string | null
  data: Data
  dataReady: boolean
  /** True once the server has confirmed the itinerary. Before that, a missing activity may only be missing from the cache. */
  planConfirmed: boolean
  settings: Settings
  settingsReady: boolean
  online: boolean
  pending: Record<string, boolean>
  offlineDocs: string[]
  toast: Toast | null
  tick: number
}
export const useStore = create<State>(() => ({
  mode: null, booting: true, user: null, trips: [], tripsReady: false, tripId: null, data: emptyData(), dataReady: false, planConfirmed: false, settings: DEFAULT_SETTINGS, settingsReady: false,
  online: navigator.onLine, pending: {}, offlineDocs: [], toast: null, tick: Date.now(),
}))
const S = useStore

let repo: Repo | null = null
let offTrip: (() => void) | null = null
let offAll: (() => void)[] = []
export const getRepo = () => repo!

const demoLoaded = Date.now()
export const realNow = () => (S.getState().mode === 'demo' ? DEMO_NOW + (Date.now() - demoLoaded) : Date.now())
setInterval(() => S.setState({ tick: Date.now() }), 20_000)
for (const e of ['online', 'offline']) window.addEventListener(e, () => S.setState({ online: navigator.onLine }))

export function toast(text: string, o: Partial<Toast> = {}) {
  const id = Date.now() + Math.random()
  S.setState({ toast: { id, text, ...o } })
  setTimeout(() => { if (S.getState().toast?.id === id) S.setState({ toast: null }) }, o.undo ? 7000 : o.tone ? 6000 : 3200)
}
const fail = (e: Error) => { console.error(e); toast(e.message, { tone: 'error' }) }

async function attach(r: Repo, mode: 'demo' | 'live') {
  detach()
  repo = r
  S.setState({ mode, booting: false, trips: [], tripsReady: false, settingsReady: false })
  const last = (await idbGet<string>(`last:${mode}`).catch(() => null)) ?? (mode === 'demo' ? DEMO_TRIP : null)
  offAll.push(
    r.watchSettings((s) => S.setState({ settings: { ...DEFAULT_SETTINGS, ...(s ?? {}) }, settingsReady: true })),
    r.watchTrips((trips, p) => {
      S.setState((st) => ({ trips: [...trips].sort((a, b) => a.startDate.localeCompare(b.startDate)), tripsReady: true, pending: { ...st.pending, trips: p } }))
      const { tripId } = S.getState()
      if (tripId && !trips.some((t) => t.id === tripId)) { offTrip?.(); offTrip = null; S.setState({ tripId: null, data: emptyData() }) }
      if (!S.getState().tripId && trips.length) {
        const live = trips.filter((t) => t.status === 'active').sort((a, b) => a.startDate.localeCompare(b.startDate))
        const pick = trips.find((t) => t.id === last) ?? live.find((t) => scheduledPhase(t, realNow()) !== 'after') ?? live.at(-1) ?? trips[0]
        openTrip(pick.id)
      }
    }),
  )
  S.setState({ offlineDocs: await heldIds().catch(() => []) })
}
function detach() { offTrip?.(); offTrip = null; offAll.forEach((f) => f()); offAll = []; S.setState({ trips: [], tripId: null, data: emptyData(), tripsReady: false, dataReady: false }) }

export function openTrip(id: string) {
  if (S.getState().tripId === id) return
  offTrip?.()
  S.setState({ tripId: id, data: emptyData(), dataReady: false, planConfirmed: false })
  void idbSet(`last:${S.getState().mode}`, id)
  const seen = new Set<Coll>()
  offTrip = repo!.watchTrip(id, (coll, recs, p, ok) => {
    seen.add(coll)
    S.setState((s) => ({ data: { ...s.data, [coll]: recs as never }, pending: { ...s.pending, [coll]: p }, dataReady: seen.size === COLLECTIONS.length, ...(coll === 'itineraryActivities' ? { planConfirmed: ok } : {}) }))
  })
}

export async function startDemo() {
  localStorage.setItem('via-mode', 'demo')
  await attach(await LocalRepo.open('via-demo-v1', demoSeed), 'demo')
  S.setState({ user: { uid: 'demo', name: 'Linh', email: 'demo', photo: null } })
}
export async function resetDemo() { await idbSet('via-demo-v1', undefined); location.reload() }

let watching = false
export async function boot() {
  const asked = new URLSearchParams(location.search).has('demo')
  if (asked || localStorage.getItem('via-mode') === 'demo') return startDemo()
  if (!liveConfigured) return S.setState({ booting: false })
  if (watching) return
  watching = true
  const fb = await import('./firebase')
  fb.watchUser(async (u) => {
    if (!u) { if (S.getState().mode === 'live') detach(); return S.setState({ user: null, mode: null, booting: false }) }
    S.setState({ user: { uid: u.uid, name: u.displayName ?? '', email: u.email ?? '', photo: u.photoURL } })
    const r = new fb.FirestoreRepo(u.uid, fail)
    await attach(r, 'live')
    r.saveProfile(u).catch(() => {})
  })
}
export async function signInLive() {
  localStorage.removeItem('via-mode')
  const fb = await import('./firebase')
  if (!S.getState().user) await boot()
  await fb.signIn()
}
export async function leave() {
  const { mode } = S.getState()
  localStorage.removeItem('via-mode')
  if (mode === 'live') await (await import('./firebase')).logOut()
  location.href = '/'
}

/* ---- writes ---- */
const owner = () => S.getState().user?.uid ?? 'demo'
const clean = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
export const currentTrip = () => S.getState().trips.find((t) => t.id === S.getState().tripId) ?? null

export function newRecord<K extends Coll>(coll: K, fields: Partial<Collections[K]>, trip = currentTrip()!): Collections[K] {
  const now = realNow()
  return clean({ ...complete(coll, fields, trip), id: fields.id ?? uid(), ownerId: owner(), tripId: trip.id, createdAt: now, updatedAt: now }) as unknown as Collections[K]
}
export const opSet = <K extends Coll>(coll: K, rec: Collections[K]): Op => ({ kind: 'set', coll, tripId: rec.tripId, id: rec.id, data: rec as unknown as Record<string, unknown> })
export const opPatch = <K extends Coll>(coll: K, id: string, f: Partial<Collections[K]>, tripId = S.getState().tripId!): Op => ({ kind: 'patch', coll, tripId, id, data: clean({ ...f, updatedAt: realNow() }) })
export const opDel = (coll: Coll, id: string, tripId = S.getState().tripId!): Op => ({ kind: 'del', coll, tripId, id })
export const commit = (ops: Op[]) => (ops.length ? repo!.commit(ops).catch((e) => { fail(e); throw e }) : Promise.resolve())

export function add<K extends Coll>(coll: K, fields: Partial<Collections[K]>) { const r = newRecord(coll, fields); void commit([opSet(coll, r)]); return r }
export function patch<K extends Coll>(coll: K, id: string, f: Partial<Collections[K]>) { return commit([opPatch(coll, id, f)]) }
/** Deletes with an undo that restores the exact record and any document links that pointed at it. */
export function remove(coll: Coll, id: string, text: string) {
  const d = S.getState().data, rec = (d[coll] as Base[]).find((r) => r.id === id)
  if (!rec) return
  const links = d.documentLinks.filter((l) => (coll === 'documents' ? l.documentId === id : l.targetId === id))
  void commit([opDel(coll, id), ...links.map((l) => opDel('documentLinks', l.id))])
  toast(text, { undo: () => void commit([opSet(coll, rec as never), ...links.map((l) => opSet('documentLinks', l))]) })
}
export function saveTrip(t: Partial<Trip>, id?: string) {
  const now = realNow(), tid = id ?? uid()
  const op: Op = id ? { kind: 'patch', coll: 'trips', tripId: tid, id: tid, data: clean({ ...t, updatedAt: now }) } : { kind: 'set', coll: 'trips', tripId: tid, id: tid, data: clean({ ...t, id: tid, tripId: tid, ownerId: owner(), createdAt: now, updatedAt: now }) }
  return { id: tid, done: commit([op]) }
}
export const saveSettings = (s: Partial<Settings>) => { S.setState((st) => ({ settings: { ...st.settings, ...s } })); return repo!.saveSettings(s).catch(fail) }

/* ---- reads ---- */
export const useTrip = () => S((s) => s.trips.find((t) => t.id === s.tripId) ?? null)
export const useColl = <K extends Coll>(c: K) => S((s) => s.data[c]) as Collections[K][]
export const useSettings = () => S((s) => s.settings)
/** The instant the interface should treat as "now", including demo clock and manual phase preview. */
export function useNow() {
  const trip = useTrip()
  S((s) => s.tick)
  return trip ? effectiveNow(trip, realNow()) : realNow()
}
export const nowFor = (trip: Trip) => effectiveNow(trip, realNow())
export const usePending = () => S((s) => Object.values(s.pending).some(Boolean))

/** Keeps the readiness shown on My Trips in step, without loading every trip's checklist there. */
S.subscribe((s, p) => {
  if (!s.dataReady || (s.data.preparationTasks === p.data.preparationTasks && s.data.packingItems === p.data.packingItems && p.dataReady)) return
  const t = s.trips.find((x) => x.id === s.tripId), r = readiness(s.data.preparationTasks, s.data.packingItems)
  if (t && (t.readiness ?? 0) !== r && (s.data.preparationTasks.length || s.data.packingItems.length)) void repo?.commit([{ kind: 'patch', coll: 'trips', tripId: t.id, id: t.id, data: { readiness: r } }])
})
