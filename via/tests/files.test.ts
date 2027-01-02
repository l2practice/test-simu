import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import readXlsx from 'read-excel-file/node'
import { describe, expect, it } from 'vitest'
import { guessMapping, parseSheet, SPECS, specFor } from '../src/lib/importer'
import { STRINGS } from '../src/locales/strings'
import { ACTIVITY_TYPES, BAGS, DOC_CATEGORIES, EXPENSE_CATEGORIES, PACK_CATEGORIES, PREP_CATEGORIES } from '../src/lib/types'
import { RETURN_DEFAULTS } from '../src/lib/phase'
import { SEARCH_TOPICS } from '../src/lib/search'

describe('the downloadable template', async () => {
  const sheets = (await readXlsx(readFileSync(resolve('public/templates/via-trip-template.xlsx')))) as unknown as { sheet: string; data: unknown[][] }[]
  it('has all eight sheets', () => expect(SPECS.map((s) => s.sheet).filter((n) => !sheets.some((x) => x.sheet === n))).toEqual([]))
  for (const s of sheets.filter((x) => x.sheet !== 'Read me')) it(`${s.sheet} maps every column and has no issues`, () => {
    const spec = specFor(s.sheet)!, map = guessMapping(spec, s.data[0].map(String))
    expect(Object.entries(map).filter(([, i]) => i < 0).map(([f]) => f)).toEqual([])
    const p = parseSheet(spec, { name: s.sheet, headers: s.data[0].map(String), rows: s.data.slice(1) }, map, { startDate: '2027-03-27', endDate: '2027-03-30' })
    expect(p.issues).toEqual([])
    expect(p.rows.length).toBe(s.data.length - 1)
  })
})

describe('translations', () => {
  const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort().join()
  it('use only the placeholders the other language has', () => {
    // A bare plural word such as {n|day|days} has no Vietnamese counterpart, because Vietnamese nouns don't inflect.
    expect(Object.entries(STRINGS).filter(([, [en, vi]]) => vars(vi).split(',').some((v) => v && !vars(en).includes(v)) || [...en.matchAll(/\{(\w+)\}/g)].some((m) => !vi.includes(`{${m[1]}}`))).map(([k]) => k)).toEqual([])
  })
  it('cover every data-driven name', () => {
    const need: Record<string, readonly string[]> = { act: ACTIVITY_TYPES, prep: PREP_CATEGORIES, pack: PACK_CATEGORIES, bag: BAGS, doc: DOC_CATEGORIES, docOne: DOC_CATEGORIES, exp: EXPENSE_CATEGORIES, retseed: RETURN_DEFAULTS, topic: SEARCH_TOPICS, status: ['planned', 'done', 'skipped'], statusToast: ['planned', 'done', 'skipped'], phase: ['before', 'during', 'return', 'after'], sky: ['sun', 'partly', 'cloud', 'fog', 'drizzle', 'rain', 'snow', 'storm'], why: ['ref', 'date', 'time', 'venue', 'type', 'number'], vaultErr: ['type', 'size', 'empty'], issue: ['required', 'date', 'time', 'number', 'choice', 'order', 'duplicate', 'range'] }
    expect(Object.entries(need).flatMap(([p, l]) => l.map((x) => `${p}.${x}`)).filter((k) => !(k in STRINGS))).toEqual([])
  })
})
