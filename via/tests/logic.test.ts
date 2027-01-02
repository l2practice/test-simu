import { describe, expect, it } from 'vitest'
import type { Activity, CalEvent, CalendarPref, PrepTask, Trip } from '../src/lib/types'
import { addDays, toInstant, zoned } from '../src/lib/time'
import { effectiveNow, nextActivity, returnStart, scheduledPhase } from '../src/lib/phase'
import { bookingsToImport, detectTrips, flightGaps, guessRole, isBusy, nightsWithoutHotel, parseFlight, prepSlots, splitOwn, tightReturn, toCalendarEvent, travelWindows, tripConflicts } from '../src/lib/calendar'
import { activityFromDoc, classify, decide, extractFromText, findDates, findTimes, matchDocument } from '../src/lib/match'
import { guessMapping, parseSheet, planMerge, sheetIdFromUrl, SPECS } from '../src/lib/importer'
import { isFixed, reslot } from '../src/lib/plan'
import { advise, rainSpell } from '../src/lib/weather'
import { demoWeather, demoEvents, DEMO_CALENDARS } from '../src/lib/demo'
import { DEFAULTS } from '../src/lib/make'

const HCM = 'Asia/Ho_Chi_Minh', JST = 'Asia/Tokyo'
const trip = { id: 't', tripId: 't', ownerId: 'u', title: 'Japan', startDate: '2027-02-08', endDate: '2027-02-15', timeZone: JST, homeTimeZone: HCM, currency: 'JPY', homeCurrency: 'VND', cities: [{ name: 'Tokyo', country: 'JP' }], travellers: [], status: 'active', phaseOverride: null, returnLeadDays: 2, budget: null, cover: null, createdAt: 0, updatedAt: 0 } as Trip
const act = (o: Partial<Activity>): Activity => ({ ...DEFAULTS.itineraryActivities, id: 'x', ownerId: 'u', tripId: 't', createdAt: 0, updatedAt: 0, date: '2027-02-11', order: 0, ...o }) as Activity
let n = 0
const ev = (title: string, date: string, a: string, b: string, o: Partial<CalEvent> = {}, tz = HCM): CalEvent => ({ id: `e${n++}`, calendarId: 'work', title, start: toInstant(date, a, tz), end: toInstant(date, b, tz), allDay: false, startDate: null, endDate: null, location: null, description: null, transparent: false, fromGmail: false, ...o })
const whole = (title: string, a: string, b: string, o: Partial<CalEvent> = {}): CalEvent => ({ ...ev(title, a, '00:00', '00:00'), end: toInstant(addDays(b, 1), '00:00', HCM), allDay: true, startDate: a, endDate: b, ...o })
const prefs: CalendarPref[] = [{ id: 'work', name: 'Work', role: 'busy' }, { id: 'travel', name: 'Travel', role: 'travel' }, { id: 'ball', name: 'Football', role: 'ignore' }]

describe('time zones', () => {
  it('converts wall clock to instant and back, across DST', () => {
    expect(toInstant('2027-02-08', '09:00', JST)).toBe(Date.parse('2027-02-08T00:00:00Z'))
    expect(toInstant('2027-07-01', '12:00', 'Europe/Paris')).toBe(Date.parse('2027-07-01T10:00:00Z'))
    expect(toInstant('2027-03-28', '03:30', 'Europe/Paris')).toBe(Date.parse('2027-03-28T01:30:00Z'))
    expect(zoned(Date.parse('2027-02-07T15:00:00Z'), JST)).toEqual({ date: '2027-02-08', time: '00:00' })
  })
})

