/**
 * Calendar intelligence: pure functions that turn raw Google Calendar events into travel suggestions.
 *
 * Two rules come from how people really keep calendars:
 *  - a cancelled class stays on the calendar, marked "(OFF)" or as free, so it must not count as a clash;
 *  - "Nghỉ Tết" is an all-day event that means the opposite of busy.
 */
import type { Activity, CalEvent, CalendarPref, CalendarRole, PrepTask, Settings, Trip } from './types'
import { addDays, dateRange, daysBetween, mins, toInstant, zoned } from './time'
import { AIRPORTS, airport, findCountry, type Airport } from './places'

const TRAVEL = /du lịch|chuyến đi|đi chơi|\btravel|\btrip\b|vacation|getaway|\bdu xuân/i
const LEISURE = /nghỉ|holiday|\bleave\b|\btết\b|vacation|day off|\bbreak\b/i
const CANCELLED = /\(off\)|\[off\]|cancell?ed|đã h[uủ][yỷ]|nghỉ dạy|dời lịch/i

export function guessRole(name: string): CalendarRole {
  if (/travel|du lịch|\btrip/i.test(name)) return 'travel'
  if (/holiday|ngày lễ|lịch âm|lunar|birthday|sinh nhật|contacts/i.test(name)) return 'info'
  if (/\bfc\b|league|football|bóng đá|nba|\bf1\b|cup\b/i.test(name)) return 'ignore'
  return 'busy'
}

const roleOf = (prefs: CalendarPref[], id: string): CalendarRole => prefs.find((p) => p.id === id)?.role ?? 'busy'

export interface Flight { event: CalEvent; number: string | null; from: Airport | null; to: Airport | null; fromText: string; toText: string }

function findAirport(text: string): Airport | null {
  const code = text.match(/\b([A-Z]{3})\b/g)?.map(airport).find(Boolean)
  if (code) return code
  const t = text.toLowerCase()
  return AIRPORTS.find((a) => t.includes(a.name.toLowerCase())) ?? AIRPORTS.find((a) => t.includes(a.city.toLowerCase())) ?? null
}

/** Reads Gmail's flight events: title "Flight to Fukuoka (XX 123)", location "Tokyo (Haneda) HND". */
export function parseFlight(e: CalEvent): Flight | null {
  if (e.allDay) return null
  const m = e.title.match(/^(?:flight to|chuyến bay (?:đến|tới|đi))\s+(.+?)(?:\s*\(([A-Z0-9]{2}\s?\d{1,4})\))?\s*$/i)
  if (m) return { event: e, number: m[2]?.replace(/\s/g, '') ?? null, toText: m[1], to: findAirport(m[1]), fromText: e.location ?? '', from: findAirport(e.location ?? '') }
  const r = e.title.match(/\b([A-Z]{3})\s*(?:-|–|→|->|to)\s*([A-Z]{3})\b/)
  const from = airport(r?.[1]), to = airport(r?.[2])
  return from && to ? { event: e, number: e.title.match(/\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{2,4})\b/)?.slice(1).join('') ?? null, fromText: from.city, from, toText: to.city, to } : null
}

const isTripEvent = (e: CalEvent, prefs: CalendarPref[]) =>
  e.allDay && !!e.startDate && !!e.endDate && e.endDate > e.startDate && (TRAVEL.test(e.title) || (roleOf(prefs, e.calendarId) === 'travel' && !LEISURE.test(e.title)))

/** Does this event genuinely occupy the traveller? */
export function isBusy(e: CalEvent, prefs: CalendarPref[]) {
  return roleOf(prefs, e.calendarId) === 'busy' && !e.transparent && !CANCELLED.test(e.title) && !isTripEvent(e, prefs) && !(e.allDay && LEISURE.test(e.title)) && !parseFlight(e)
}

export interface DetectedTrip { event: CalEvent; title: string; startDate: string; endDate: string; timeZone: string | null; currency: string | null; country: string | null; cities: Trip['cities']; flights: Flight[] }

