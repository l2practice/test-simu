/** Fictional sample trip for demo mode. Nothing here is ever written to Firestore. */
import type { Activity, CalEvent, CalendarPref, City, Coll, DocCategory, Extracted, PrepTask, Proposal, Trip, WeatherData, WeatherDay, WeatherHour } from './types'
import type { Op } from './repo'
import { complete } from './make'
import { toInstant } from './time'

/** The demo lives on 2 January 2027, so the countdown and the phases always make sense. */
export const DEMO_NOW = toInstant('2027-01-02', '09:41', 'Asia/Ho_Chi_Minh')
export const DEMO_TRIP = 'demo-japan-2027'
const TK = 'Asia/Tokyo', HCM = 'Asia/Ho_Chi_Minh', OWNER = 'demo'

const CITIES: City[] = [
  { name: 'Tokyo', country: 'JP', lat: 35.6812, lon: 139.7671, from: '2027-02-08', to: '2027-02-10' },
  { name: 'Kyoto', country: 'JP', lat: 35.0116, lon: 135.7681, from: '2027-02-11', to: '2027-02-15' },
  { name: 'Nara', country: 'JP', lat: 34.6851, lon: 135.8048, from: '2027-02-13', to: '2027-02-13' },
]

const trip = (id: string, t: Partial<Trip>): Trip => ({
  id, tripId: id, ownerId: OWNER, createdAt: DEMO_NOW, updatedAt: DEMO_NOW, title: '', cover: null, startDate: '', endDate: '', timeZone: TK, homeTimeZone: HCM, currency: 'JPY', homeCurrency: 'VND', budget: null,
  cities: [], travellers: ['Linh', 'Minh'], status: 'active', phaseOverride: null, returnLeadDays: 2, calendarEventId: null, readiness: 0, ...t,
})

