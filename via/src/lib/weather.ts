import type { Activity, WeatherData, WeatherDay, WeatherHour } from './types'
import { addDays, mins } from './time'

export type Sky = 'sun' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm'
/** WMO weather codes. */
export const sky = (code: number): Sky =>
  code <= 1 ? 'sun' : code === 2 ? 'partly' : code === 3 ? 'cloud' : code <= 48 ? 'fog' : code <= 57 ? 'drizzle' : code <= 67 || (code >= 80 && code <= 82) ? 'rain' : code <= 77 || code === 85 || code === 86 ? 'snow' : 'storm'

const num = (v: unknown, d = 0) => (typeof v === 'number' ? v : d)

/** Open-Meteo: free, keyless, CORS-enabled. */
export async function openMeteo(place: string, lat: number, lon: number, tz: string): Promise<WeatherData> {
  const q = new URLSearchParams({
    latitude: lat.toFixed(3), longitude: lon.toFixed(3), timezone: tz, forecast_days: '16', wind_speed_unit: 'kmh',
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m',
    hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
  })
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`)
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`)
  const j = await r.json()
  return {
    place, lat, lon, timeZone: tz, fetchedAt: Date.now(), provider: 'Open-Meteo', alerts: [], climate: null,
    current: j.current ? { temp: j.current.temperature_2m, feels: j.current.apparent_temperature, code: j.current.weather_code, wind: j.current.wind_speed_10m } : null,
    hourly: j.hourly.time.map((t: string, i: number): WeatherHour => ({ time: t, temp: num(j.hourly.temperature_2m[i]), rain: num(j.hourly.precipitation_probability?.[i]), code: num(j.hourly.weather_code[i]), wind: num(j.hourly.wind_speed_10m[i]) })),
    daily: j.daily.time.map((t: string, i: number): WeatherDay => ({ date: t, min: num(j.daily.temperature_2m_min[i]), max: num(j.daily.temperature_2m_max[i]), rain: num(j.daily.precipitation_probability_max?.[i]), code: num(j.daily.weather_code[i]), wind: num(j.daily.wind_speed_10m_max[i]) })),
  }
}

/** Measured weather on the same dates a year earlier: a reference for packing, never a forecast. */
export async function lastYear(lat: number, lon: number, tz: string, from: string, to: string): Promise<WeatherData['climate']> {
  const back = (d: string) => `${+d.slice(0, 4) - 1}${d.slice(4) === '-02-29' ? '-02-28' : d.slice(4)}`
  const a = back(from), b = back(to)
  const q = new URLSearchParams({ latitude: lat.toFixed(3), longitude: lon.toFixed(3), timezone: tz, start_date: a, end_date: b, daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum' })
  const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${q}`)
  if (!r.ok) return null
  const d = (await r.json()).daily
  if (!d?.time?.length) return null
  return { from: a, to: b, min: Math.round(Math.min(...d.temperature_2m_min)), max: Math.round(Math.max(...d.temperature_2m_max)), wetDays: d.precipitation_sum.filter((x: number) => x >= 1).length, days: d.time.length }
}

export interface PlaceHit { name: string; country: string; countryName: string; region: string; lat: number; lon: number; timeZone: string }
export async function geocode(name: string, lang = 'en'): Promise<PlaceHit[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name, count: '5', language: lang })}`)
  if (!r.ok) throw new Error(`Geocoding ${r.status}`)
  return ((await r.json()).results ?? [] as Record<string, unknown>[]).map((x: Record<string, unknown>) => ({ name: x.name as string, country: x.country_code as string, countryName: x.country as string, region: (x.admin1 as string) ?? '', lat: x.latitude as number, lon: x.longitude as number, timeZone: x.timezone as string }))
}

export const hoursOf = (w: WeatherData, date: string) => w.hourly.filter((h) => h.time.startsWith(date))
export const dayOf = (w: WeatherData, date: string) => w.daily.find((d) => d.date === date) ?? null
export const isStale = (w: WeatherData, now: number) => now - w.fetchedAt > 3 * 36e5

export interface RainSpell { from: string; to: string; peak: number }
/** First run of hours with at least 50% chance of rain. */
export function rainSpell(w: WeatherData, date: string, after = '00:00'): RainSpell | null {
  const h = hoursOf(w, date).filter((x) => x.time.slice(11, 16) >= after)
  const i = h.findIndex((x) => x.rain >= 50)
  if (i < 0) return null
  let j = i
  while (h[j + 1]?.rain >= 50) j++
  return { from: h[i].time.slice(11, 16), to: `${String(Math.min(23, +h[j].time.slice(11, 13) + 1)).padStart(2, '0')}:00`, peak: Math.max(...h.slice(i, j + 1).map((x) => x.rain)) }
}

export type Advice = { kind: 'umbrella' | 'warm' | 'heat' | 'wind'; spell?: RainSpell; value: number; affects: Activity[] }

/** Practical advice computed only from forecast values. */
export function advise(w: WeatherData, date: string, day: Activity[], after = '00:00'): Advice[] {
  const d = dayOf(w, date)
  if (!d) return []
  const out: Advice[] = []
  const open = day.filter((a) => a.date === date && a.status === 'planned' && a.outdoor)
  const spell = rainSpell(w, date, after)
  if (spell) out.push({ kind: 'umbrella', spell, value: spell.peak, affects: open.filter((a) => a.startTime && mins(a.startTime) < mins(spell.to) && mins(a.startTime) + (a.durationMin ?? 90) > mins(spell.from)) })
  if (d.wind >= 45) out.push({ kind: 'wind', value: Math.round(d.wind), affects: open })
  if (d.min <= 5) out.push({ kind: 'warm', value: Math.round(d.min), affects: [] })
  if (d.max >= 33) out.push({ kind: 'heat', value: Math.round(d.max), affects: open })
  return out
}

export const withinForecast = (w: WeatherData | null, date: string) => !!w && !!dayOf(w, date)
export const forecastOpens = (date: string) => addDays(date, -15)