export function detectTrips(events: CalEvent[], prefs: CalendarPref[], trips: Trip[], today: string): DetectedTrip[] {
  const flights = events.map(parseFlight).filter((f): f is Flight => !!f)
  return events
    .filter((e) => isTripEvent(e, prefs) && e.endDate! >= today)
    .filter((e) => !trips.some((t) => t.calendarEventId === e.id || (t.startDate <= e.endDate! && e.startDate! <= t.endDate)))
    .map((e) => {
      const mine = flights.filter((f) => f.event.start >= Date.parse(addDays(e.startDate!, -1)) && f.event.start < Date.parse(addDays(e.endDate!, 2))).sort((a, b) => a.event.start - b.event.start)
      const c = findCountry(`${e.title} ${e.location ?? ''}`)
      const abroad = mine.find((f) => f.to && f.to.country !== 'VN')?.to ?? null
      const tz = c?.tz ?? abroad?.tz ?? null
      const cities: Trip['cities'] = []
      for (const f of mine) for (const a of [f.from, f.to]) {
        if (a && (!c || a.country === c.code) && !cities.some((x) => x.name === a.city)) cities.push({ name: a.city, country: a.country, lat: a.lat, lon: a.lon, from: a === f.to ? zoned(f.event.end, a.tz).date : e.startDate, to: null })
      }
      cities.forEach((x, i) => { x.to = cities[i + 1]?.from ?? e.endDate })
      return { event: e, title: e.title, startDate: e.startDate!, endDate: e.endDate!, timeZone: tz, currency: c?.currency ?? null, country: c?.code ?? abroad?.country ?? null, cities, flights: mine }
    })
}

export function tripConflicts(trip: Pick<Trip, 'startDate' | 'endDate' | 'homeTimeZone'>, events: CalEvent[], prefs: CalendarPref[]) {
  const a = toInstant(trip.startDate, '00:00', trip.homeTimeZone)
  const b = toInstant(addDays(trip.endDate, 1), '00:00', trip.homeTimeZone)
  return events.filter((e) => e.start < b && e.end > a && isBusy(e, prefs)).sort((x, y) => x.start - y.start)
}

/** First commitment on the morning after coming home. */
export function tightReturn(trip: Pick<Trip, 'endDate' | 'homeTimeZone'>, events: CalEvent[], prefs: CalendarPref[]) {
  const a = toInstant(addDays(trip.endDate, 1), '00:00', trip.homeTimeZone)
  return events.filter((e) => !e.allDay && e.start >= a && e.start < a + 12 * 36e5 && isBusy(e, prefs)).sort((x, y) => x.start - y.start)[0] ?? null
}

/** Is there a flight out of, and back to, home? Silent when the trip has no flights and is domestic. */
export function flightGaps(trip: Trip, activities: Activity[], events: CalEvent[], homeAirports: string[]) {
  const legs: { from: Airport | null; to: Airport | null; start: number }[] = []
  const a = toInstant(addDays(trip.startDate, -1), '00:00', trip.homeTimeZone), b = toInstant(addDays(trip.endDate, 2), '00:00', trip.homeTimeZone)
  for (const e of events) {
    const f = e.start >= a && e.start < b ? parseFlight(e) : null
    if (f) legs.push({ from: f.from, to: f.to, start: e.start })
  }
  for (const x of activities) {
    if (x.type !== 'flight') continue
    const codes = `${x.title} ${x.place ?? ''} ${x.transport ?? ''} ${x.notes ?? ''}`.match(/\b[A-Z]{3}\b/g)?.map(airport).filter(Boolean) as Airport[] | undefined
    legs.push({ from: codes?.[0] ?? null, to: codes?.[1] ?? null, start: toInstant(x.date, x.startTime ?? '12:00', x.timeZone ?? trip.timeZone) })
  }
  const abroad = trip.timeZone !== trip.homeTimeZone || trip.cities.some((c) => c.country && c.country !== airport(homeAirports[0])?.country)
  if (!abroad && !legs.length) return { outbound: false, inbound: false }
  return {
    outbound: !legs.some((l) => l.from && homeAirports.includes(l.from.code)),
    inbound: !legs.some((l) => l.to && homeAirports.includes(l.to.code)),
  }
}

export function nightsWithoutHotel(trip: Trip, activities: Activity[]) {
  const stays = activities.filter((a) => a.type === 'hotel' && a.endDate && a.status !== 'skipped')
  return dateRange(trip.startDate, addDays(trip.endDate, -1)).filter((d) => !stays.some((s) => s.date <= d && d < s.endDate!))
}

export interface CalendarBooking { event: CalEvent; activity: Partial<Activity> & Pick<Activity, 'title' | 'date' | 'type'> }

