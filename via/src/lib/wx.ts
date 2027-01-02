import { useEffect, useState } from 'react'
import type { City, Trip, WeatherData } from './types'
import { api, gasUrl } from './gas'
import { demoWeather } from './demo'
import { commit, newRecord, opSet, saveTrip, useColl, useNow, useStore } from './store'
import { geocode, isStale, lastYear, openMeteo } from './weather'

const key = (c: City) => `wx_${c.lat!.toFixed(2)}_${c.lon!.toFixed(2)}`.replace(/\./g, 'p')
const inflight = new Map<string, Promise<void>>()

async function refresh(c: City, trip: Trip, now: number) {
  let w: WeatherData | null = null
  if (useStore.getState().mode === 'demo') w = demoWeather(c.name, c.lat!, c.lon!, now)
  if (!w) {
    w = await openMeteo(c.name, c.lat!, c.lon!, trip.timeZone)
    if (import.meta.env.VITE_WEATHER_PROVIDER === 'openweather' && gasUrl) {
      // OpenWeather adds official warnings. Its key lives in Apps Script, so the call goes through there.
      const o = (await api.weather(c.lat!, c.lon!).catch(() => null)) as Pick<WeatherData, 'current' | 'alerts'> | null
      if (o) w = { ...w, current: o.current ?? w.current, alerts: o.alerts, provider: 'OpenWeather + Open-Meteo' }
    }
    if (!w.daily.some((d) => d.date >= trip.startDate)) w.climate = await lastYear(c.lat!, c.lon!, trip.timeZone, trip.startDate, trip.endDate).catch(() => null)
  }
  await commit([opSet('weatherCache', newRecord('weatherCache', { id: key(c), data: w }, trip))])
}

/** Weather for a city of this trip: cached copy at once, refreshed in the background when older than 30 minutes. */
export function useWeather(city: City | null, trip: Trip | null) {
  const cache = useColl('weatherCache'), now = useNow(), online = useStore((s) => s.online), ready = useStore((s) => s.dataReady)
  const [error, setError] = useState(false), [nonce, setNonce] = useState(0)
  const ok = !!city && typeof city.lat === 'number' && typeof city.lon === 'number'
  const k = ok ? key(city!) : ''
  const w = cache.find((r) => r.id === k)?.data ?? null
  const old = !w || Math.abs(now - w.fetchedAt) > 30 * 6e4
  useEffect(() => {
    if (!ok || !trip || !ready || (!online && useStore.getState().mode !== 'demo') || (!old && !nonce)) return
    let on = true
    const p = inflight.get(k) ?? refresh(city!, trip, now).finally(() => inflight.delete(k))
    inflight.set(k, p)
    p.then(() => on && setError(false), () => on && setError(true))
    return () => { on = false }
    // `now` ticks; only the cache age and explicit refreshes should trigger a request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, ready, online, old, nonce])
  // A city typed or imported without a position gets one as soon as there is a connection.
  const name = ok ? null : city?.name
  useEffect(() => {
    if (!name || !trip || !online || inflight.has(`geo_${name}`)) return
    inflight.set(`geo_${name}`, geocode(name).then(async ([g]) => { if (g) await saveTrip({ cities: trip.cities.map((c) => (c.name === name ? { ...c, country: c.country ?? g.country, lat: g.lat, lon: g.lon } : c)) }, trip.id).done }, () => { inflight.delete(`geo_${name}`) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, online])
  return { w, error, stale: !!w && isStale(w, now), loading: ok && !w && !error && online, located: ok, retry: () => setNonce((n) => n + 1) }
}
