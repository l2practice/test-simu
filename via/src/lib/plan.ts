import type { Activity } from './types'
import { mins } from './time'

export const orderFor = (startTime: string | null, fallback = 1440) => (startTime ? mins(startTime) : fallback)
/** Booked or ticketed things keep their time; everything else can slide. */
export const isFixed = (a: Activity) => !!a.startTime && (!!a.bookingRef || a.type === 'flight' || a.type === 'train')

/**
 * Drag to reorder: movable activities take over each other's time slots in the new sequence,
 * fixed ones stay put. Returns only the patches needed.
 */
export function reslot(day: Activity[], ids: string[]): { id: string; fields: Partial<Activity> }[] {
  const by = new Map(day.map((a) => [a.id, a]))
  const seq = ids.map((id) => by.get(id)!).filter(Boolean)
  const slots = day.filter((a) => a.startTime && !isFixed(a)).map((a) => a.startTime!).sort()
  const out: { id: string; fields: Partial<Activity> }[] = []
  let prev = -1
  for (const a of seq) {
    let order = a.order, startTime = a.startTime, endTime = a.endTime
    if (isFixed(a)) order = mins(a.startTime!)
    else if (a.startTime) {
      startTime = slots.shift()!
      order = mins(startTime)
      if (a.endTime) { const m = mins(startTime) + mins(a.endTime) - mins(a.startTime); endTime = m < 1440 ? `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` : '23:59' }
    } else order = prev + 0.01
    prev = order
    if (order !== a.order || startTime !== a.startTime || endTime !== a.endTime) out.push({ id: a.id, fields: { order, startTime, endTime } })
  }
  return out
}

/** Straight-line distance, with a rough door-to-door guess. Shown with ≈ and only when no travel time was entered. */
export function estimateTravel(a: Activity, b: Activity) {
  if (a.lat === null || a.lon === null || b.lat === null || b.lon === null) return null
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2
  const km = 12742 * Math.asin(Math.sqrt(x))
  if (km > 300) return null
  const walk = km < 1.5
  return { km, min: Math.max(3, Math.round(walk ? (km * 1.3) / 4.5 * 60 : 8 + (km * 1.3) / 25 * 60)), walk }
}
