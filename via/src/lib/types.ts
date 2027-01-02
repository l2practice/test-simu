/** Every record VIA stores. Times of day are wall-clock strings in the record's own time zone;
 *  created/updated stamps are epoch milliseconds. Empty fields are null, never undefined. */
export interface Base {
  id: string
  ownerId: string
  tripId: string
  createdAt: number
  updatedAt: number
  /** Present on records created by a Sheets import: what the sheet said last time. */
  importMeta?: { sourceId: string; rowKey: string; version: number; snapshot: Record<string, unknown> } | null
}

export type Phase = 'before' | 'during' | 'return' | 'after'

export interface City { name: string; country?: string; lat?: number | null; lon?: number | null; from?: string | null; to?: string | null }

export interface Trip extends Base {
  title: string
  cover: string | null
  startDate: string
  endDate: string
  timeZone: string
  homeTimeZone: string
  currency: string
  homeCurrency: string
  budget: number | null
  cities: City[]
  travellers: string[]
  status: 'active' | 'archived'
  phaseOverride: Phase | null
  returnLeadDays: number
  readiness?: number
  calendarEventId?: string | null
}

export const ACTIVITY_TYPES = ['sight', 'food', 'flight', 'train', 'transfer', 'hotel', 'museum', 'shopping', 'walk', 'other'] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]

export interface Activity extends Base {
  title: string
  date: string
  startTime: string | null
  endTime: string | null
  /** Hotels only: check-out date. */
  endDate: string | null
  timeZone: string | null
  city: string | null
  place: string | null
  address: string | null
  lat: number | null
  lon: number | null
  type: ActivityType
  durationMin: number | null
  transport: string | null
  travelMin: number | null
  bookingRef: string | null
  cost: number | null
  currency: string | null
  notes: string | null
  outdoor: boolean
  status: 'planned' | 'done' | 'skipped'
  order: number
  reminderMin: number | null
  destinationId?: string | null
  calendarEventId?: string | null
  calendarId?: string | null
  /** Hash of what was last pushed to Google Calendar, to push only real changes. */
  calendarHash?: string | null
}

export const PREP_CATEGORIES = ['documents', 'flights', 'accommodation', 'transport', 'insurance', 'finance', 'internet', 'apps', 'reservations', 'personal'] as const
export interface PrepTask extends Base {
  title: string
  description: string | null
  category: (typeof PREP_CATEGORIES)[number]
  deadline: string | null
  priority: 'low' | 'normal' | 'high'
  done: boolean
  reminderDays: number | null
  estimateMin?: number | null
  /** Calendar block the traveller accepted for doing this task. */
  blockedAt?: string | null
}

export const PACK_CATEGORIES = ['essentials', 'clothes', 'toiletries', 'electronics', 'documents', 'medication', 'accessories', 'other'] as const
export const BAGS = ['carryon', 'checked', 'personal'] as const
export interface PackingItem extends Base {
  name: string
  quantity: number
  category: (typeof PACK_CATEGORIES)[number]
  bag: (typeof BAGS)[number]
  traveller: string | null
  prepared: boolean
  packed: boolean
  notes: string | null
}

export const DOC_CATEGORIES = ['passport', 'visa', 'flight', 'boarding', 'train', 'hotel', 'restaurant', 'attraction', 'insurance', 'other'] as const
export type DocCategory = (typeof DOC_CATEGORIES)[number]
export const SENSITIVE: DocCategory[] = ['passport', 'visa']

export interface Extracted {
  docType: DocCategory
  title: string | null
  dates: string[]
  times: string[]
  venue: string | null
  bookingRef: string | null
  transportNo: string | null
  from: string | null
  to: string | null
  source: 'text' | 'gemini' | 'manual'
}

export interface TravelDoc extends Base {
  name: string
  category: DocCategory
  mimeType: string
  size: number
  sensitive: boolean
  driveFileId: string | null
  /** queued: on this device only, waiting for a connection. */
  upload: 'queued' | 'stored' | 'failed' | 'device'
  extracted: Extracted | null
  /** Public path for bundled demo documents. */
  demoPath?: string | null
  expires?: string | null
}

export type LinkTarget = 'activity' | 'prep' | 'return' | 'expense'
export interface DocLink extends Base {
  documentId: string
  targetType: LinkTarget
  targetId: string
  score: number | null
  origin: 'auto' | 'confirmed' | 'manual'
}

export const EXPENSE_CATEGORIES = ['flights', 'hotel', 'food', 'transport', 'shopping', 'attractions', 'misc'] as const
export interface Expense extends Base {
  title: string
  amount: number
  currency: string
  category: (typeof EXPENSE_CATEGORIES)[number]
  date: string
  location: string | null
  method: 'cash' | 'card' | 'transit' | 'other'
  estimated: boolean
  /** Rate to the trip currency on the day it was entered, with where it came from. */
  rate: number | null
  rateDate: string | null
}

