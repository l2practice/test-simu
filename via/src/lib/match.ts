/** Smart Document Linking: read a document's text, then score it against the itinerary. Pure and explainable. */
import type { Activity, ActivityType, DocCategory, Extracted, PrepTask, ReturnTask, Trip } from './types'
import { daysBetween, hhmm, mins, zoned } from './time'
import { airport } from './places'

export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/g, ' ').trim()

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const iso = (y: number, m: number, d: number) => {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null
  const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s ? s : null
}

/** All calendar dates in a text. Ambiguous 03/04/2027 is read day-first (Vietnam, Europe, most of Asia). */
export function findDates(text: string): string[] {
  const out: { i: number; d: string }[] = []
  const add = (i: number, d: string | null) => { if (d) out.push({ i, d }) }
  for (const m of text.matchAll(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) add(m.index, iso(+m[1], +m[2], +m[3]))
  for (const m of text.matchAll(/(20\d\d)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)) add(m.index, iso(+m[1], +m[2], +m[3]))
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d)\b/g)) add(m.index, iso(+m[3], +m[2], +m[1]) ?? iso(+m[3], +m[1], +m[2]))
  for (const m of text.matchAll(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*(20\d\d)\b/gi)) add(m.index, iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]))
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(20\d\d)\b/gi)) add(m.index, iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2]))
  for (const m of text.matchAll(/(\d{1,2})\s*tháng\s*(\d{1,2})\s*(?:,|năm)?\s*(20\d\d)/gi)) add(m.index, iso(+m[3], +m[2], +m[1]))
  return [...new Set(out.sort((a, b) => a.i - b.i).map((x) => x.d))]
}

export function findTimes(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/(?<![\d:])([01]?\d|2[0-3])[:h]([0-5]\d)(?!\d)\s*(am|pm)?/gi)) {
    let h = +m[1]
    if (/pm/i.test(m[3] ?? '') && h < 12) h += 12
    if (/am/i.test(m[3] ?? '') && h === 12) h = 0
    out.push(hhmm(h * 60 + +m[2]))
  }
  return [...new Set(out)]
}

/** [category, in the text, in the file name when that needs different evidence]. Many tickets mention passports; few are one. */
const KINDS: [DocCategory, RegExp, RegExp?][] = [
  ['passport', /P<[A-Z]{3}|(?=[^]*\bpassport\b|[^]*hộ chiếu)(?=[^]*(?:nationality|quốc tịch))(?=[^]*(?:date of issue|ngày cấp))/i, /passport|h[oộ] chi[eế]u/i],
  ['visa', /\be-?visa\b|\bvisa (?:type|no|number|grant|issued)|entry permit|thị thực|査証/i, /\be?-?visa\b|th[iị] th[uự]c/i],
  ['insurance', /insurance (?:policy|certificate)|travel insurance|policy (?:no|number)|bảo hiểm/i],
  ['boarding', /boarding pass|thẻ lên máy bay|boarding time/i],
  ['flight', /\be-?ticket\b.*(?:flight|air)|flight (?:no|number|itinerary|confirmation)|airlines?\b|vé máy bay|departure airport/i],
  ['train', /shinkansen|\brail\b|\btrain\b|\bjr\b|bus ticket|vé tàu|xe khách|platform|乗車券|特急/i],
  ['hotel', /check-?in.{0,80}check-?out|\bhotel\b|\bryokan\b|\bhostel\b|nhận phòng|khách sạn|nights?\b.{0,20}\brooms?\b/is],
  ['restaurant', /restaurant|table for|\bdining\b|party of|covers?:|nhà hàng|đặt bàn/i],
  ['attraction', /admission|museum|entry ticket|entrance|\btemple\b|\bshrine\b|\bpark\b|aquarium|observatory|vé tham quan|bảo tàng|入場券/i],
]

