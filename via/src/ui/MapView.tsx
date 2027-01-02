import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Link } from 'react-router'
import type { Activity, City, Trip } from '../lib/types'
import { useT } from '../lib/i18n'
import { mapsSearch } from '../lib/search'
import { Ext, Out } from './kit'

export default function MapView({ day, trip, city }: { day: Activity[]; trip: Trip; city: City | null }) {
  const el = useRef<HTMLDivElement>(null), { t } = useT()
  const pts = day.filter((a) => a.lat !== null && a.lon !== null && a.status !== 'skipped')
  const rest = day.filter((a) => a.lat === null || a.lon === null)
  const key = pts.map((p) => `${p.id}${p.lat}${p.lon}`).join()
  useEffect(() => {
    if (!el.current) return
    const map = L.map(el.current, { scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map)
    const ll = pts.map((p) => [p.lat!, p.lon!] as [number, number])
    pts.forEach((p, i) => {
      const box = document.createElement('div')
      const b = document.createElement('b'); b.textContent = p.title
      box.append(b, document.createElement('br'), `${p.startTime ?? ''} `)
      const a = document.createElement('a'); a.href = `/activity/${p.id}`; a.textContent = t('ui.open'); box.append(a)
      L.marker(ll[i], { title: p.title, icon: L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: `<span style="display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#762c3e;color:#f6f1e8;border:2px solid #f6f1e8;font-weight:700;box-shadow:0 2px 6px #0005">${i + 1}</span>` }) }).bindPopup(box).addTo(map)
    })
    if (ll.length > 1) { L.polyline(ll, { color: '#762c3e', weight: 2, dashArray: '4 6' }).addTo(map); map.fitBounds(ll, { padding: [36, 36] }) }
    else map.setView(ll[0] ?? [city?.lat ?? trip.cities[0]?.lat ?? 21, city?.lon ?? trip.cities[0]?.lon ?? 105], ll.length || city?.lat ? 13 : 4)
    return () => void map.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <div ref={el} className="isolate h-[52dvh] min-h-[300px] overflow-hidden rounded-[10px] border rule" role="region" aria-label={t('plan.map')} />
      <div><ol className="divide-y divide-line">{pts.map((p, i) => <li key={p.id} className="flex items-center gap-3 py-2"><span className="grid size-7 flex-none place-items-center rounded-full bg-burgundy text-[0.9rem] font-bold text-ivory">{i + 1}</span><Link to={`/activity/${p.id}`} className="min-w-0 flex-1 leading-snug"><b className="text-slate">{p.title}</b><span className="block text-mute">{p.startTime}</span></Link><Out href={mapsSearch([p.place ?? p.title, p.city].filter(Boolean).join(', '), p.lat, p.lon)} className="p-2 text-burgundy">Maps <Ext /></Out></li>)}</ol>
        {rest.length > 0 && <p className="mt-3 text-mute">{t('plan.noPin', { n: rest.length })} {rest.map((a) => a.title).join(', ')}</p>}</div>
    </div>
  )
}