export interface ReturnTask extends Base { title: string; key: string | null; done: boolean; due: string | null; notes: string | null; order: number }

export interface Booking extends Base {
  title: string
  type: DocCategory
  reference: string | null
  date: string | null
  time: string | null
  provider: string | null
  status: 'confirmed' | 'pending' | 'cancelled'
  activityId: string | null
  notes: string | null
}

export interface Fact { key: string; value: string; sourceUrl: string | null; sourceTitle: string | null; checkedAt: number }
export interface Destination extends Base {
  name: string
  city: string | null
  kind: string | null
  photos: string[]
  intro: string | null
  history: string | null
  website: string | null
  address: string | null
  lat: number | null
  lon: number | null
  transport: string | null
  facts: Fact[]
  tips: string[]
  etiquette: string[]
  avoid: string[]
  special: string[]
  photoSpots: string[]
  sources: { title: string; url: string }[]
  enrichedAt: number | null
  aiWritten: boolean
  bookmarked: boolean
}

export interface Reminder extends Base {
  fireAt: number
  title: string
  body: string
  sourceType: 'trip' | 'activity' | 'prep' | 'return' | 'weather'
  sourceId: string
  status: 'scheduled' | 'sent' | 'cancelled'
  email: boolean
  url: string
}

export interface JournalEntry extends Base { date: string; title: string; text: string | null; place: string | null; photos: string[] }
export interface EmergencyInfo extends Base {
  kind: 'local' | 'embassy' | 'hotel' | 'insurance' | 'personal' | 'phrase'
  label: string
  value: string
  detail: string | null
  sourceUrl: string | null
  sourceTitle: string | null
  offline: boolean
}
export interface ImportRun extends Base { sourceId: string; title: string; version: number; added: number; updated: number; conflicts: number }
export interface AiMessage extends Base { role: 'user' | 'assistant'; text: string; proposals: Proposal[] | null; applied: boolean; demo?: boolean }
export interface WeatherRecord extends Base { data: WeatherData }

export interface Proposal {
  op: 'add' | 'update' | 'remove'
  activityId: string | null
  fields: Partial<Activity>
  reason: string
}

export interface WeatherHour { time: string; temp: number; rain: number; code: number; wind: number }
export interface WeatherDay { date: string; min: number; max: number; rain: number; code: number; wind: number }
export interface WeatherData {
  place: string
  lat: number
  lon: number
  timeZone: string
  fetchedAt: number
  provider: string
  current: { temp: number; feels: number; code: number; wind: number } | null
  hourly: WeatherHour[]
  daily: WeatherDay[]
  alerts: { title: string; body: string; source: string }[]
  /** Same dates one year earlier. Shown only when the trip is beyond the forecast horizon. */
  climate: { from: string; to: string; min: number; max: number; wetDays: number; days: number } | null
}

export interface Collections {
  itineraryActivities: Activity
  destinations: Destination
  preparationTasks: PrepTask
  packingItems: PackingItem
  bookings: Booking
  documents: TravelDoc
  documentLinks: DocLink
  expenses: Expense
  reminders: Reminder
  weatherCache: WeatherRecord
  aiConversations: AiMessage
  importHistory: ImportRun
  returnTasks: ReturnTask
  travelJournal: JournalEntry
  emergencyInfo: EmergencyInfo
}
export type Coll = keyof Collections
export const COLLECTIONS: Coll[] = ['itineraryActivities', 'destinations', 'preparationTasks', 'packingItems', 'bookings', 'documents', 'documentLinks', 'expenses', 'reminders', 'weatherCache', 'aiConversations', 'importHistory', 'returnTasks', 'travelJournal', 'emergencyInfo']

export type CalendarRole = 'busy' | 'travel' | 'info' | 'ignore'
export interface CalendarPref { id: string; name: string; role: CalendarRole }
export interface CalEvent {
  id: string
  calendarId: string
  title: string
  /** Epoch ms. For all-day events, midnight in the calendar's zone. */
  start: number
  end: number
  allDay: boolean
  /** Inclusive dates, all-day events only. */
  startDate: string | null
  endDate: string | null
  location: string | null
  description: string | null
  transparent: boolean
  fromGmail: boolean
  /** Set on events VIA wrote itself. */
  viaId?: string | null
  viaTrip?: string | null
}

export interface PackingTemplate { id: string; name: string; items: Pick<PackingItem, 'name' | 'quantity' | 'category' | 'bag'>[] }

export interface Settings {
  lang: 'en' | 'vi'
  homeCity: string
  homeTimeZone: string
  homeAirports: string[]
  aiConsent: boolean
  aiSensitiveConsent: boolean
  calendarConsentAi: boolean
  calendars: CalendarPref[]
  syncCalendarId: string | null
  autoSyncCalendar: boolean
  notify: boolean
  notifyEmail: boolean
  defaultActivityReminder: number
  workStart: string
  workEnd: string
  packingTemplates: PackingTemplate[]
  lastTripId: string | null
  dismissed: string[]
}
