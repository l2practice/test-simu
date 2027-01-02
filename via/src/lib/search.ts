export const googleSearch = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`
export const googleImages = (q: string) => `https://www.google.com/search?udm=2&q=${encodeURIComponent(q)}`
export const mapsSearch = (q: string, lat?: number | null, lon?: number | null) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || `${lat},${lon}`)}`
export function mapsDirections(to: string, from?: string | null, mode?: 'transit' | 'walking' | 'driving') {
  const p = new URLSearchParams({ api: '1', destination: to })
  if (from) p.set('origin', from)
  if (mode) p.set('travelmode', mode)
  return `https://www.google.com/maps/dir/?${p}`
}
/** A whole day as one route. Google accepts up to nine waypoints. */
export function mapsDay(stops: string[]) {
  if (stops.length < 2) return mapsSearch(stops[0] ?? '')
  const p = new URLSearchParams({ api: '1', origin: stops[0], destination: stops[stops.length - 1] })
  if (stops.length > 2) p.set('waypoints', stops.slice(1, -1).slice(0, 9).join('|'))
  return `https://www.google.com/maps/dir/?${p}`
}
export const SEARCH_TOPICS = ['hours', 'prices', 'restaurants', 'transit', 'tips', 'official', 'photos'] as const
export type Topic = (typeof SEARCH_TOPICS)[number]
const SUFFIX: Record<Topic, [string, string]> = {
  hours: ['opening hours', 'giờ mở cửa'], prices: ['admission price', 'giá vé'], restaurants: ['restaurants nearby', 'nhà hàng gần đây'], transit: ['how to get there by public transport', 'cách đi phương tiện công cộng'],
  tips: ['visitor tips', 'kinh nghiệm tham quan'], official: ['official website', 'trang web chính thức'], photos: ['', ''],
}
export function topicUrl(topic: Topic, place: string, city: string | null, lang: 'en' | 'vi') {
  const name = [place, city && !place.toLowerCase().includes(city.toLowerCase()) ? city : ''].filter(Boolean).join(' ')
  if (topic === 'photos') return googleImages(name)
  if (topic === 'restaurants') return mapsSearch(`${SUFFIX.restaurants[0]} ${name}`)
  return googleSearch(`${name} ${SUFFIX[topic][lang === 'vi' ? 1 : 0]}`)
}