type A = [id: string, date: string, start: string, end: string, title: string, type: Activity['type'], city: string, more?: Partial<Activity>]
const ACTS: A[] = [
  ['a01', '2027-02-08', '00:30', '08:10', 'SGN → NRT · VA 901', 'flight', 'Tokyo', { timeZone: HCM, endTime: '08:10', bookingRef: 'QX7M2K', transport: 'VA901', place: 'Tan Son Nhat Airport (SGN)', durationMin: 340 }],
  ['a02', '2027-02-08', '14:00', '15:00', 'Check in: Hotel Asakusa Garden', 'hotel', 'Tokyo', { endDate: '2027-02-11', bookingRef: 'HA-20817', place: 'Hotel Asakusa Garden', lat: 35.7118, lon: 139.7967 }],
  ['a03', '2027-02-08', '16:30', '18:00', 'Sensō-ji Temple', 'sight', 'Tokyo', { outdoor: true, place: 'Sensō-ji', lat: 35.7148, lon: 139.7967, durationMin: 90, destinationId: 'd_sensoji' }],
  ['a04', '2027-02-09', '09:30', '11:30', 'Meiji Jingū & Harajuku', 'walk', 'Tokyo', { outdoor: true, place: 'Meiji Jingu', lat: 35.6764, lon: 139.6993, durationMin: 120 }],
  ['a05', '2027-02-09', '12:30', '13:30', 'Ramen in Shinjuku', 'food', 'Tokyo', { place: 'Shinjuku', lat: 35.6938, lon: 139.7034 }],
  ['a06', '2027-02-09', '18:30', '20:00', 'Shibuya at dusk', 'sight', 'Tokyo', { outdoor: true, place: 'Shibuya Scramble Crossing', lat: 35.6595, lon: 139.7005 }],
  ['a07', '2027-02-10', '10:00', '12:00', 'Ueno Park', 'walk', 'Tokyo', { outdoor: true, place: 'Ueno Park', lat: 35.7156, lon: 139.7745, durationMin: 120 }],
  ['a08', '2027-02-10', '13:00', '14:00', 'Lunch in Ueno', 'food', 'Tokyo', { place: 'Ueno', lat: 35.7088, lon: 139.7742 }],
  ['a09', '2027-02-10', '15:00', '17:00', 'Yanaka old town walk', 'walk', 'Tokyo', { outdoor: true, place: 'Yanaka Ginza', lat: 35.7276, lon: 139.7661, durationMin: 120 }],
  ['a10', '2027-02-10', '18:30', '20:45', 'Tokyo → Kyoto · Shinkansen', 'train', 'Kyoto', { place: 'Tokyo Station', transport: 'Nozomi 243', bookingRef: 'SX-88213', lat: 35.6812, lon: 139.7671, durationMin: 135 }],
  ['a11', '2027-02-10', '21:15', '', 'Check in: Kyoto Machiya Inn', 'hotel', 'Kyoto', { endTime: null, endDate: '2027-02-15', bookingRef: 'KMI-5520', place: 'Kyoto Machiya Inn', lat: 34.9989, lon: 135.7594 }],
  ['a12', '2027-02-11', '08:15', '08:20', 'Kyoto Station → Inari Station', 'train', 'Kyoto', { place: 'Kyoto Station', transport: 'JR Nara Line', bookingRef: 'KI-0815', lat: 34.9858, lon: 135.7588, durationMin: 5 }],
  ['a13', '2027-02-11', '09:00', '10:30', 'Fushimi Inari Taisha', 'sight', 'Kyoto', { outdoor: true, place: 'Fushimi Inari Taisha', lat: 34.9671, lon: 135.7727, durationMin: 90, destinationId: 'd_inari', travelMin: 12 }],
  ['a14', '2027-02-11', '11:30', '12:30', 'Lunch in Fushimi', 'food', 'Kyoto', { place: 'Fushimi Saryo', bookingRef: 'FS-1130', lat: 34.9665, lon: 135.7701, durationMin: 60, travelMin: 8 }],
  ['a15', '2027-02-11', '14:00', '15:30', 'Kiyomizu-dera', 'sight', 'Kyoto', { outdoor: true, place: 'Kiyomizu-dera', lat: 34.9949, lon: 135.785, durationMin: 90, destinationId: 'd_kiyomizu', travelMin: 25 }],
  ['a16', '2027-02-11', '16:30', '18:00', 'Gion District', 'walk', 'Kyoto', { outdoor: true, place: 'Gion', lat: 35.0037, lon: 135.7751, durationMin: 90, notes: 'Tea houses and lantern streets. Ask before photographing people.', destinationId: 'd_gion' }],
  ['a17', '2027-02-12', '10:30', '12:30', 'Kyoto National Museum', 'museum', 'Kyoto', { place: 'Kyoto National Museum', lat: 34.9899, lon: 135.773, durationMin: 120 }],
  ['a18', '2027-02-12', '14:00', '15:00', 'Sanjūsangen-dō Temple', 'sight', 'Kyoto', { place: 'Sanjusangen-do', lat: 34.9879, lon: 135.7717, durationMin: 60 }],
  ['a19', '2027-02-13', '09:30', '14:00', 'Nara Park & Tōdai-ji', 'walk', 'Nara', { outdoor: true, place: 'Nara Park', lat: 34.6851, lon: 135.843, durationMin: 270 }],
  ['a20', '2027-02-14', '10:00', '12:00', 'Nishiki Market', 'shopping', 'Kyoto', { place: 'Nishiki Market', lat: 35.005, lon: 135.7649, durationMin: 120 }],
  ['a21', '2027-02-15', '10:30', '11:45', 'Haruka Express to Kansai Airport', 'transfer', 'Kyoto', { place: 'Kyoto Station', transport: 'JR Haruka', lat: 34.9858, lon: 135.7588, durationMin: 75 }],
  ['a22', '2027-02-15', '14:20', '18:10', 'KIX → SGN · VA 902', 'flight', 'Kyoto', { place: 'Kansai International Airport (KIX)', transport: 'VA902', bookingRef: 'QX7M2K', lat: 34.4347, lon: 135.244, durationMin: 350 }],
]