export function classify(text: string, fileName = ''): DocCategory {
  const name = fileName.replace(/[_\-.]+/g, ' ')
  // The file name is the strongest hint: people and booking sites name things plainly.
  const score = new Map<DocCategory, number>()
  for (const [k, re, inName] of KINDS) {
    const n = ((inName ?? re).test(name) ? 3 : 0) + (re.test(text.slice(0, 400)) ? 2 : 0) + (re.test(text) ? 1 : 0)
    if (n) score.set(k, n)
  }
  return [...score].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'other'
}

export function extractFromText(text: string, fileName = ''): Extracted {
  const docType = classify(text, fileName)
  const ref = text.match(/(?:booking|reservation|confirmation|reference|record locator|pnr|order|mã (?:đặt|xác nhận)[^:\n]{0,12}|ticket)\s*(?:code|no\.?|number|ref(?:erence)?|id|#)?\s*[:#]?\s*((?=[A-Z0-9-]*\d|[A-Z]{6}\b)[A-Z0-9][A-Z0-9-]{4,14})\b/i)?.[1]
  const no = text.match(/(?:flight|chuyến bay|train|tàu)[^\n]{0,24}?\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{2,4})\b/i)
  const route = text.match(/\b([A-Z]{3})\b\s*(?:-|–|→|->|to|➝)\s*\(?\b([A-Z]{3})\b/)
  const ride = text.match(/\b(?:from|đi từ)\s*:?\s*([^\n→]{2,40}?)\s*(?:→|->|\bto\b|\n|đến)\s*(?:to\s*:?)?\s*([^\n]{2,40})/i)
  const venue = text.match(/(?:venue|place|property|hotel|restaurant|location|địa điểm|nhà hàng|khách sạn)\s*[:：]\s*([^\n]{3,60})/i)?.[1]?.trim()
  const first = text.split('\n').map((l) => l.trim()).find((l) => l.length > 3 && l.length < 60 && /\p{L}{3}/u.test(l) && !/sample|demo|not valid/i.test(l)) ?? null
  return {
    docType, title: first, dates: findDates(text).slice(0, 6), times: findTimes(text).slice(0, 8), venue: venue ?? null,
    bookingRef: ref?.toUpperCase() ?? null, transportNo: no ? (no[1] + no[2]).toUpperCase() : null,
    from: (airport(route?.[1]) && route![1]) || ride?.[1]?.trim() || null, to: (airport(route?.[2]) && route![2]) || ride?.[2]?.trim() || null, source: 'text',
  }
}

const FITS: Record<DocCategory, ActivityType[]> = {
  passport: [], visa: [], insurance: [], other: [],
  flight: ['flight'], boarding: ['flight'], train: ['train', 'transfer'], hotel: ['hotel'], restaurant: ['food'], attraction: ['museum', 'sight', 'walk', 'shopping'],
}

const STOP = new Set(['the', 'of', 'in', 'at', 'to', 'and', 'visit', 'ticket', 'station', 'hotel', 'restaurant', 'lunch', 'dinner', 'breakfast', 'check', 'national', 'tham', 'quan', 'an', 'di'])
const words = (s: string) => new Set(fold(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w)))
/** Share of the smaller word set found in the larger one. */
export function similarity(a: string, b: string) {
  const x = words(a), y = words(b)
  if (!x.size || !y.size) return 0
  const [s, l] = x.size < y.size ? [x, y] : [y, x]
  return [...s].filter((w) => l.has(w)).length / s.size
}

export interface Match { activity: Activity; score: number; why: ('ref' | 'date' | 'time' | 'venue' | 'type' | 'number')[] }

/** Evidence weights. Only evidence the document actually contains counts towards the maximum. */
export function matchDocument(x: Extracted, activities: Activity[]): Match[] {
  const fits = FITS[x.docType]
  if (x.docType === 'passport' || x.docType === 'visa' || x.docType === 'insurance') return []
  const text = [x.venue, x.title, x.from, x.to].filter(Boolean).join(' ')
  return activities.filter((a) => a.status !== 'skipped').map((a) => {
    const why: Match['why'] = []
    const ref = !!x.bookingRef && !!a.bookingRef && fold(x.bookingRef) === fold(a.bookingRef)
    const number = !!x.transportNo && fold(`${a.title} ${a.transport ?? ''}`).replace(/ /g, '').includes(fold(x.transportNo).replace(/ /g, ''))
    let got = 0, max = 0
    if (x.dates.length) {
      max += 0.4
      const near = Math.min(...x.dates.map((d) => Math.abs(daysBetween(d, a.date))))
      if (near === 0) { got += 0.4; why.push('date') } else if (near === 1) got += 0.08
    }
    if (x.times.length && a.startTime) {
      max += 0.2
      const gap = Math.min(...x.times.map((t) => Math.abs(mins(t) - mins(a.startTime!))))
      if (gap <= 30) { got += gap <= 10 ? 0.2 : 0.15; why.push('time') } else if (gap <= 90) got += 0.07
    }
    if (text) {
      max += 0.3
      const sim = Math.max(similarity(text, `${a.title} ${a.place ?? ''}`), x.venue ? similarity(x.venue, `${a.place ?? a.title}`) : 0)
      got += 0.3 * sim
      if (sim >= 0.5) why.push('venue')
    }
    if (fits.length) { max += 0.1; if (fits.includes(a.type)) { got += 0.1; why.push('type') } }
    let score = max ? got / Math.max(max, 0.6) : 0
    // A ticket for another kind of thing is rarely right, however close the time.
    if (fits.length && !fits.includes(a.type)) score *= 0.6
    if (number && why.includes('date')) { score = Math.max(score, 0.96); why.unshift('number') }
    if (ref) { score = Math.max(score, 0.99); why.unshift('ref') }
    return { activity: a, score: Math.round(Math.min(score, 0.99) * 100) / 100, why }
  }).filter((m) => m.score >= 0.35).sort((a, b) => b.score - a.score)
}

/** Link without asking only when the best match is strong and nothing else comes close. */
export function decide(m: Match[]): 'auto' | 'review' | 'none' {
  if (!m.length) return 'none'
  return m[0].score >= 0.85 && m[0].score - (m[1]?.score ?? 0) >= 0.15 ? 'auto' : 'review'
}

/** Passports, visas and insurance belong to checklists, not to a moment in the itinerary. */
export function checklistTargets(docType: DocCategory, prep: PrepTask[], ret: ReturnTask[]) {
  const re = { passport: /passport|hộ chiếu/i, visa: /visa|thị thực/i, insurance: /insurance|bảo hiểm/i, boarding: /boarding|lên máy bay/i }[docType as string]
  return { prep: re ? prep.filter((t) => re.test(t.title)) : [], ret: ret.filter((t) => (docType === 'passport' && t.key === 'passport') || (docType === 'boarding' && t.key === 'boarding')) }
}

/** Draft activity for a document that matches nothing. */
export function activityFromDoc(x: Extracted, trip: Trip): Partial<Activity> {
  const t = { flight: 'flight', boarding: 'flight', train: 'train', hotel: 'hotel', restaurant: 'food', attraction: 'sight' } as Partial<Record<DocCategory, ActivityType>>
  const inTrip = x.dates.filter((d) => d >= trip.startDate && d <= trip.endDate)
  const route = x.from && x.to ? `${x.from} → ${x.to}` : null
  return {
    title: [route ?? x.venue ?? x.title ?? '', x.transportNo].filter(Boolean).join(' · '), type: t[x.docType] ?? 'other',
    date: inTrip[0] ?? x.dates[0] ?? zoned(Date.now(), trip.timeZone).date, endDate: x.docType === 'hotel' ? inTrip[1] ?? null : null,
    startTime: x.times[0] ?? null, endTime: ['flight', 'train'].includes(x.docType) ? x.times[1] ?? null : null, place: x.venue, bookingRef: x.bookingRef, transport: x.transportNo,
  }
}
