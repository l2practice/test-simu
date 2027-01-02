/** Google Sheets import: map columns, validate, and merge without ever undoing the traveller's own work. */
import type { Base, Coll } from './types'
import { ACTIVITY_TYPES, BAGS, DOC_CATEGORIES, EXPENSE_CATEGORIES, PACK_CATEGORIES, PREP_CATEGORIES } from './types'
import { fold } from './match'
import { hash } from './calendar'
import { mins } from './time'

export interface SheetData { name: string; headers: string[]; rows: unknown[][] }
export interface Workbook { id: string; title: string; modified: number | null; sheets: SheetData[] }

type Kind = 'text' | 'date' | 'time' | 'number' | 'bool' | { oneOf: readonly string[]; alias?: Record<string, string>; fallback: string }
interface Col { field: string; names: string[]; kind: Kind; required?: boolean }
export interface SheetSpec { sheet: string; names: string[]; coll: Coll | 'trip'; cols: Col[]; key: string[]; /** Never overwritten on re-import. */ own: string[] }

const t = (field: string, names: string, kind: Kind = 'text', required = false): Col => ({ field, names: names.split('|'), kind, required })

export const SPECS: SheetSpec[] = [
  { sheet: 'Trip', names: ['trip', 'chuyen di', 'thong tin'], coll: 'trip', key: [], own: [], cols: [
    t('title', 'title|name|trip|ten', 'text', true), t('startDate', 'start date|departure|from|ngay di', 'date', true), t('endDate', 'end date|return|to|ngay ve', 'date', true),
    t('timeZone', 'time zone|timezone|mui gio'), t('currency', 'currency|tien te'), t('budget', 'budget|ngan sach', 'number'), t('cities', 'cities|destinations|diem den|thanh pho'), t('travellers', 'travellers|travelers|nguoi di'),
  ] },
  { sheet: 'Itinerary', names: ['itinerary', 'lich trinh', 'plan', 'schedule'], coll: 'itineraryActivities', key: ['date', 'title'], own: ['status'], cols: [
    t('sourceId', 'id|ma'), t('date', 'date|ngay', 'date', true), t('startTime', 'start time|start|time|gio|bat dau', 'time'), t('endTime', 'end time|end|ket thuc', 'time'), t('title', 'title|activity|hoat dong', 'text', true),
    t('type', 'type|loai', { oneOf: ACTIVITY_TYPES, alias: { food: 'food', meal: 'food', restaurant: 'food', an: 'food', 'an uong': 'food', bay: 'flight', tau: 'train', bus: 'transfer', taxi: 'transfer', 'khach san': 'hotel', 'tham quan': 'sight', temple: 'sight', shrine: 'sight', attraction: 'sight', 'bao tang': 'museum', 'mua sam': 'shopping', 'di bo': 'walk' }, fallback: 'other' }),
    t('city', 'city|thanh pho'), t('place', 'place|venue|destination|dia diem'), t('address', 'address|dia chi'), t('lat', 'latitude|lat', 'number'), t('lon', 'longitude|lon|lng', 'number'),
    t('durationMin', 'duration (min)|duration|thoi luong', 'number'), t('transport', 'transport|transportation|phuong tien'), t('travelMin', 'travel time (min)|travel time|thoi gian di chuyen', 'number'),
    t('bookingRef', 'booking reference|booking ref|booking|ma dat cho'), t('cost', 'cost|price|chi phi|gia', 'number'), t('currency', 'currency|tien te'), t('notes', 'notes|note|ghi chu'), t('outdoor', 'outdoor|ngoai troi', 'bool'),
  ] },
  { sheet: 'Bookings', names: ['bookings', 'dat cho', 'reservations'], coll: 'bookings', key: ['title', 'date'], own: ['activityId'], cols: [
    t('sourceId', 'id|ma'), t('title', 'title|name|ten', 'text', true), t('type', 'type|loai', { oneOf: DOC_CATEGORIES, alias: { 'khach san': 'hotel', 'may bay': 'flight', tau: 'train', bus: 'train', 'nha hang': 'restaurant', activity: 'attraction', ve: 'attraction' }, fallback: 'other' }),
    t('reference', 'reference|booking reference|ref|ma dat cho'), t('date', 'date|ngay', 'date'), t('time', 'time|gio', 'time'), t('provider', 'provider|nha cung cap'),
    t('status', 'status|trang thai', { oneOf: ['confirmed', 'pending', 'cancelled'], alias: { 'da xac nhan': 'confirmed', cho: 'pending', huy: 'cancelled' }, fallback: 'confirmed' }), t('notes', 'notes|ghi chu'),
  ] },
  { sheet: 'Preparation', names: ['preparation', 'chuan bi', 'tasks', 'to do'], coll: 'preparationTasks', key: ['title'], own: ['done', 'blockedAt'], cols: [
    t('sourceId', 'id|ma'), t('title', 'title|task|viec|cong viec', 'text', true), t('description', 'description|mo ta'), t('category', 'category|nhom|loai', { oneOf: PREP_CATEGORIES, alias: { visa: 'documents', passport: 'documents', 'giay to': 'documents', money: 'finance', 'tien': 'finance', esim: 'internet', hotel: 'accommodation', 'khach san': 'accommodation', 'bao hiem': 'insurance', 'may bay': 'flights' }, fallback: 'personal' }),
    t('deadline', 'deadline|due|han|han chot', 'date'), t('priority', 'priority|uu tien', { oneOf: ['low', 'normal', 'high'], alias: { thap: 'low', vua: 'normal', medium: 'normal', cao: 'high' }, fallback: 'normal' }), t('estimateMin', 'minutes needed|estimate|so phut', 'number'), t('done', 'done|completed|xong', 'bool'),
  ] },
  { sheet: 'Packing', names: ['packing', 'hanh ly', 'do dac'], coll: 'packingItems', key: ['name', 'bag'], own: ['packed', 'prepared'], cols: [
    t('sourceId', 'id|ma'), t('name', 'item|name|do vat|ten', 'text', true), t('quantity', 'quantity|qty|so luong', 'number'), t('category', 'category|nhom|loai', { oneOf: PACK_CATEGORIES, alias: { clothing: 'clothes', 'quan ao': 'clothes', 'dien tu': 'electronics', 'giay to': 'documents', thuoc: 'medication', medicine: 'medication', 've sinh': 'toiletries' }, fallback: 'other' }),
    t('bag', 'bag|tui|vali', { oneOf: BAGS, alias: { 'carry on': 'carryon', 'xach tay': 'carryon', 'ky gui': 'checked', 'checked luggage': 'checked', 'ca nhan': 'personal' }, fallback: 'carryon' }), t('traveller', 'traveller|traveler|nguoi'), t('notes', 'notes|ghi chu'), t('packed', 'packed|da xep', 'bool'),
  ] },
  { sheet: 'Documents', names: ['documents', 'tai lieu'], coll: 'documents', key: ['name'], own: ['category', 'driveFileId'], cols: [
    t('sourceId', 'id|ma'), t('name', 'name|title|ten', 'text', true), t('category', 'category|type|loai', { oneOf: DOC_CATEGORIES, alias: { 'ho chieu': 'passport', 'thi thuc': 'visa', 'may bay': 'flight', 'khach san': 'hotel', 'bao hiem': 'insurance' }, fallback: 'other' }), t('link', 'drive link|link|url'), t('expires', 'expires|expiry|het han', 'date'),
  ] },
  { sheet: 'Expenses', names: ['expenses', 'chi phi', 'chi tieu', 'budget'], coll: 'expenses', key: ['date', 'title', 'amount'], own: ['rate', 'rateDate'], cols: [
    t('sourceId', 'id|ma'), t('title', 'title|item|noi dung', 'text', true), t('amount', 'amount|so tien', 'number', true), t('currency', 'currency|tien te'), t('category', 'category|nhom|loai', { oneOf: EXPENSE_CATEGORIES, alias: { flight: 'flights', meal: 'food', 'an uong': 'food', 'di chuyen': 'transport', 'mua sam': 'shopping', 'khach san': 'hotel', 'tham quan': 'attractions' }, fallback: 'misc' }),
    t('date', 'date|ngay', 'date'), t('location', 'location|dia diem'), t('method', 'payment method|method|thanh toan', { oneOf: ['cash', 'card', 'transit', 'other'], alias: { 'tien mat': 'cash', the: 'card', 'ic card': 'transit' }, fallback: 'card' }), t('estimated', 'estimated|du kien', 'bool'),
  ] },
  { sheet: 'Return', names: ['return', 've nha', 'tro ve'], coll: 'returnTasks', key: ['title'], own: ['done'], cols: [
    t('sourceId', 'id|ma'), t('title', 'title|task|viec', 'text', true), t('due', 'due|deadline|han', 'date'), t('notes', 'notes|ghi chu'), t('done', 'done|completed|xong', 'bool'),
  ] },
]