const PREP: [string, string, PrepTask['category'], string, boolean, PrepTask['priority'], number][] = [
  ['p1', 'Apply for visa', 'documents', '2027-01-17', false, 'high', 90], ['p2', 'Get travel insurance', 'insurance', '2027-01-20', true, 'normal', 30],
  ['p3', 'Set up eSIM', 'internet', '2027-02-01', false, 'normal', 20], ['p4', 'Book flights', 'flights', '2026-12-10', true, 'high', 45],
  ['p5', 'Exchange currency (JPY)', 'finance', '2027-02-05', false, 'normal', 45], ['p6', 'Check passport validity', 'documents', '2026-12-20', true, 'high', 10],
  ['p7', 'Reserve hotels', 'accommodation', '2026-12-28', true, 'high', 60], ['p8', 'Arrange cover for Saturday class', 'personal', '2027-01-29', false, 'high', 30],
  ['p9', 'Book Shinkansen seats', 'transport', '2027-01-10', true, 'normal', 20], ['p10', 'Install Suica on phone', 'apps', '2027-02-06', true, 'low', 10],
]
const PACK: [string, number, string, string, boolean][] = [
  ['Passport', 1, 'essentials', 'carryon', true], ['Charger (phone / USB-C)', 1, 'essentials', 'carryon', true], ['Travel adapter (Type A / B, Japan)', 1, 'essentials', 'carryon', false],
  ['Jacket (warm, layerable)', 1, 'clothes', 'carryon', true], ['Sweater / mid layer', 1, 'clothes', 'carryon', false], ['Toiletry kit (travel size)', 1, 'toiletries', 'carryon', false], ['Toothbrush & toothpaste', 1, 'toiletries', 'carryon', true], ['Cold medicine', 1, 'medication', 'carryon', true],
  ['T-shirts', 5, 'clothes', 'checked', true], ['Thermal base layers', 3, 'clothes', 'checked', true], ['Trousers', 3, 'clothes', 'checked', false], ['Socks', 8, 'clothes', 'checked', true], ['Walking shoes', 1, 'clothes', 'checked', true], ['Foldable tote', 1, 'accessories', 'checked', false],
  ['Phone', 1, 'electronics', 'personal', true], ['Cash (JPY)', 1, 'essentials', 'personal', false],
]

const ex = (docType: DocCategory, o: Partial<Extracted>): Extracted => ({ docType, title: null, dates: [], times: [], venue: null, bookingRef: null, transportNo: null, from: null, to: null, source: 'text', ...o })
const DOCS: [id: string, name: string, cat: DocCategory, file: string, size: number, ex: Extracted | null, link: [string, string] | null][] = [
  ['doc1', 'E-ticket VA901 SGN-NRT.pdf', 'flight', 'flight.pdf', 0, ex('flight', { title: 'VIA Air e-ticket', dates: ['2027-02-08'], times: ['00:30', '08:10'], bookingRef: 'QX7M2K', transportNo: 'VA901', from: 'SGN', to: 'NRT' }), ['activity', 'a01']],
  ['doc2', 'Kyoto-Inari train.pdf', 'train', 'train.pdf', 0, ex('train', { title: 'JR Nara Line', dates: ['2027-02-11'], times: ['08:15'], bookingRef: 'KI-0815', from: 'Kyoto', to: 'Inari' }), ['activity', 'a12']],
  ['doc3', 'Fushimi Inari guided walk.pdf', 'attraction', 'inari.pdf', 0, ex('attraction', { title: 'Morning guided walk', dates: ['2027-02-11'], times: ['09:00'], venue: 'Fushimi Inari Taisha', bookingRef: 'FI-0900' }), ['activity', 'a13']],
  ['doc4', 'Fushimi Saryo reservation.pdf', 'restaurant', 'lunch.pdf', 0, ex('restaurant', { title: 'Table reservation', dates: ['2027-02-11'], times: ['11:30'], venue: 'Fushimi Saryo', bookingRef: 'FS-1130' }), ['activity', 'a14']],
  ['doc5', 'Kyoto Machiya Inn.pdf', 'hotel', 'hotel.pdf', 0, ex('hotel', { title: 'Hotel confirmation', dates: ['2027-02-10', '2027-02-15'], times: ['15:00', '10:00'], venue: 'Kyoto Machiya Inn', bookingRef: 'KMI-5520' }), ['activity', 'a11']],
  ['doc6', 'Travel insurance policy.pdf', 'insurance', 'insurance.pdf', 0, ex('insurance', { title: 'Travel insurance certificate', dates: ['2027-02-08', '2027-02-15'] }), ['prep', 'p2']],
  ['doc7', 'Kyoto_Museum_Ticket.pdf', 'attraction', 'museum.pdf', 0, ex('attraction', { title: 'Kyoto National Museum', dates: ['2027-02-12'], times: ['10:30'], venue: 'Kyoto National Museum', bookingRef: 'KM-7F3D9' }), null],
  ['doc8', 'Return VA902 KIX-SGN.pdf', 'flight', 'return.pdf', 0, ex('flight', { title: 'VIA Air e-ticket', dates: ['2027-02-15'], times: ['14:20', '18:10'], bookingRef: 'QX7M2K', transportNo: 'VA902', from: 'KIX', to: 'SGN' }), ['activity', 'a22']],
]

