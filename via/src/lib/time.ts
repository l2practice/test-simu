const fmtCache = new Map<string, Intl.DateTimeFormat>()
function dtf(locale: string, o: Intl.DateTimeFormatOptions) {
  const k = locale + JSON.stringify(o)
  let f = fmtCache.get(k)
  if (!f) fmtCache.set(k, (f = new Intl.DateTimeFormat(locale, o)))
  return f
}

/** Wall clock in `tz` at instant `ms`. */
export function zoned(ms: number, tz: string) {
  const p: Record<string, string> = {}
  for (const x of dtf('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms)) p[x.type] = x.value
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

/** The instant at which the clocks in `tz` read `date` `time`. */
export function toInstant(date: string, time: string, tz: string): number {
  const wall = Date.parse(`${date}T${time}:00Z`)
  const offsetAt = (ms: number) => {
    const z = zoned(ms, tz)
    return Date.parse(`${z.date}T${z.time}:00Z`) - Math.floor(ms / 60000) * 60000
  }
  const first = wall - offsetAt(wall)
  return wall - offsetAt(first)
}

export function addDays(date: string, n: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
}
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5)
}
export function dateRange(a: string, b: string) {
  const n = Math.min(daysBetween(a, b), 400)
  return Array.from({ length: Math.max(0, n + 1) }, (_, i) => addDays(a, i))
}
export const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5)
export const hhmm = (m: number) => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
}

const loc = (lang: string) => (lang === 'vi' ? 'vi-VN' : 'en-GB')
export function fmtDate(date: string, lang: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return dtf(loc(lang), { ...o, timeZone: 'UTC' }).format(Date.parse(date + 'T00:00:00Z'))
}
export function fmtRange(a: string, b: string, lang: string, year = true) {
  return dtf(loc(lang), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' })
    .formatRange(Date.parse(a + 'T00:00:00Z'), Date.parse(b + 'T00:00:00Z'))
}
export function fmtStamp(ms: number, lang: string, tz?: string) {
  return dtf(loc(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(tz ? { timeZone: tz } : {}) }).format(ms)
}
export function tzLabel(tz: string, ms: number) {
  const v = dtf('en-GB', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(ms).find((p) => p.type === 'timeZoneName')
  return v?.value.replace('GMT', 'UTC') ?? tz
}
export function fmtDuration(min: number, lang: string) {
  const h = Math.floor(min / 60), m = min % 60
  const [H, M] = lang === 'vi' ? ['giờ', 'phút'] : ['h', 'min']
  return [h ? `${h} ${H}` : '', m || !h ? `${m} ${M}` : ''].filter(Boolean).join(' ')
}
export const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone
export function validTz(tz: string) { try { dtf('en-GB', { timeZone: tz }); return true } catch { return false } }