const norm = (s: unknown) => fold(String(s ?? ''))

export const specFor = (sheetName: string) => SPECS.find((s) => s.names.includes(norm(sheetName)) || norm(s.sheet) === norm(sheetName)) ?? SPECS.find((s) => s.names.some((n) => norm(sheetName).includes(n))) ?? null

/** field -> column index, or -1. Exact header matches win over partial ones; each column is used once. */
export function guessMapping(spec: SheetSpec, headers: string[]): Record<string, number> {
  const h = headers.map(norm), used = new Set<number>(), out: Record<string, number> = {}
  for (const c of spec.cols) {
    const i = c.names.map((n) => h.findIndex((x, k) => x === norm(n) && !used.has(k))).find((k) => k >= 0)
    if (i !== undefined) { out[c.field] = i; used.add(i) }
  }
  for (const c of spec.cols) {
    if (out[c.field] !== undefined) continue
    const i = h.findIndex((x, k) => !used.has(k) && x && c.names.some((n) => norm(n).length > 3 && x.startsWith(norm(n))))
    out[c.field] = i
    if (i >= 0) used.add(i)
  }
  return out
}

const serial = (n: number) => new Date(Math.round((n - 25569) * 864e5))
function toDate(v: unknown): string | null {
  if (v instanceof Date) return isNaN(+v) ? null : v.toISOString().slice(0, 10)
  if (typeof v === 'number' && v > 20000 && v < 80000) return serial(v).toISOString().slice(0, 10)
  const s = String(v).trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  const mk = (y: string, a: string, b: string) => { const d = `${y}-${a.padStart(2, '0')}-${b.padStart(2, '0')}`; const x = new Date(d + 'T00:00:00Z'); return !isNaN(+x) && x.toISOString().slice(0, 10) === d ? d : null }
  if (m) return mk(m[1], m[2], m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)
  if (m) return mk(m[3], m[2], m[1])
  const p = Date.parse(s + ' UTC')
  return /[a-z]{3}/i.test(s) && /\d{4}/.test(s) && !isNaN(p) ? new Date(p).toISOString().slice(0, 10) : null
}
function toTime(v: unknown): string | null {
  const pad = (h: number, m: number) => (h < 24 && m < 60 ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : null)
  if (v instanceof Date) return pad(v.getUTCHours(), v.getUTCMinutes())
  if (typeof v === 'number' && v >= 0 && v < 1) { const m = Math.round(v * 1440); return pad(Math.floor(m / 60), m % 60) }
  const m = String(v).trim().match(/^(\d{1,2})[:h](\d{2})?(?::\d{2})?\s*(am|pm)?$/i)
  if (!m) return null
  let h = +m[1]
  if (/pm/i.test(m[3] ?? '') && h < 12) h += 12
  if (/am/i.test(m[3] ?? '') && h === 12) h = 0
  return pad(h, +(m[2] ?? 0))
}
function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return isFinite(v) ? v : null
  let s = String(v).replace(/[^\d.,-]/g, '')
  // 1.200.000 and 1,200,000 are both 1200000; 12,5 and 12.5 are both 12.5.
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '')
  else if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.')
  else s = s.replace(/,/g, '')
  return s && isFinite(+s) ? +s : null
}

