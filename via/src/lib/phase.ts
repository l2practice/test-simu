import type { Activity, PackingItem, Phase, PrepTask, ReturnTask, Trip } from './types'
import { addDays, daysBetween, toInstant, zoned } from './time'

/** Return mode starts `returnLeadDays` before the last day, but never eats more than a third of a short trip. */
export function returnStart(trip: Pick<Trip, 'startDate' | 'endDate' | 'returnLeadDays'>) {
  const nights = daysBetween(trip.startDate, trip.endDate)
  return addDays(trip.endDate, -Math.min(trip.returnLeadDays ?? 2, Math.floor((nights + 1) / 3)))
}

export function scheduledPhase(trip: Trip, now: number): Phase {
  const today = zoned(now, trip.timeZone).date
  // Before departure the traveller is still on home time.
  if (zoned(now, trip.homeTimeZone).date < trip.startDate && today <= trip.startDate) return 'before'
  if (today > trip.endDate) return 'after'
  if (today >= returnStart(trip) && today > trip.startDate) return 'return'
  return 'during'
}

/** The moment the dashboard should behave as if it were, given a manual phase choice. */
export function effectiveNow(trip: Trip, now: number): number {
  const o = trip.phaseOverride
  if (!o || scheduledPhase(trip, now) === o) return now
  const mid = addDays(trip.startDate, Math.floor(daysBetween(trip.startDate, returnStart(trip)) / 2))
  const date = { before: addDays(trip.startDate, -7), during: mid, return: returnStart(trip), after: addDays(trip.endDate, 1) }[o]
  return toInstant(date, '07:42', trip.timeZone)
}

export function readiness(prep: PrepTask[], packing: PackingItem[]) {
  const p = prep.length ? prep.filter((t) => t.done).length / prep.length : null
  const k = packing.length ? packing.filter((i) => i.packed).length / packing.length : null
  if (p === null && k === null) return 0
  // Paperwork weighs more than socks.
  return Math.round(100 * (p === null ? k! : k === null ? p : p * 0.7 + k * 0.3))
}

export const sortActivities = (a: Activity[]) =>
  [...a].sort((x, y) => x.date.localeCompare(y.date) || x.order - y.order || (x.startTime ?? '99').localeCompare(y.startTime ?? '99'))

export const activityTz = (a: Activity, trip: Trip) => a.timeZone || trip.timeZone
export const activityStart = (a: Activity, trip: Trip) => (a.startTime ? toInstant(a.date, a.startTime, activityTz(a, trip)) : null)

export function nextActivity(list: Activity[], trip: Trip, now: number): Activity | null {
  return sortActivities(list).find((a) => {
    if (a.status !== 'planned') return false
    const s = activityStart(a, trip)
    if (s === null) return a.date > zoned(now, trip.timeZone).date
    const end = a.endTime ? toInstant(a.date, a.endTime, activityTz(a, trip)) : s + (a.durationMin ?? 45) * 6e4
    return Math.max(end, s) > now
  }) ?? null
}

/** City for a given day: the day's activities win, then the trip's city ranges, then the first city. */
export function cityOn(trip: Trip, list: Activity[], date: string) {
  const named = sortActivities(list.filter((a) => a.date === date && a.city && !['flight', 'train', 'transfer'].includes(a.type)))[0]?.city
  const byRange = [...trip.cities].reverse().find((c) => c.from && c.from <= date && (!c.to || date <= c.to))
  const name = named ?? byRange?.name
  return trip.cities.find((c) => c.name === name) ?? (name ? { name } : trip.cities[0]) ?? null
}

export const RETURN_DEFAULTS = ['flight', 'checkin', 'checkout', 'transfer', 'passport', 'boarding', 'baggage', 'pack', 'leftbehind', 'payments', 'documents'] as const
export const returnProgress = (t: ReturnTask[]) => [t.filter((x) => x.done).length, t.length] as const
