/** Destination facts. Wikipedia is quoted with its link; Gemini answers are kept only with the sources they came from. */
import type { Destination, Fact } from './types'
import { api } from './gas'
import { useStore } from './store'

interface Wiki { title: string; url: string; extract: string; image: string | null; lat: number | null; lon: number | null }
export async function wikipedia(name: string, lang: 'en' | 'vi'): Promise<Wiki | null> {
  const q = new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: name, gsrlimit: '1', prop: 'extracts|pageimages|info|coordinates', exintro: '1', explaintext: '1', piprop: 'thumbnail', pithumbsize: '1200', inprop: 'url' })
  const j = await (await fetch(`https://${lang}.wikipedia.org/w/api.php?${q}`)).json()
  const p = Object.values(j.query?.pages ?? {})[0] as Record<string, any> | undefined
  return p?.extract ? { title: p.title, url: p.fullurl, extract: p.extract, image: p.thumbnail?.source ?? null, lat: p.coordinates?.[0]?.lat ?? null, lon: p.coordinates?.[0]?.lon ?? null } : null
}
export async function wikiPhotos(title: string, lang: 'en' | 'vi'): Promise<string[]> {
  const j = await (await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title)}`)).json()
  return (j.items ?? []).filter((i: any) => i.type === 'image' && i.srcset?.length && /\.jpe?g$/i.test(i.title)).map((i: any) => { const s = i.srcset.at(-1).src as string; return s.startsWith('//') ? 'https:' + s : s }).slice(0, 5)
}

export async function enrich(d: Destination, lang: 'en' | 'vi', useAi: boolean): Promise<Partial<Destination>> {
  const now = Date.now(), out: Partial<Destination> = {}
  const q = [d.name, d.city].filter(Boolean).join(' ')
  const w = (await wikipedia(q, lang).catch(() => null)) ?? (lang === 'vi' ? await wikipedia(q, 'en').catch(() => null) : null)
  if (w) {
    out.intro = d.intro ?? w.extract.split('\n')[0].slice(0, 700)
    out.history = d.history ?? (w.extract.split('\n').slice(1).join('\n').slice(0, 1200) || null)
    out.lat = d.lat ?? w.lat; out.lon = d.lon ?? w.lon
    out.sources = [...d.sources.filter((s) => s.url !== w.url), { title: `Wikipedia: ${w.title}`, url: w.url }]
    if (!d.photos.length) {
      const wl = new URL(w.url).hostname.split('.')[0] as 'en' | 'vi'
      out.photos = [...new Set([w.image, ...(await wikiPhotos(w.title, wl).catch(() => []))].filter((x): x is string => !!x))]
    }
  }
  if (useAi && useStore.getState().mode === 'live') {
    const g = (await api.guide({ name: d.name, city: d.city, lang })) as any
    const src: { title: string; url: string }[] = g.sources ?? []
    const facts: Fact[] = (g.facts ?? []).filter((f: any) => f.value).map((f: any) => ({ key: f.key, value: f.value, sourceUrl: f.sourceUrl ?? null, sourceTitle: f.sourceTitle ?? null, checkedAt: now }))
    out.facts = [...d.facts.filter((f) => !facts.some((x) => x.key === f.key)), ...facts]
    for (const k of ['tips', 'etiquette', 'avoid', 'special', 'photoSpots'] as const) if (!d[k].length && Array.isArray(g[k])) out[k] = g[k]
    out.transport = d.transport ?? g.transport ?? null
    out.website = d.website ?? g.website ?? null
    out.address = d.address ?? g.address ?? null
    out.kind = d.kind ?? g.kind ?? null
    out.sources = [...(out.sources ?? d.sources), ...src.filter((s) => !(out.sources ?? d.sources).some((o) => o.url === s.url))].slice(0, 10)
    out.aiWritten = true
  }
  if (!w && !out.facts) throw new Error('nothing-found')
  return { ...out, enrichedAt: now }
}