export interface RowIssue { sheet: string; row: number; field: string; level: 'error' | 'warn'; code: 'required' | 'date' | 'time' | 'number' | 'choice' | 'order' | 'duplicate' | 'range'; value: string }
export interface ParsedRow { rowKey: string; row: number; fields: Record<string, unknown> }
export interface ParsedSheet { spec: SheetSpec; rows: ParsedRow[]; issues: RowIssue[] }

export function parseSheet(spec: SheetSpec, sheet: SheetData, map: Record<string, number>, trip?: { startDate: string; endDate: string } | null): ParsedSheet {
  const rows: ParsedRow[] = [], issues: RowIssue[] = [], seen = new Map<string, number>()
  sheet.rows.forEach((raw, i) => {
    if (!raw.some((c) => c !== null && c !== undefined && String(c).trim() !== '')) return
    const row = i + 2, fields: Record<string, unknown> = {}
    let bad = false
    const issue = (field: string, level: RowIssue['level'], code: RowIssue['code'], value: unknown) => { issues.push({ sheet: spec.sheet, row, field, level, code, value: String(value ?? '') }); if (level === 'error') bad = true }
    for (const c of spec.cols) {
      const at = map[c.field] ?? -1
      if (at < 0) { if (c.required) issue(c.field, 'error', 'required', ''); continue }
      const v = raw[at]
      if (v === null || v === undefined || String(v).trim() === '') { fields[c.field] = null; if (c.required) issue(c.field, 'error', 'required', ''); continue }
      if (c.kind === 'text') fields[c.field] = v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim()
      else if (c.kind === 'bool') fields[c.field] = v === true || /^(true|yes|y|x|1|done|có|xong|✓|✔)$/i.test(String(v).trim())
      else if (typeof c.kind === 'object') {
        const k = norm(v), flat = (z: string) => z.replace(/ /g, '')
        const hit = c.kind.oneOf.find((o) => flat(norm(o)) === flat(k)) ?? c.kind.alias?.[k]
        if (!hit) issue(c.field, 'warn', 'choice', v)
        fields[c.field] = hit ?? c.kind.fallback
      } else {
        const r = c.kind === 'date' ? toDate(v) : c.kind === 'time' ? toTime(v) : toNumber(v)
        if (r === null) issue(c.field, c.required ? 'error' : 'warn', c.kind, v)
        fields[c.field] = r
      }
    }
    if (bad) return
    if (spec.coll === 'itineraryActivities') {
      if (trip && typeof fields.date === 'string' && (fields.date < trip.startDate || fields.date > trip.endDate)) issue('date', 'warn', 'range', fields.date)
      if (fields.startTime && fields.endTime && mins(fields.endTime as string) < mins(fields.startTime as string) && fields.type !== 'flight') issue('endTime', 'warn', 'order', fields.endTime)
    }
    const key = fields.sourceId ? `id:${fields.sourceId}` : spec.key.map((k) => norm(fields[k])).join('|')
    delete fields.sourceId
    const rowKey = hash(`${spec.sheet}:${key}`)
    if (seen.has(rowKey)) { issue(spec.key[0] ?? 'title', 'warn', 'duplicate', fields.title ?? fields.name); return }
    seen.set(rowKey, row)
    rows.push({ rowKey, row, fields })
  })
  return { spec, rows, issues }
}

