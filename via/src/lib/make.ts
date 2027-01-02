import type { Activity, Coll, Collections, EmergencyInfo, Expense, PackingItem, PrepTask, Settings, Trip } from './types'
import { addDays, deviceTz } from './time'
import { orderFor } from './plan'

export const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)

/** Language picked before signing in, when there is no profile to keep it in yet. */
const savedLang = () => { try { const l = localStorage.getItem('via-lang'); return l === 'vi' || l === 'en' ? l : null } catch { return null } }
export const chooseLang = (l: 'en' | 'vi') => { localStorage.setItem('via-lang', l); DEFAULT_SETTINGS.lang = l }
export const DEFAULT_SETTINGS: Settings = {
  lang: savedLang() ?? (typeof navigator !== 'undefined' && navigator.language?.startsWith('vi') ? 'vi' : 'en'), homeCity: 'Biên Hòa', homeTimeZone: deviceTz() === 'UTC' ? 'Asia/Ho_Chi_Minh' : deviceTz(), homeAirports: ['SGN', 'LTH'],
  aiConsent: false, aiSensitiveConsent: false, calendarConsentAi: false, calendars: [], syncCalendarId: null, autoSyncCalendar: false, notify: false, notifyEmail: false,
  defaultActivityReminder: 30, workStart: '08:00', workEnd: '21:00', packingTemplates: [], lastTripId: null, dismissed: [],
}

export const blankTrip = (s: Settings, today: string): Omit<Trip, 'id' | 'ownerId' | 'tripId' | 'createdAt' | 'updatedAt'> => ({
  title: '', cover: null, startDate: addDays(today, 30), endDate: addDays(today, 36), timeZone: s.homeTimeZone, homeTimeZone: s.homeTimeZone, currency: 'VND', homeCurrency: 'VND', budget: null,
  cities: [], travellers: [], status: 'active', phaseOverride: null, returnLeadDays: 2, calendarEventId: null,
})

/** Default field values per collection, so no record is ever written half-formed. */
export const DEFAULTS: { [K in Coll]?: Partial<Collections[K]> } = {
  itineraryActivities: { title: '', startTime: null, endTime: null, endDate: null, timeZone: null, city: null, place: null, address: null, lat: null, lon: null, type: 'sight', durationMin: null, transport: null, travelMin: null, bookingRef: null, cost: null, currency: null, notes: null, outdoor: false, status: 'planned', reminderMin: 30 } satisfies Partial<Activity>,
  preparationTasks: { title: '', description: null, category: 'personal', deadline: null, priority: 'normal', done: false, reminderDays: null, estimateMin: null } satisfies Partial<PrepTask>,
  packingItems: { name: '', quantity: 1, category: 'other', bag: 'carryon', traveller: null, prepared: false, packed: false, notes: null } satisfies Partial<PackingItem>,
  expenses: { title: '', amount: 0, category: 'misc', location: null, method: 'card', estimated: false, rate: null, rateDate: null } satisfies Partial<Expense>,
  returnTasks: { title: '', key: null, done: false, due: null, notes: null, order: 99 },
  bookings: { title: '', type: 'other', reference: null, date: null, time: null, provider: null, status: 'confirmed', activityId: null, notes: null },
  emergencyInfo: { kind: 'personal', label: '', value: '', detail: null, sourceUrl: null, sourceTitle: null, offline: true } satisfies Partial<EmergencyInfo>,
  travelJournal: { title: '', text: null, place: null, photos: [] },
  destinations: { city: null, kind: null, photos: [], intro: null, history: null, website: null, address: null, lat: null, lon: null, transport: null, facts: [], tips: [], etiquette: [], avoid: [], special: [], photoSpots: [], sources: [], enrichedAt: null, aiWritten: false, bookmarked: false },
  reminders: { status: 'scheduled', email: false },
  documents: { sensitive: false, driveFileId: null, upload: 'device', extracted: null },
}

export function complete<K extends Coll>(coll: K, fields: Partial<Collections[K]>, trip: Trip): Partial<Collections[K]> {
  const out = { ...DEFAULTS[coll], ...fields } as Record<string, unknown>
  if (coll === 'itineraryActivities') out.order = out.order ?? orderFor(out.startTime as string | null)
  if (coll === 'expenses') out.currency = out.currency || trip.currency
  return out as Partial<Collections[K]>
}