describe('trip phase', () => {
  const at = (d: string, t: string, tz = JST) => scheduledPhase(trip, toInstant(d, t, tz))
  it('moves through the four phases in local time', () => {
    expect(at('2027-02-06', '20:00', HCM)).toBe('before')
    // 23:30 in Ho Chi Minh City on the 7th is already the 8th in Tokyo, but the traveller has not left.
    expect(at('2027-02-06', '23:30', HCM)).toBe('before')
    expect(at('2027-02-08', '09:00')).toBe('during')
    expect(at('2027-02-13', '00:10')).toBe('return')
    expect(at('2027-02-15', '23:50')).toBe('return')
    expect(at('2027-02-16', '00:10')).toBe('after')
  })
  it('does not let return mode swallow a short trip', () => {
    expect(returnStart({ startDate: '2027-01-01', endDate: '2027-01-02', returnLeadDays: 2 })).toBe('2027-01-02')
    expect(scheduledPhase({ ...trip, startDate: '2027-02-08', endDate: '2027-02-08' }, toInstant('2027-02-08', '10:00', JST))).toBe('during')
  })
  it('previews a phase chosen by hand', () => {
    const now = toInstant('2027-01-02', '09:41', HCM)
    for (const p of ['before', 'during', 'return', 'after'] as const) expect(scheduledPhase(trip, effectiveNow({ ...trip, phaseOverride: p }, now))).toBe(p)
  })
  it('finds the next activity, skipping finished and skipped ones', () => {
    const list = [act({ id: 'a', startTime: '09:00', endTime: '10:00', order: 540 }), act({ id: 'b', startTime: '11:00', order: 660, status: 'skipped' }), act({ id: 'c', startTime: '13:00', order: 780 })]
    expect(nextActivity(list, trip, toInstant('2027-02-11', '09:30', JST))?.id).toBe('a')
    expect(nextActivity(list, trip, toInstant('2027-02-11', '10:30', JST))?.id).toBe('c')
    expect(nextActivity(list, trip, toInstant('2027-02-11', '18:00', JST))).toBeNull()
  })
})

