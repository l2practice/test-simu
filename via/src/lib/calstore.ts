import { create } from 'zustand'
import { get, set } from 'idb-keyval'
import type { Activity, CalEvent, CalendarPref, Trip } from './types'
import { api, GasError, gasUrl } from './gas'
import { guessRole, splitOwn, toCalendarEvent } from './calendar'
import { DEMO_CALENDARS, demoEvents } from './demo'
import { commit, opPatch, realNow, saveSettings, useStore } from './store'
import { addDays, zoned } from './time'

interface Cal { status: 'idle' | 'loading' | 'ready' | 'error' | 'unconfigured'; events: CalEvent[]; /** Copies of activities that VIA put there. */ mine: CalEvent[]; fetchedAt: number | null; error: string | null }
/** Calendar events stay on this device. They are never copied into Firestore. */
export const useCal = create<Cal>(() => ({ status: 'idle', events: [], mine: [], fetchedAt: null, error: null }))

export const calendarPrefs = () => (useStore.getState().mode === 'demo' ? (useStore.getState().settings.calendars.length ? useStore.getState().settings.calendars : DEMO_CALENDARS) : useStore.getState().settings.calendars)

let running: Promise<void> | null = null
export function refreshCalendar(force = false): Promise<void> {
  const st = useStore.getState()
  if (st.mode === 'demo') { useCal.setState({ status: 'ready', events: demoEvents(), fetchedAt: realNow(), error: null }); return Promise.resolve() }
  if (!gasUrl) { useCal.setState({ status: 'unconfigured' }); return Promise.resolve() }
  const c = useCal.getState()
  if (!force && c.fetchedAt && Date.now() - c.fetchedAt < 10 * 6e4) return Promise.resolve()
  return (running ??= (async () => {
    useCal.setState({ status: 'loading', error: null })
    const key = `cal:${st.user?.uid}`
    if (!c.events.length) { const old = await get<Cal>(key); if (old) useCal.setState({ events: old.events, mine: old.mine ?? [], fetchedAt: old.fetchedAt }) }
    try {
      const list = await api.calendars(), known = useStore.getState().settings.calendars
      const prefs: CalendarPref[] = list.map((x) => known.find((k) => k.id === x.id) ?? { id: x.id, name: x.name, role: guessRole(x.name) })
      if (JSON.stringify(prefs) !== JSON.stringify(known)) await saveSettings({ calendars: prefs, syncCalendarId: useStore.getState().settings.syncCalendarId ?? list.find((x) => x.writable && guessRole(x.name) === 'travel')?.id ?? null })
      const today = zoned(Date.now(), st.settings.homeTimeZone).date
      const all = await api.events(prefs.filter((p) => p.role !== 'ignore').map((p) => p.id), addDays(today, -7), addDays(today, 200))
      const next = { status: 'ready' as const, ...splitOwn(all), fetchedAt: Date.now(), error: null }
      useCal.setState(next)
      await set(key, next)
    } catch (e) {
      const err = e as GasError
      useCal.setState({ status: useCal.getState().events.length ? 'ready' : 'error', error: err.code === 'offline' ? 'offline' : err.message })
    }
  })().finally(() => { running = null }))
}

/** Copies taken off the calendar in this session. Undoing a delete brings the activity back, and it must be sent again. */
const removed = new Set<string>()

/** Activities whose calendar copy is missing or out of date, and copies whose activity was skipped or deleted. */
export function pendingPush(trip: Trip, acts: Activity[], mine: CalEvent[] = useCal.getState().mine, confirmed = useStore.getState().planConfirmed) {
  // An activity that came from the calendar has an event id but no hash. That event belongs to the traveller, so leave it alone.
  const live = acts.filter((a) => a.status !== 'skipped' && !(a.calendarEventId && !a.calendarHash))
  return {
    upsert: live.map((a) => ({ a, ev: toCalendarEvent(a, trip) })).filter(({ a, ev }) => a.calendarHash !== ev.hash || removed.has(a.calendarEventId!)),
    remove: [
      ...acts.filter((a) => a.status === 'skipped' && a.calendarHash && a.calendarEventId).map((a) => ({ id: a.id as string | null, eventId: a.calendarEventId!, calendarId: a.calendarId! })),
      // Never on cached data alone: an activity added on another device would look deleted here.
      ...mine.filter((e) => confirmed && e.viaTrip === trip.id && !acts.some((a) => a.id === e.viaId)).map((e) => ({ id: null, eventId: e.id, calendarId: e.calendarId })),
    ],
  }
}

export async function pushToCalendar(trip: Trip, acts: Activity[], target: string) {
  const { upsert, remove } = pendingPush(trip, acts), gone = new Set(remove.map((r) => r.eventId)), cleared = remove.filter((r) => r.id).map((r) => opPatch('itineraryActivities', r.id!, { calendarEventId: null, calendarHash: null }, trip.id))
  if (!upsert.length && !remove.length) return 0
  if (useStore.getState().mode === 'demo') {
    await commit([...upsert.map(({ a, ev }) => opPatch('itineraryActivities', a.id, { calendarEventId: `demo_${a.id}`, calendarId: target, calendarHash: ev.hash }, trip.id)), ...cleared])
  } else {
    // An activity stays in the calendar it was first sent to, so changing the target never leaves a second copy behind.
    for (const cal of new Set([...upsert.map(({ a }) => a.calendarId ?? target), ...remove.map((r) => r.calendarId)])) {
      const done = await api.pushEvents(cal, upsert.filter(({ a }) => (a.calendarId ?? target) === cal).map(({ a, ev }) => ({ ...ev, eventId: a.calendarEventId ?? null })), remove.filter((r) => r.calendarId === cal).map((r) => r.eventId))
      await commit(done.map((d) => opPatch('itineraryActivities', d.viaId, { calendarEventId: d.eventId, calendarId: cal, calendarHash: d.hash }, trip.id)))
    }
    await commit(cleared)
  }
  upsert.forEach(({ a }) => removed.delete(a.calendarEventId!))
  gone.forEach((id) => removed.add(id))
  useCal.setState((s) => ({ mine: s.mine.filter((e) => !gone.has(e.id)) }))
  return upsert.length + remove.length
}

/** Takes every copy of a deleted trip off the calendar. */
export async function clearTripCopies(tripId: string) {
  const mine = useCal.getState().mine.filter((e) => e.viaTrip === tripId)
  for (const cal of new Set(mine.map((e) => e.calendarId))) await api.pushEvents(cal, [], mine.filter((e) => e.calendarId === cal).map((e) => e.id))
  useCal.setState((s) => ({ mine: s.mine.filter((e) => e.viaTrip !== tripId) }))
}

/** Puts one accepted preparation block on the calendar. */
export async function blockTime(calendarId: string, title: string, start: number, end: number, tz: string, id: string) {
  if (useStore.getState().mode === 'demo') {
    useCal.setState((s) => ({ events: [...s.events, { id: `blk_${id}`, calendarId, title, start, end, allDay: false, startDate: null, endDate: null, location: null, description: null, transparent: false, fromGmail: false }].sort((a, b) => a.start - b.start) }))
    return
  }
  const ev = { viaId: `block_${id}`, title, location: null, description: 'VIA', reminderMin: 15, allDay: false, start: new Date(start).toISOString(), end: new Date(end).toISOString(), timeZone: tz, hash: '', eventId: null }
  await api.pushEvents(calendarId, [ev], [])
  void refreshCalendar(true)
}