const DEST = [
  { id: 'd_inari', name: 'Fushimi Inari Taisha', city: 'Kyoto', kind: 'Shrine', lat: 34.9671, lon: 135.7727, photos: ['/photos/inari-fox.webp', '/photos/torii.webp', '/photos/kyoto-street.webp'],
    intro: 'A historic Shinto shrine famed for its thousands of vermilion torii gates winding up Mount Inari.', history: 'Head shrine of Inari, kami of rice and prosperity. The gates along the trail were donated by businesses and individuals, whose names are written on the back of each one.',
    website: 'https://inari.jp/en/', address: '68 Fukakusa Yabunouchicho, Fushimi Ward, Kyoto', transport: 'From Kyoto Station: JR Nara Line to Inari (≈ 5 min), then a short walk to the main gate.',
    facts: [['hours', '24 hours (grounds)'], ['admission', 'Free'], ['duration', '≈ 1.5 – 2.5 h'], ['elevation', 'up to 233 m']],
    tips: ['Go early for fewer crowds.', 'Wear comfortable shoes: the trail has many steps.'], etiquette: ['Be respectful at the shrine.', 'Keep voices low.', 'Bow once before passing the main gate.'], avoid: ['Do not eat or drink on the shrine grounds.', 'Do not climb or lean on the gates.'], special: ['Walk past Yotsutsuji crossing at dusk for the city lights.'], photoSpots: ['The Senbon Torii (tunnel of gates).', 'The upper viewpoints overlooking Kyoto.'] },
  { id: 'd_gion', name: 'Gion District', city: 'Kyoto', kind: 'Historic quarter', lat: 35.0037, lon: 135.7751, photos: ['/photos/kyoto-street.webp', '/photos/yasaka.webp', '/photos/lanterns.webp'],
    intro: 'Kyoto’s best-known geisha quarter: wooden machiya houses, teahouses and lantern-lit lanes.', history: 'Gion grew up in the Middle Ages to serve visitors to Yasaka Shrine.', website: null, address: 'Gionmachi, Higashiyama Ward, Kyoto', transport: 'Keihan Line to Gion-Shijō Station.',
    facts: [['hours', 'Streets open at all hours'], ['admission', 'Free']], tips: ['Come at dusk, when the lanterns are lit.'], etiquette: ['Never stop or touch geiko and maiko.'], avoid: ['Photography is not allowed on some private lanes. Look for signs.'], special: ['Tea ceremony in a machiya house.'], photoSpots: ['Hanamikōji Street', 'Shirakawa canal'] },
  { id: 'd_kiyomizu', name: 'Kiyomizu-dera', city: 'Kyoto', kind: 'Temple', lat: 34.9949, lon: 135.785, photos: ['/photos/yasaka.webp', '/photos/kyoto-skyline.webp', '/photos/sakura.webp'],
    intro: 'A hillside Buddhist temple known for the wooden stage that looks out over Kyoto.', history: null, website: 'https://www.kiyomizudera.or.jp/en/', address: '1-294 Kiyomizu, Higashiyama Ward, Kyoto', transport: 'City bus to Gojō-zaka, then 10 min on foot uphill.', facts: [], tips: ['The approach is steep. Leave time for the walk.'], etiquette: ['Remove your hat in the main hall.'], avoid: [], special: ['Drink from one of the three Otowa streams.'], photoSpots: ['The stage, from the Okuno-in side.'] },
  { id: 'd_sensoji', name: 'Sensō-ji', city: 'Tokyo', kind: 'Temple', lat: 35.7148, lon: 139.7967, photos: ['/photos/asakusa.webp'], intro: 'Tokyo’s oldest temple, entered through the great red lantern of Kaminarimon.', history: null, website: 'https://www.senso-ji.jp/english/', address: '2-3-1 Asakusa, Taitō, Tokyo', transport: 'Ginza Line to Asakusa.', facts: [], tips: [], etiquette: [], avoid: [], special: [], photoSpots: [] },
]

