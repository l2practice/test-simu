import type { Activity, Proposal, Trip } from './types'
import { ACTIVITY_TYPES } from './types'
import { api } from './gas'
import { demoReply } from './demo'
import { useStore } from './store'
import { busyDigest } from './calendar'
import { calendarPrefs, useCal } from './calstore'
import { cityOn, scheduledPhase, sortActivities } from './phase'
import { addDays, zoned } from './time'

/** The least the model needs: no names, no documents, no booking references. */
export function buildContext(trip: Trip, now: number) {
  const { data, settings } = useStore.getState(), today = zoned(now, trip.timeZone)
  const wx = data.weatherCache.map((w) => w.data).flatMap((w) => w.daily.filter((d) => d.date >= trip.startDate && d.date <= trip.endDate).map((d) => ({ city: w.place, date: d.date, min: d.min, max: d.max, rainPct: d.rain })))
  return {
    trip: { title: trip.title, start: trip.startDate, end: trip.endDate, cities: trip.cities.map((c) => c.name), travellers: trip.travellers.length || 1, currency: trip.currency },
    now: { ...today, phase: trip.phaseOverride ?? scheduledPhase(trip, now), city: cityOn(trip, data.itineraryActivities, today.date)?.name ?? null },
    itinerary: sortActivities(data.itineraryActivities).filter((a) => a.status !== 'skipped').map((a) => ({ id: a.id, title: a.title, date: a.date, start: a.startTime, end: a.endTime, type: a.type, city: a.city, place: a.place, outdoor: a.outdoor, booked: !!a.bookingRef, done: a.status === 'done' })),
    openTasks: data.preparationTasks.filter((t) => !t.done).map((t) => ({ title: t.title, deadline: t.deadline })),
    packing: data.packingItems.filter((p) => !p.packed).map((p) => p.name).slice(0, 60),
    forecast: wx.filter((x) => x.date >= addDays(today.date, -1)),
    ...(settings.calendarConsentAi ? { busyAtHome: busyDigest(useCal.getState().events, calendarPrefs(), trip.homeTimeZone, zoned(now, trip.homeTimeZone).date, 60) } : {}),
  }
}

const FIELDS = ['title', 'date', 'startTime', 'endTime', 'type', 'city', 'place', 'outdoor', 'durationMin', 'notes', 'lat', 'lon'] as const
/** Model output is untrusted: keep only known fields, real ids and dates inside the trip. */
export function sanitize(list: unknown, trip: Trip, acts: Activity[]): Proposal[] {
  if (!Array.isArray(list)) return []
  return list.slice(0, 12).flatMap((p): Proposal[] => {
    if (!p || !['add', 'update', 'remove'].includes(p.op)) return []
    if (p.op !== 'add' && !acts.some((a) => a.id === p.activityId)) return []
    const f: Record<string, unknown> = {}
    for (const k of FIELDS) if (p.fields?.[k] !== undefined && p.fields[k] !== '') f[k] = p.fields[k]
    if (f.date && !(typeof f.date === 'string' && f.date >= trip.startDate && f.date <= trip.endDate)) return []
    for (const k of ['startTime', 'endTime']) if (f[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(f[k]))) delete f[k]
    if (f.type && !ACTIVITY_TYPES.includes(f.type as never)) delete f.type
    if (p.op === 'add' && (!f.title || !f.date)) return []
    if (p.op === 'update' && !Object.keys(f).length) return []
    return [{ op: p.op, activityId: p.op === 'add' ? null : p.activityId, fields: f as Partial<Activity>, reason: String(p.reason ?? '').slice(0, 240) }]
  })
}

export async function ask(q: string, trip: Trip, now: number): Promise<{ reply: string; proposals: Proposal[]; demo: boolean }> {
  const { mode, settings, data } = useStore.getState()
  if (mode === 'demo') { await new Promise((r) => setTimeout(r, 700)); return { ...demoReply(q, settings.lang, data.itineraryActivities, zoned(now, trip.timeZone).date), demo: true } }
  const past = [...data.aiConversations].sort((a, b) => a.createdAt - b.createdAt).slice(-10).map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }))
  const r = await api.chat({ messages: [...past.filter((m, i) => !(i === past.length - 1 && m.role === 'user' && m.text === q)), { role: 'user', text: q }], context: buildContext(trip, now), lang: settings.lang })
  return { reply: r.reply, proposals: sanitize(r.proposals, trip, data.itineraryActivities), demo: false }
}