export interface Conflict { id: string; label: string; field: string; yours: unknown; sheet: unknown }
export interface MergePlan {
  coll: Coll
  add: { id: string; fields: Record<string, unknown>; snapshot: Record<string, unknown>; rowKey: string }[]
  update: { id: string; fields: Record<string, unknown>; snapshot: Record<string, unknown>; rowKey: string }[]
  same: number
  conflicts: Conflict[]
  /** Rows that look like something already in the trip but were not imported from this sheet. */
  lookalikes: { rowKey: string; label: string; existingId: string }[]
}

/**
 * Three-way merge per field: what the sheet said last time, what it says now, what the trip says.
 * Sheet changed + traveller didn't -> take the sheet. Traveller changed -> keep theirs; report it if the sheet changed too.
 */
export function planMerge(parsed: ParsedSheet, existing: Base[], sourceId: string): MergePlan {
  const { spec } = parsed
  const plan: MergePlan = { coll: spec.coll as Coll, add: [], update: [], same: 0, conflicts: [], lookalikes: [] }
  const eq = (a: unknown, b: unknown) => (a ?? null) === (b ?? null)
  const label = (r: Record<string, unknown>) => String(r.title ?? r.name ?? '')
  for (const r of parsed.rows) {
    const old = existing.find((e) => e.importMeta?.sourceId === sourceId && e.importMeta.rowKey === r.rowKey) as (Base & Record<string, unknown>) | undefined
    if (!old) {
      const twin = existing.find((e) => !e.importMeta && spec.key.every((k) => norm((e as unknown as Record<string, unknown>)[k]) === norm(r.fields[k])))
      if (twin) { plan.lookalikes.push({ rowKey: r.rowKey, label: label(r.fields), existingId: twin.id }); continue }
      plan.add.push({ id: `imp_${hash(sourceId + r.rowKey)}`, fields: r.fields, snapshot: r.fields, rowKey: r.rowKey })
      continue
    }
    const snap = old.importMeta!.snapshot, change: Record<string, unknown> = {}
    for (const [f, now] of Object.entries(r.fields)) {
      if (spec.own.includes(f) || eq(snap[f], now) || eq(old[f], now)) continue
      if (eq(old[f], snap[f])) change[f] = now
      else plan.conflicts.push({ id: old.id, label: label(old), field: f, yours: old[f], sheet: now })
    }
    if (Object.keys(change).length) plan.update.push({ id: old.id, fields: change, snapshot: { ...snap, ...change }, rowKey: r.rowKey })
    else plan.same++
  }
  return plan
}

export const sheetIdFromUrl = (url: string) => url.match(/\/spreadsheets\/d\/([\w-]{20,})/)?.[1] ?? (/^[\w-]{30,}$/.test(url.trim()) ? url.trim() : null)
export const driveIdFromUrl = (url: string) => url.match(/(?:\/d\/|[?&]id=)([\w-]{20,})/)?.[1] ?? null