const EXP: [string, number, string, string, string, string][] = [
  ['IC card (charge)', 3000, 'transport', '2027-02-10', 'Tokyo', 'cash'], ['Ramen (Shinjuku)', 1480, 'food', '2027-02-09', 'Shinjuku', 'cash'], ['Hotel Asakusa Garden (3 nights)', 30000, 'hotel', '2027-02-08', 'Tokyo', 'card'],
  ['Shinkansen Tokyo → Kyoto', 14170, 'transport', '2027-02-10', 'Tokyo Station', 'card'], ['Dinner in Asakusa', 4200, 'food', '2027-02-08', 'Asakusa', 'card'], ['Tenugui & incense', 5600, 'shopping', '2027-02-09', 'Harajuku', 'card'], ['Museum shop', 2100, 'shopping', '2027-02-10', 'Ueno', 'cash'],
]

export function demoSeed(): Op[] {
  const t = trip(DEMO_TRIP, { title: 'Japan 2027', cover: '/photos/fuji.webp', startDate: '2027-02-08', endDate: '2027-02-15', cities: CITIES, budget: 120000, readiness: 64 })
  const others = [
    trip('demo-taiwan', { title: 'Taiwan 2027', cover: '/photos/taipei.webp', startDate: '2027-04-12', endDate: '2027-04-18', timeZone: 'Asia/Taipei', currency: 'TWD', cities: [{ name: 'Taipei', country: 'TW', lat: 25.033, lon: 121.5654 }] }),
    trip('demo-japan-2024', { title: 'Japan 2024', cover: '/photos/lanterns.webp', startDate: '2024-03-03', endDate: '2024-03-10', cities: [{ name: 'Kyoto', country: 'JP', lat: 35.0116, lon: 135.7681 }], status: 'archived' }),
    trip('demo-japan-2019', { title: 'Japan 2019', cover: '/photos/autumn.webp', startDate: '2019-11-18', endDate: '2019-11-25', cities: [{ name: 'Nikko', country: 'JP', lat: 36.7199, lon: 139.6982 }], status: 'archived' }),
  ]
  const ops: Op[] = [t, ...others].map((x) => ({ kind: 'set', coll: 'trips', tripId: x.id, id: x.id, data: x as unknown as Record<string, unknown> }))
  const put = (coll: Coll, id: string, f: object) => ops.push({ kind: 'set', coll, tripId: DEMO_TRIP, id, data: { ...complete(coll, f as never, t), id, ownerId: OWNER, tripId: DEMO_TRIP, createdAt: DEMO_NOW, updatedAt: DEMO_NOW } })
  for (const [id, date, startTime, endTime, title, type, city, more] of ACTS) put('itineraryActivities', id, { date, startTime, endTime: endTime || null, title, type, city, reminderMin: 30, ...more })
  for (const [id, title, category, deadline, done, priority, estimateMin] of PREP) put('preparationTasks', id, { title, category, deadline, done, priority, estimateMin })
  PACK.forEach(([name, quantity, category, bag, packed], i) => put('packingItems', `k${i}`, { name, quantity, category, bag, packed, prepared: packed }))
  for (const [id, name, category, file, size, extracted, link] of DOCS) {
    put('documents', id, { name, category, mimeType: 'application/pdf', size, extracted, demoPath: `/demo/${file}`, upload: 'stored' })
    if (link) put('documentLinks', `l_${id}`, { documentId: id, targetType: link[0], targetId: link[1], score: 0.97, origin: 'confirmed' })
  }
  for (const d of DEST) put('destinations', d.id, { ...d, facts: d.facts.map(([key, value]) => ({ key, value, sourceUrl: d.website, sourceTitle: d.website ? 'Official website' : null, checkedAt: DEMO_NOW })), sources: d.website ? [{ title: 'Official website', url: d.website }] : [], enrichedAt: DEMO_NOW })
  EXP.forEach(([title, amount, category, date, location, method], i) => put('expenses', `e${i}`, { title, amount, category, date, location, method, currency: 'JPY', rate: 1, rateDate: date }))
  const ret: [string, string, boolean][] = [['flight', 'Confirm flight time', true], ['checkin', 'Online check-in', false], ['checkout', 'Hotel check-out (by 10:00)', false], ['transfer', 'Airport transfer booked', true], ['passport', 'Passport in hand luggage', false], ['boarding', 'Boarding passes saved', false], ['baggage', 'Baggage under 23 kg', false], ['pack', 'Pack luggage', false], ['leftbehind', 'Check room, safe and bathroom', false], ['payments', 'Settle hotel extras', true]]
  ret.forEach(([key, title, done], i) => put('returnTasks', `r${i}`, { key, title, done, order: i }))
  put('emergencyInfo', 'em1', { kind: 'local', label: 'Police', value: '110', sourceUrl: 'https://www.japan.travel/en/plan/emergencies/', sourceTitle: 'Japan National Tourism Organization' })
  put('emergencyInfo', 'em2', { kind: 'local', label: 'Ambulance & fire', value: '119', sourceUrl: 'https://www.japan.travel/en/plan/emergencies/', sourceTitle: 'Japan National Tourism Organization' })
  put('emergencyInfo', 'em3', { kind: 'hotel', label: 'Kyoto Machiya Inn', value: '+81 00 0000 0000', detail: 'Shimogyō Ward, Kyoto (fictional)' })
  put('emergencyInfo', 'em4', { kind: 'phrase', label: 'Please help me', value: '助けてください', detail: 'Tasukete kudasai' })
  put('emergencyInfo', 'em5', { kind: 'phrase', label: 'Where is the hospital?', value: '病院はどこですか', detail: 'Byōin wa doko desu ka' })
  put('travelJournal', 'j1', { date: '2027-02-08', title: 'First evening in Asakusa', text: 'The lantern is bigger than any photograph suggests. Incense, cold air, the sound of shutters coming down along Nakamise.', place: 'Asakusa, Tokyo', photos: ['/photos/asakusa.webp', '/photos/lanterns.webp', '/photos/buddha.webp'] })
  put('travelJournal', 'j2', { date: '2027-02-11', title: 'Ten thousand gates', text: 'We had the upper path to ourselves by nine.', place: 'Fushimi, Kyoto', photos: ['/photos/torii.webp', '/photos/inari-fox.webp', '/photos/kyoto-street.webp'] })
  put('travelJournal', 'j3', { date: '2027-02-13', title: 'The deer bow back', text: null, place: 'Nara', photos: ['/photos/nara.webp', '/photos/sakura.webp', '/photos/yasaka.webp'] })
  return ops
}

