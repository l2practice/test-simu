import { get, set } from 'idb-keyval'
export interface Rates { base: string; date: string; rates: Record<string, number>; source: string }
/** ExchangeRate-API open endpoint: daily rates, no key, includes VND (the ECB feed does not). */
export async function getRates(base: string): Promise<Rates | null> {
  const key = `fx:${base}`, old = await get<Rates & { at: number }>(key)
  if (old && Date.now() - old.at < 12 * 36e5) return old
  try {
    const j = await (await fetch(`https://open.er-api.com/v6/latest/${base}`)).json()
    if (j.result !== 'success') throw 0
    const r = { base, date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10), rates: j.rates, source: 'ExchangeRate-API', at: Date.now() }
    await set(key, r)
    return r
  } catch { return old ?? null }
}
const NO_MINOR = new Set(['JPY', 'VND', 'KRW', 'IDR', 'TWD'])
export const money = (n: number, cur: string, lang = 'en') => {
  try { return new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', maximumFractionDigits: NO_MINOR.has(cur) ? 0 : 2, minimumFractionDigits: 0 }).format(n) } catch { return `${n} ${cur}` }
}