describe('calendar intelligence', () => {
  it('guesses what each calendar is for', () => {
    expect(['Work Schedule', 'Travel plans', 'Public Holidays', 'Lịch Âm', 'Riverside FC', 'Sunday League'].map(guessRole)).toEqual(['busy', 'travel', 'info', 'info', 'ignore', 'ignore'])
  })
  it('knows a cancelled class and a holiday are not commitments', () => {
    expect(isBusy(ev('Seminar', '2027-02-09', '07:30', '10:00'), prefs)).toBe(true)
    expect(isBusy(ev('Seminar (OFF)', '2027-02-09', '07:30', '10:00'), prefs)).toBe(false)
    expect(isBusy(ev('Seminar', '2027-02-09', '07:30', '10:00', { transparent: true }), prefs)).toBe(false)
    expect(isBusy(whole('Nghỉ Tết', '2027-02-01', '2027-02-12'), prefs)).toBe(false)
    expect(isBusy(whole('Du lịch Nhật Bản', '2027-02-06', '2027-02-20'), prefs)).toBe(false)
    expect(isBusy(ev('Match', '2027-02-09', '22:00', '23:00', { calendarId: 'ball' }), prefs)).toBe(false)
  })
  const f1 = ev('Flight to Fukuoka (XX 123)', '2027-02-10', '09:00', '11:00', { location: 'Tokyo (Haneda) HND', transparent: true })
  const f2 = ev('Flight to Osaka (Kansai) (XX 456)', '2027-02-14', '13:00', '14:15', { location: 'Fukuoka FUK', transparent: true })
  it('reads Gmail flight events', () => {
    const f = parseFlight(f1)!
    expect([f.from?.code, f.to?.code, f.number]).toEqual(['HND', 'FUK', 'XX123'])
    expect(parseFlight(ev('Chuyến bay đến Osaka (Kansai) (XX 456)', '2027-02-14', '13:00', '14:15', { location: 'Fukuoka FUK' }))?.to?.code).toBe('KIX')
  })
  it('turns an all-day travel event plus its flights into a trip', () => {
    const [d, ...rest] = detectTrips([whole('Nghỉ Tết', '2027-02-01', '2027-02-12'), whole('Du lịch Nhật Bản', '2027-02-06', '2027-02-20'), f1, f2], prefs, [], '2027-01-02')
    expect(rest).toHaveLength(0)
    expect([d.startDate, d.endDate, d.timeZone, d.currency]).toEqual(['2027-02-06', '2027-02-20', JST, 'JPY'])
    expect(d.cities.map((c) => [c.name, c.from, c.to])).toEqual([['Tokyo', '2027-02-06', '2027-02-10'], ['Fukuoka', '2027-02-10', '2027-02-14'], ['Osaka', '2027-02-14', '2027-02-20']])
    expect(detectTrips([whole('Du lịch Nhật Bản', '2027-02-06', '2027-02-20')], prefs, [trip], '2027-01-02')).toHaveLength(0)
  })
  it('notices missing flights from and to home', () => {
    expect(flightGaps({ ...trip, startDate: '2027-02-06', endDate: '2027-02-20' }, [], [f1, f2], ['SGN'])).toEqual({ outbound: true, inbound: true })
    expect(flightGaps(trip, [act({ type: 'flight', title: 'SGN → NRT · VN300', date: '2027-02-08' }), act({ type: 'flight', title: 'KIX → SGN', date: '2027-02-15' })], [], ['SGN'])).toEqual({ outbound: false, inbound: false })
  })
  it('offers calendar flights in the departure airport’s own time, once', () => {
    const [b] = bookingsToImport(trip, [f1], prefs, [])
    expect(b.activity).toMatchObject({ type: 'flight', title: 'HND → FUK · XX123', date: '2027-02-10', startTime: '11:00', endTime: '13:00', timeZone: JST, durationMin: 120 })
    expect(bookingsToImport(trip, [f1], prefs, [act({ calendarEventId: f1.id })])).toHaveLength(0)
  })
  it('lists real clashes and the early class after landing', () => {
    const list = [ev('Evening workshop', '2027-02-13', '17:30', '19:30'), ev('Meeting (OFF)', '2027-02-09', '09:00', '11:00'), ev('Seminar', '2027-02-16', '07:30', '10:15'), ev('Later', '2027-02-16', '13:30', '15:00')]
    expect(tripConflicts(trip, list, prefs).map((e) => e.title)).toEqual(['Evening workshop'])
    expect(tightReturn(trip, list, prefs)?.title).toBe('Seminar')
  })
  it('finds nights with no bed', () => {
    expect(nightsWithoutHotel(trip, [act({ type: 'hotel', date: '2027-02-08', endDate: '2027-02-11' }), act({ type: 'hotel', date: '2027-02-12', endDate: '2027-02-15' })])).toEqual(['2027-02-11'])
  })
  it('places preparation in real gaps, before the deadline, never on top of a class', () => {
    const task = (id: string, deadline: string, o = {}) => ({ id, title: id, category: 'documents', deadline, done: false, priority: 'normal', estimateMin: 60, ...o }) as PrepTask
    const busy = [ev('Class', '2027-01-04', '07:30', '10:15'), ev('Class', '2027-01-04', '11:00', '20:00'), ev('Class', '2027-01-05', '07:30', '11:00')]
    const now = toInstant('2027-01-04', '06:00', HCM)
    const s = prepSlots([task('b', '2027-01-20'), task('a', '2027-01-06')], busy, prefs, trip, { workStart: '08:00', workEnd: '21:00' }, now)
    expect(s.map((x) => x.task.id)).toEqual(['a', 'b'])
    expect(zoned(s[0].start, HCM)).toEqual({ date: '2027-01-05', time: '11:15' })
    for (const x of s) for (const b of busy) expect(x.start >= b.end || x.end <= b.start).toBe(true)
    expect(prepSlots([task('late', '2026-12-20')], busy, prefs, trip, { workStart: '08:00', workEnd: '21:00' }, now)[0].late).toBe(true)
  })
  it('recommends the window with the fewest clashes', () => {
    const w = travelWindows(demoEvents(), DEMO_CALENDARS, HCM, '2027-01-04', 120, 5)
    expect(w[0].clashes).toHaveLength(0)
    expect(w).toHaveLength(3)
    expect(w[0].holidays).toContain('Nghỉ Tết')
  })
  it('exports activities as calendar events with a stable hash', () => {
    const a = act({ title: 'Inari', startTime: '09:00', durationMin: 90 })
    const e = toCalendarEvent(a, trip)
    expect([e.start, e.end, e.timeZone]).toEqual(['2027-02-11T00:00:00.000Z', '2027-02-11T01:30:00.000Z', JST])
    expect(toCalendarEvent({ ...a, updatedAt: 99 }, trip).hash).toBe(e.hash)
    expect(toCalendarEvent({ ...a, startTime: '10:00' }, trip).hash).not.toBe(e.hash)
  })
  it('never reports its own copies as clashes', () => {
    const s = splitOwn([ev('Inari', '2027-02-11', '07:00', '08:30', { viaId: 'x', viaTrip: 't' }), ev('Class', '2027-02-11', '07:30', '10:00')])
    expect(tripConflicts(trip, s.events, prefs).map((e) => e.title)).toEqual(['Class'])
    expect(s.mine).toHaveLength(1)
  })
})