export const DEMO_CALENDARS: CalendarPref[] = [
  { id: 'work', name: 'Teaching schedule', role: 'busy' }, { id: 'exam', name: 'Exam invigilation', role: 'busy' }, { id: 'travel', name: 'Travel', role: 'travel' }, { id: 'hol', name: 'Holidays in Vietnam', role: 'info' }, { id: 'sport', name: 'Football League', role: 'ignore' },
]

export function demoEvents(): CalEvent[] {
  const out: CalEvent[] = []
  let n = 0
  const timed = (calendarId: string, title: string, date: string, a: string, b: string, o: Partial<CalEvent> = {}, tz = HCM) => out.push({ id: `ev${n++}`, calendarId, title, start: toInstant(date, a, tz), end: toInstant(date, b, tz), allDay: false, startDate: null, endDate: null, location: null, description: null, transparent: false, fromGmail: false, ...o })
  const whole = (calendarId: string, title: string, a: string, b: string) => out.push({ id: `ev${n++}`, calendarId, title, start: toInstant(a, '00:00', HCM), end: toInstant(b, '00:00', HCM) + 864e5, allDay: true, startDate: a, endDate: b, location: null, description: null, transparent: false, fromGmail: false })
  for (let w = 0; w < 26; w++) {
    const d = (k: number) => new Date(Date.UTC(2027, 0, 4 + w * 7 + k)).toISOString().slice(0, 10)
    const tet = d(0) >= '2027-01-25' && d(0) < '2027-02-15'
    if (w < 21 && !tet) {
      timed('work', 'Grammar 1 · Group A', d(0), '07:30', '10:15'); timed('work', 'Phonetics', d(1), '08:00', '10:30'); timed('work', 'Academic writing', d(2), '14:00', '16:30'); timed('work', 'Teaching practice', d(3), '08:00', '11:00')
    }
    if (w < 21 && (!tet || d(5) === '2027-02-13')) timed('work', 'Saturday seminar', d(5), '18:00', '20:00')
  }
  timed('work', 'Department meeting (OFF)', '2027-02-09', '09:00', '11:00')
  timed('work', 'Grammar 1 · Group B', '2027-02-16', '07:30', '10:15')
  timed('exam', 'Invigilation: Grammar', '2027-01-06', '07:30', '09:30'); timed('exam', 'Invigilation: Phonetics', '2027-01-13', '07:30', '09:30')
  whole('hol', 'Nghỉ Tết', '2027-01-30', '2027-02-14'); whole('hol', 'Reunification & Labour Day holiday', '2027-04-30', '2027-05-03')
  whole('travel', 'Du lịch Đà Lạt', '2027-06-18', '2027-06-21')
  timed('travel', 'Tea ceremony in Gion', '2027-02-12', '16:30', '17:30', { location: 'Gion, Kyoto', fromGmail: true, transparent: true }, TK)
  timed('sport', 'City vs United', '2027-02-10', '22:00', '23:59')
  return out.sort((a, b) => a.start - b.start)
}

