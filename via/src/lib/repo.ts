import { get, set } from 'idb-keyval'
import { COLLECTIONS, type Base, type Coll, type Settings, type Trip } from './types'

export type Op =
  | { kind: 'set'; coll: Coll | 'trips'; tripId: string; id: string; data: Record<string, unknown> }
  | { kind: 'patch'; coll: Coll | 'trips'; tripId: string; id: string; data: Record<string, unknown> }
  | { kind: 'del'; coll: Coll | 'trips'; tripId: string; id: string }

/** One contract, two stores: Firestore when signed in, this device's IndexedDB in demo mode. */
export interface Repo {
  watchTrips(cb: (trips: Trip[], pending: boolean) => void): () => void
  /** `confirmed` is false while the records come only from this device's cache and may be out of date. */
  watchTrip(tripId: string, cb: (coll: Coll, recs: Base[], pending: boolean, confirmed: boolean) => void): () => void
  watchSettings(cb: (s: Partial<Settings> | null) => void): () => void
  saveSettings(s: Partial<Settings>): Promise<void>
  commit(ops: Op[]): Promise<void>
  /** Reads a whole trip once, for duplication and deletion. */
  readTrip(tripId: string): Promise<Record<Coll, Base[]>>
}

type Rec = Record<string, unknown>
interface Db { trips: Record<string, Rec>; recs: Record<string, Record<string, Record<string, Rec>>>; settings: Partial<Settings> }

export class LocalRepo implements Repo {
  private db: Db = { trips: {}, recs: {}, settings: {} }
  private subs = new Set<() => void>()
  private saving = false
  private constructor(private key: string) {}

  static async open(key: string, seed: () => Op[]) {
    const r = new LocalRepo(key)
    const saved = await get<Db>(key).catch(() => undefined)
    if (saved) r.db = saved
    else await r.commit(seed())
    return r
  }
  private emit() {
    this.subs.forEach((f) => f())
    // One write per tick, never later: a reload right after a tap must not lose it.
    if (this.saving) return
    this.saving = true
    queueMicrotask(() => { this.saving = false; void set(this.key, this.db).catch(() => {}) })
  }
  watchTrips(cb: (t: Trip[], p: boolean) => void) {
    const f = () => cb(Object.values(this.db.trips) as unknown as Trip[], false)
    this.subs.add(f); f()
    return () => void this.subs.delete(f)
  }
  watchTrip(tripId: string, cb: (c: Coll, r: Base[], p: boolean, ok: boolean) => void) {
    const last = new Map<Coll, unknown>()
    const f = () => {
      for (const c of COLLECTIONS) {
        const t = this.db.recs[tripId]?.[c]
        if (last.has(c) && last.get(c) === t) continue
        last.set(c, t)
        cb(c, Object.values(t ?? {}) as unknown as Base[], false, true)
      }
    }
    this.subs.add(f); f()
    return () => void this.subs.delete(f)
  }
  watchSettings(cb: (s: Partial<Settings> | null) => void) { cb(this.db.settings); return () => {} }
  async saveSettings(s: Partial<Settings>) { this.db.settings = { ...this.db.settings, ...s }; this.emit() }
  async commit(ops: Op[]) {
    for (const o of ops) {
      if (o.coll === 'trips') {
        if (o.kind === 'del') { delete this.db.trips[o.id]; delete this.db.recs[o.id] }
        else this.db.trips = { ...this.db.trips, [o.id]: { ...(o.kind === 'patch' ? this.db.trips[o.id] : {}), ...o.data } }
        continue
      }
      const trip = (this.db.recs[o.tripId] ??= {})
      const t = { ...(trip[o.coll] ?? {}) }
      if (o.kind === 'del') delete t[o.id]
      else if (o.kind === 'set' || t[o.id]) t[o.id] = { ...(o.kind === 'patch' ? t[o.id] : {}), ...o.data }
      trip[o.coll] = t
    }
    this.emit()
  }
  async readTrip(tripId: string) {
    return Object.fromEntries(COLLECTIONS.map((c) => [c, Object.values(this.db.recs[tripId]?.[c] ?? {})])) as unknown as Record<Coll, Base[]>
  }
}