describe('documents', () => {
  it('reads dates and times in the formats tickets use', () => {
    expect(findDates('Feb 11, 2027 · 12/02/2027 · 2027年2月13日 · 14 tháng 2, 2027 · 15 FEB 2027 · 31/02/2027')).toEqual(['2027-02-11', '2027-02-12', '2027-02-13', '2027-02-14', '2027-02-15'])
    expect(findTimes('08:15, 7:05 PM, 9h30, 12:00 am')).toEqual(['08:15', '19:05', '09:30', '00:00'])
  })
  it('classifies', () => {
    expect(classify('Electronic ticket. Flight no: VN300', 'eticket.pdf')).toBe('flight')
    expect(classify('', 'Ho_chieu hộ chiếu.jpg')).toBe('passport')
    expect(classify('Passengers must present a valid passport. Boarding pass VN300', 'bp.pdf')).toBe('boarding')
    expect(classify('Museum admission ticket')).toBe('attraction')
  })
  const acts = [act({ id: 'inari', title: 'Fushimi Inari Taisha', place: 'Fushimi Inari Taisha', startTime: '09:00' }), act({ id: 'museum', title: 'Museum visit', place: 'Kyoto National Museum', startTime: '10:30', type: 'museum' }), act({ id: 'temple', title: 'Temple visit', place: 'Sanjusangen-do', startTime: '14:00' }), act({ id: 'fl', title: 'KIX → SGN', transport: 'VA902', type: 'flight', date: '2027-02-15', startTime: '14:20' })]
  it('links a clear museum ticket on its own', () => {
    const x = extractFromText('KYOTO NATIONAL MUSEUM\nAdmission ticket\nDate: Feb 11, 2027 (Thu)\nTime: 10:30\nBooking code: KM-7F3D9\nVenue: Kyoto National Museum', 'Kyoto_Museum_Ticket.pdf')
    expect(x).toMatchObject({ docType: 'attraction', bookingRef: 'KM-7F3D9', venue: 'Kyoto National Museum', dates: ['2027-02-11'], times: ['10:30'] })
    const m = matchDocument(x, acts)
    expect(m[0].activity.id).toBe('museum')
    expect(decide(m)).toBe('auto')
  })
  it('asks when two activities fit equally, and when only the day matches', () => {
    const two = [acts[1], { ...acts[1], id: 'museum2' }]
    expect(decide(matchDocument(extractFromText('Kyoto National Museum\nFeb 11, 2027\n10:30', 'ticket.pdf'), two))).toBe('review')
    expect(decide(matchDocument(extractFromText('Some Garden entrance\nFeb 11, 2027', 'x.pdf'), acts))).not.toBe('auto')
  })
  it('matches by flight number and by booking reference', () => {
    expect(matchDocument(extractFromText('Flight no VA902\n15 Feb 2027', 'a.pdf'), acts)[0]).toMatchObject({ activity: { id: 'fl' } })
    const m = matchDocument(extractFromText('Booking reference: ZZ9988', 'a.pdf'), [...acts, act({ id: 'r', bookingRef: 'zz9988', title: 'Dinner' })])
    expect([m[0].activity.id, decide(m)]).toEqual(['r', 'auto'])
  })
  it('never matches a passport to an activity', () => { expect(matchDocument({ ...extractFromText('Passport 11 Feb 2027', 'passport.jpg') }, acts)).toEqual([]) })
  it('drafts an activity from an unmatched ticket', () => {
    expect(activityFromDoc(extractFromText('Restaurant: Nakamura\nReservation no: AB1234\n14 Feb 2027 19:00', 'dinner.pdf'), trip)).toMatchObject({ type: 'food', date: '2027-02-14', startTime: '19:00', bookingRef: 'AB1234', place: 'Nakamura' })
  })
})