/** Sample weather shaped exactly like provider data, labelled as sample wherever it is shown. */
export function demoWeather(city: string, lat: number, lon: number, now: number): WeatherData | null {
  const days: Record<string, [number, number, number, number, number][]> = {
    Tokyo: [[4, 11, 10, 1, 14], [3, 12, 10, 1, 12], [5, 9, 80, 61, 22], [4, 11, 30, 2, 15], [3, 11, 20, 2, 12], [4, 12, 20, 2, 12], [4, 13, 10, 1, 10], [5, 12, 30, 3, 14]],
    Kyoto: [[3, 9, 20, 2, 9], [2, 10, 10, 1, 8], [5, 9, 70, 61, 15], [3, 12, 60, 2, 11], [6, 10, 80, 63, 18], [5, 12, 20, 2, 10], [4, 13, 10, 0, 8], [5, 12, 30, 3, 9]],
    Nara: [[2, 9, 20, 2, 9], [1, 10, 10, 1, 8], [4, 9, 70, 61, 15], [2, 12, 50, 2, 11], [5, 10, 80, 63, 18], [4, 12, 20, 2, 10], [3, 13, 10, 0, 8], [4, 12, 30, 3, 9]],
  }
  const set = days[city]
  if (!set) return null
  const daily: WeatherDay[] = [], hourly: WeatherHour[] = []
  set.forEach(([min, max, rain, code, wind], i) => {
    const date = `2027-02-${String(8 + i).padStart(2, '0')}`
    daily.push({ date, min, max, rain, code, wind })
    for (let h = 0; h < 24; h++) {
      const warm = Math.sin(((h - 8) / 24) * 2 * Math.PI) * 0.5 + 0.5, wet = h >= 14 && h < 18
      const r = rain >= 50 ? (wet ? rain - (h % 2) * 10 : h < 12 ? 20 : 40) : Math.round(rain * 0.8)
      hourly.push({ time: `${date}T${String(h).padStart(2, '0')}:00`, temp: Math.round(min + (max - min) * warm), rain: r, code: r >= 50 ? 61 : code >= 51 ? 3 : code, wind })
    }
  })
  return { place: city, lat, lon, timeZone: TK, fetchedAt: now - 12 * 6e4, provider: 'demo', current: { temp: city === 'Tokyo' ? 8 : 9, feels: 6, code: 2, wind: 11 }, hourly, daily, alerts: [], climate: null }
}