/** Flights, stays and reservations already on the calendar but not yet in the itinerary. */
export function bookingsToImport(trip: Trip, events: CalEvent[], prefs: CalendarPref[], activities: Activity[]): CalendarBooking[] {
  const a = toInstant(addDays(trip.startDate, -1), '00:00', trip.homeTimeZone), b = toInstant(addDays(trip.endDate, 2), '00:00', trip.homeTimeZone)
  const known = new Set(activities.map((x) => x.calendarEventId).filter(Boolean))
  const out: CalendarBooking[] = []
  for (const e of events) {
    if (e.start < a || e.start >= b || known.has(e.id) || isTripEvent(e, prefs)) continue
    const f = parseFlight(e)
    if (f) {
      const tz = f.from?.tz ?? trip.timeZone, s = zoned(e.start, tz), z = zoned(e.end, f.to?.tz ?? tz)
      if (activities.some((x) => x.type === 'flight' && x.date === s.date && x.startTime === s.time)) continue
      const route = `${f.from?.code ?? f.fromText} → ${f.to?.code ?? f.toText}`
      out.push({ event: e, activity: { title: `${route}${f.number ? ` · ${f.number}` : ''}`, type: 'flight', date: s.date, startTime: s.time, endTime: z.time, timeZone: tz, durationMin: Math.round((e.end - e.start) / 6e4), city: f.from?.city ?? null, place: f.from ? `${f.from.name} Airport (${f.from.code})` : f.fromText || null, transport: f.number, lat: f.from?.lat ?? null, lon: f.from?.lon ?? null } })
      continue
    }
    const stay = e.title.match(/^(?:stay at|lưu trú tại|check.?in:?)\s+(.+)/i)
    const meal = e.title.match(/^(?:reservation at|đặt chỗ tại|dinner at|lunch at)\s+(.+)/i)
    if (!(stay || meal || (roleOf(prefs, e.calendarId) === 'travel' && !e.allDay))) continue
    if (stay && e.startDate) out.push({ event: e, activity: { title: stay[1], place: stay[1], type: 'hotel', date: e.startDate, endDate: addDays(e.endDate!, 1), address: e.location } })
    else {
      const s = zoned(e.start, trip.timeZone), z = zoned(e.end, trip.timeZone)
      out.push({ event: e, activity: { title: meal?.[1] ?? stay?.[1] ?? e.title, place: meal?.[1] ?? e.location, address: e.location, type: meal ? 'food' : stay ? 'hotel' : 'other', date: s.date, startTime: s.time, endTime: z.time } })
    }
  }
  return out
}

export interface PrepSlot { task: PrepTask; start: number; end: number; before: CalEvent | null; after: CalEvent | null; late: boolean }

/** Finds a real opening in the calendar for each open task: before its deadline, inside waking hours, at most two a day. */
export function prepSlots(tasks: PrepTask[], events: CalEvent[], prefs: CalendarPref[], trip: Trip, s: Pick<Settings, 'workStart' | 'workEnd'>, now: number): PrepSlot[] {
  const tz = trip.homeTimeZone
  const today = zoned(now, tz).date
  const lastDay = addDays(trip.startDate, -1)
  const busy = events.filter((e) => isBusy(e, prefs)).sort((a, b) => a.start - b.start)
  const taken: { start: number; end: number }[] = []
  const perDay = new Map<string, number>()
  const weight = { high: 0, normal: 1, low: 2 }
  const open = tasks.filter((t) => !t.done && !t.blockedAt).sort((a, b) => (a.deadline ?? lastDay).localeCompare(b.deadline ?? lastDay) || weight[a.priority] - weight[b.priority])
  const out: PrepSlot[] = []
  for (const task of open) {
    const due = task.deadline && task.deadline < lastDay ? task.deadline : lastDay
    const late = due < today
    const need = (task.estimateMin ?? 45) * 6e4, pad = 15 * 6e4
    search: for (const day of dateRange(today, late ? addDays(today, 7) : due)) {
      if ((perDay.get(day) ?? 0) >= 2) continue
      const close = toInstant(day, s.workEnd, tz)
      let t = Math.max(toInstant(day, s.workStart, tz), Math.ceil((now + 30 * 6e4) / 9e5) * 9e5)
      while (t + need <= close) {
        const hit = [...busy, ...taken].find((e) => e.start < t + need + pad && e.end > t - pad)
        if (!hit) {
          const before = busy.filter((e) => e.end <= t && zoned(e.end, tz).date === day).pop() ?? null
          const after = busy.find((e) => e.start >= t + need && zoned(e.start, tz).date === day) ?? null
          out.push({ task, start: t, end: t + need, before, after, late })
          taken.push({ start: t, end: t + need })
          perDay.set(day, (perDay.get(day) ?? 0) + 1)
          break search
        }
        t = Math.ceil((hit.end + pad) / 9e5) * 9e5
      }
    }
  }
  return out
}

