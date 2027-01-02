import { STRINGS, type Key } from '../locales/strings'
import { useStore } from './store'

export type Lang = 'en' | 'vi'
export type TFn = (key: Key, vars?: Record<string, string | number>) => string
const INDEX: Record<Lang, number> = { en: 0, vi: 1 }

/** `{n}` inserts a value; `{n|item|items}` picks singular or plural by that value. */
export const tFor = (lang: Lang): TFn => (key, vars = {}) => {
  const s = STRINGS[key]?.[INDEX[lang]] ?? key
  return s.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, v, one, many) => (one !== undefined ? (Number(vars[v]) === 1 ? one : many) : String(vars[v] ?? '')))
}
const en = tFor('en'), vi = tFor('vi')
export const useT = () => { const lang = useStore((s) => s.settings.lang); return { t: lang === 'vi' ? vi : en, lang } }
/** For keys built from data, e.g. category names. */
export const dyn = (t: TFn, prefix: string, v: string) => t(`${prefix}.${v}` as Key)
export const has = (k: string) => k in STRINGS