/** Scripted assistant for demo mode, so the review flow can be tried without a Gemini key. */
export function demoReply(q: string, lang: 'en' | 'vi', acts: Activity[], date: string): { reply: string; proposals: Proposal[] } {
  const vi = lang === 'vi'
  if (/rain|mưa|indoor|trong nhà|weather|thời tiết/i.test(q)) {
    const outdoor = acts.filter((a) => a.date === date && a.outdoor && a.status === 'planned' && (a.startTime ?? '') >= '13:00')
    const a = outdoor[0] ?? acts.find((x) => x.id === 'a07')
    return {
      reply: vi ? 'Chiều nay có khả năng mưa từ 14:00 đến 18:00. Tôi đề xuất đổi một hoạt động ngoài trời sang bảo tàng trong nhà. Lịch trình chỉ thay đổi khi bạn xác nhận.' : 'Rain is likely from 14:00 to 18:00. I suggest swapping one outdoor stop for an indoor museum. Nothing changes until you confirm.',
      proposals: a ? [{ op: 'update', activityId: a.id, fields: a.city === 'Tokyo' ? { title: 'Tokyo National Museum', place: 'Tokyo National Museum', type: 'museum', outdoor: false, durationMin: 150, lat: 35.7189, lon: 139.7766 } : { title: 'Kyoto Railway Museum', place: 'Kyoto Railway Museum', type: 'museum', outdoor: false, durationMin: 120, lat: 34.9874, lon: 135.7421 }, reason: vi ? 'Trong nhà, tránh mưa buổi chiều' : 'Indoors during the wettest hours' }] : [],
    }
  }
  if (/etiquette|phép|văn hóa|cultur|custom/i.test(q)) return { reply: vi ? 'Ở đền: cúi đầu một lần trước cổng, rửa tay ở temizuya, đi sát hai bên lối vào. Trên tàu: giữ im lặng, không nghe điện thoại.' : 'At shrines: bow once before the gate, rinse your hands at the temizuya, and keep to the sides of the path. On trains: stay quiet and take calls later.', proposals: [] }
  return { reply: vi ? 'Đây là trợ lý mẫu của chế độ demo. Thử hỏi: “Chiều nay mưa, đổi lịch giúp tôi”. Khi kết nối Gemini, trợ lý sẽ trả lời theo chuyến đi thật của bạn.' : 'This is the sample assistant in demo mode. Try “It will rain this afternoon, adjust the plan”. With Gemini connected, answers use your real trip.', proposals: [] }
}