export interface TravelWindow { startDate: string; endDate: string; clashes: CalEvent[]; holidays: string[] }

/** The best openings for a trip of `length` days: fewest clashes first, then most public holidays, then soonest. */
export function travelWindows(events: CalEvent[], prefs: CalendarPref[], homeTz: string, from: string, horizon: number, length: number, take = 3): TravelWindow[] {
  const busy = events.filter((e) => isBusy(e, prefs))
  const free = events.filter((e) => e.allDay && LEISURE.test(e.title) && roleOf(prefs, e.calendarId) !== 'ignore')
  const trips = events.filter((e) => isTripEvent(e, prefs))
  const all: TravelWindow[] = []
  for (let i = 0; i + length <= horizon; i++) {
    const startDate = addDays(from, i), endDate = addDays(startDate, length - 1)
    if (trips.some((t) => t.startDate! <= endDate && startDate <= t.endDate!)) continue
    const a = toInstant(startDate, '00:00', homeTz), b = toInstant(addDays(endDate, 1), '00:00', homeTz)
    all.push({ startDate, endDate, clashes: busy.filter((e) => e.start < b && e.end > a), holidays: [...new Set(free.filter((e) => e.startDate! <= endDate && startDate <= e.endDate!).map((e) => e.title))] })
  }
  const weekend = (w: TravelWindow) => dateRange(w.startDate, w.endDate).filter((d) => [0, 6].includes(new Date(d).getUTCDay())).length
  all.sort((x, y) => x.clashes.length - y.clashes.length || y.holidays.length - x.holidays.length || weekend(y) - weekend(x) || x.startDate.localeCompare(y.startDate))
  const out: TravelWindow[] = []
  for (const w of all) {
    if (out.length === take) break
    if (!out.some((o) => o.startDate <= w.endDate && w.startDate <= o.endDate)) out.push(w)
  }
  return out
}

/** What an activity looks like as a calendar event. The hash lets sync skip unchanged ones. */
export function toCalendarEvent(a: Activity, trip: Trip) {
  const tz = a.timeZone || trip.timeZone
  const base = { viaId: a.id, viaTrip: trip.id, title: a.title, location: [a.place, a.address].filter(Boolean).join(', ') || null, description: [a.bookingRef && `Booking: ${a.bookingRef}`, a.notes, `VIA · ${trip.title}`].filter(Boolean).join('\n'), reminderMin: a.reminderMin }
  const ev = a.startTime
    ? (() => {
        const start = toInstant(a.date, a.startTime, tz)
        let end = a.endTime ? toInstant(a.date, a.endTime, tz) : start + (a.durationMin ?? 60) * 6e4
        if (end <= start) end = a.durationMin ? start + a.durationMin * 6e4 : end + 864e5
        return { ...base, allDay: false, start: new Date(start).toISOString(), end: new Date(end).toISOString(), timeZone: tz }
      })()
    : { ...base, allDay: true, start: a.date, end: a.endDate && a.endDate > a.date ? a.endDate : addDays(a.date, 1), timeZone: tz }
  return { ...ev, hash: hash(JSON.stringify(ev)) }
}

/** VIA's own copies must never come back as clashes or as new bookings. */
export const splitOwn = (events: CalEvent[]) => ({ events: events.filter((e) => !e.viaTrip), mine: events.filter((e) => e.viaTrip) })

export function hash(s: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** Short, private-safe digest for the AI prompt: when the traveller is busy, not what they are doing. */
export const busyDigest = (events: CalEvent[], prefs: CalendarPref[], tz: string, from: string, days: number) =>
  events.filter((e) => isBusy(e, prefs)).map((e) => ({ s: zoned(e.start, tz), e: zoned(e.end, tz) }))
    .filter((x) => { const d = daysBetween(from, x.s.date); return d >= 0 && d < days })
    .map((x) => `${x.s.date} ${x.s.time}-${x.e.time}`).slice(0, 80)

export const overlapsDay = (e: CalEvent, date: string, tz: string) => (e.allDay ? e.startDate! <= date && date <= e.endDate! : zoned(e.start, tz).date === date)
export const slotMinutes = (a: string, b: string) => mins(b) - mins(a)