describe('Google Sheets import', () => {
  const spec = SPECS.find((s) => s.sheet === 'Itinerary')!
  const sheet = (rows: unknown[][], headers = ['ID', 'Ngày', 'Giờ bắt đầu', 'Hoạt động', 'Loại', 'Chi phí']) => ({ name: 'Lịch trình', headers, rows })
  const parse = (rows: unknown[][]) => parseSheet(spec, sheet(rows), { ...guessMapping(spec, sheet([]).headers), startTime: 2 }, trip)
  it('maps Vietnamese headers and reads sheet date/time/number forms', () => {
    const p = parse([['A1', '11/02/2027', '9:00', 'Fushimi Inari', 'Tham quan', '1.200.000'], ['A2', 46429, 0.5, 'Lunch', 'Ăn uống', '12,5'], [null, '', '', '', '', '']])
    expect(p.issues).toEqual([])
    expect(p.rows[0].fields).toMatchObject({ date: '2027-02-11', startTime: '09:00', title: 'Fushimi Inari', type: 'sight', cost: 1200000 })
    expect(p.rows[1].fields).toMatchObject({ date: '2027-02-11', startTime: '12:00', type: 'food', cost: 12.5 })
  })
  it('reports bad rows instead of guessing', () => {
    const p = parse([['A1', '31/02/2027', '25:00', 'X', 'sight', ''], ['A2', '11/02/2027', '', '', 'sight', ''], ['A3', '01/05/2027', '', 'Late', 'sight', ''], ['A3', '01/05/2027', '', 'Late', 'sight', '']])
    expect(p.rows).toHaveLength(1)
    expect(p.issues.map((i) => [i.row, i.code])).toEqual([[2, 'date'], [2, 'time'], [3, 'required'], [4, 'range'], [5, 'range'], [5, 'duplicate']])
  })
  it('re-imports without undoing the traveller', () => {
    const p1 = parse([['A1', '11/02/2027', '09:00', 'Inari', 'sight', 0], ['A2', '11/02/2027', '12:00', 'Lunch', 'food', 10]])
    const first = planMerge(p1, [], 'S')
    expect(first.add).toHaveLength(2)
    const saved = first.add.map((a) => ({ ...act({}), ...a.fields, id: a.id, importMeta: { sourceId: 'S', rowKey: a.rowKey, version: 1, snapshot: a.snapshot } })) as Activity[]
    saved[0].status = 'done'; saved[0].startTime = '08:30'; saved[1].notes = 'mine'
    expect(planMerge(p1, saved, 'S')).toMatchObject({ add: [], update: [], conflicts: [], same: 2 })
    const p2 = parse([['A1', '11/02/2027', '10:00', 'Fushimi Inari', 'sight', 0], ['A2', '12/02/2027', '12:00', 'Lunch', 'food', 10]])
    const second = planMerge(p2, saved, 'S')
    expect(second.add).toEqual([])
    expect(second.update.map((u) => u.fields)).toEqual([{ title: 'Fushimi Inari' }, { date: '2027-02-12' }])
    expect(second.conflicts).toMatchObject([{ field: 'startTime', yours: '08:30', sheet: '10:00' }])
  })
  it('flags rows that duplicate something typed by hand', () => {
    const plan = planMerge(parse([['A1', '11/02/2027', '09:00', 'Inari', 'sight', 0]]), [act({ id: 'hand', title: 'inari' })], 'S')
    expect([plan.add.length, plan.lookalikes[0].existingId]).toEqual([0, 'hand'])
  })
  it('reads the id from a link', () => { expect(sheetIdFromUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit#gid=0')).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz012345') })
})

describe('planning', () => {
  it('drag swaps time slots but leaves booked times alone', () => {
    const day = [act({ id: 'a', startTime: '09:00', endTime: '10:00', order: 540 }), act({ id: 'train', type: 'train', startTime: '11:00', order: 660 }), act({ id: 'b', startTime: '13:00', endTime: '14:30', order: 780 })]
    const out = reslot(day, ['b', 'train', 'a'])
    expect(out).toEqual([{ id: 'b', fields: { order: 540, startTime: '09:00', endTime: '10:30' } }, { id: 'a', fields: { order: 780, startTime: '13:00', endTime: '14:00' } }])
    expect(isFixed(day[1])).toBe(true)
  })
})

describe('weather advice', () => {
  const w = demoWeather('Kyoto', 35, 135, 0)!
  it('comes from forecast values and names the affected activity', () => {
    expect(rainSpell(w, '2027-02-11')).toMatchObject({ from: '14:00', peak: 60 })
    const a = advise(w, '2027-02-11', [act({ id: 'k', title: 'Kiyomizu-dera', startTime: '14:00', outdoor: true }), act({ id: 'm', startTime: '14:30' })])
    expect(a[0]).toMatchObject({ kind: 'umbrella', affects: [{ id: 'k' }] })
    expect(advise(w, '2027-06-01', [])).toEqual([])
  })
})
