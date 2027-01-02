import { ACTIVITY_TYPES, BAGS, EXPENSE_CATEGORIES, PACK_CATEGORIES, PREP_CATEGORIES, type Trip } from '../lib/types'
import { dyn, type TFn } from '../lib/i18n'
import type { FieldDef } from './kit'

const opts = (t: TFn, prefix: string, list: readonly string[]): [string, string][] => list.map((x) => [x, dyn(t, prefix, x)])
const people = (t: TFn, trip: Trip): [string, string][] => [['', t('pack.anyone')], ...trip.travellers.map((x): [string, string] => [x, x])]
export const CURRENCIES = ['VND', 'JPY', 'USD', 'EUR', 'KRW', 'TWD', 'THB', 'SGD', 'CNY', 'HKD', 'MYR', 'IDR', 'GBP', 'AUD', 'CHF']
const curOpts = (trip: Trip): [string, string][] => [...new Set([trip.currency, trip.homeCurrency, ...CURRENCIES])].map((c) => [c, c])

export const activityFields = (t: TFn, trip: Trip): FieldDef[] => [
  { name: 'title', label: t('f.title'), required: true },
  { name: 'type', label: t('f.type'), type: 'select', options: opts(t, 'act', ACTIVITY_TYPES), half: true },
  { name: 'date', label: t('f.date'), type: 'date', required: true, half: true },
  { name: 'startTime', label: t('f.start'), type: 'time', half: true },
  { name: 'endTime', label: t('f.end'), type: 'time', half: true },
  { name: 'endDate', label: t('f.checkout'), type: 'date', show: (v) => v.type === 'hotel' },
  { name: 'city', label: t('f.city'), half: true },
  { name: 'place', label: t('f.place'), half: true },
  { name: 'address', label: t('f.address') },
  { name: 'bookingRef', label: t('f.ref'), half: true },
  { name: 'transport', label: t('f.transport'), half: true },
  { name: 'durationMin', label: t('f.duration'), type: 'number', min: 0, half: true },
  { name: 'travelMin', label: t('f.travel'), type: 'number', min: 0, half: true },
  { name: 'cost', label: t('f.cost'), type: 'number', min: 0, half: true },
  { name: 'currency', label: t('f.currency'), type: 'select', options: curOpts(trip), half: true },
  { name: 'reminderMin', label: t('f.reminder'), type: 'select', options: [['', t('rem.none')], ['0', t('rem.atTime')], ['15', t('ui.min', { n: 15 })], ['30', t('ui.min', { n: 30 })], ['60', t('ui.h', { n: 1 })], ['120', t('ui.h', { n: 2 })], ['1440', t('rem.dayBefore')]] },
  { name: 'timeZone', label: t('f.tz'), hint: t('f.tzHint', { tz: trip.timeZone }) },
  { name: 'lat', label: t('f.lat'), type: 'number', half: true },
  { name: 'lon', label: t('f.lon'), type: 'number', half: true },
  { name: 'outdoor', label: t('f.outdoor'), type: 'switch' },
  { name: 'notes', label: t('f.notes'), type: 'textarea' },
]
export const prepFields = (t: TFn): FieldDef[] => [
  { name: 'title', label: t('f.title'), required: true },
  { name: 'description', label: t('f.description'), type: 'textarea' },
  { name: 'category', label: t('f.category'), type: 'select', options: opts(t, 'prep', PREP_CATEGORIES), half: true },
  { name: 'priority', label: t('f.priority'), type: 'select', options: opts(t, 'prio', ['low', 'normal', 'high']), half: true },
  { name: 'deadline', label: t('f.deadline'), type: 'date', half: true },
  { name: 'estimateMin', label: t('f.estimate'), type: 'number', min: 5, half: true, hint: t('f.estimateHint') },
  { name: 'reminderDays', label: t('f.remindDays'), type: 'number', min: 0 },
]
export const packFields = (t: TFn, trip: Trip): FieldDef[] => [
  { name: 'name', label: t('f.item'), required: true },
  { name: 'quantity', label: t('f.qty'), type: 'number', min: 1, half: true },
  { name: 'category', label: t('f.category'), type: 'select', options: opts(t, 'pack', PACK_CATEGORIES), half: true },
  { name: 'bag', label: t('f.bag'), type: 'select', options: opts(t, 'bag', BAGS), half: true },
  { name: 'traveller', label: t('f.traveller'), type: 'select', options: people(t, trip), half: true },
  { name: 'prepared', label: t('f.prepared'), type: 'switch' },
  { name: 'notes', label: t('f.notes'), type: 'textarea' },
]
export const expenseFields = (t: TFn, trip: Trip): FieldDef[] => [
  { name: 'title', label: t('f.what'), required: true },
  { name: 'amount', label: t('f.amount'), type: 'number', min: 0, required: true, half: true },
  { name: 'currency', label: t('f.currency'), type: 'select', options: curOpts(trip), half: true },
  { name: 'category', label: t('f.category'), type: 'select', options: opts(t, 'exp', EXPENSE_CATEGORIES), half: true },
  { name: 'date', label: t('f.date'), type: 'date', required: true, half: true },
  { name: 'method', label: t('f.method'), type: 'select', options: opts(t, 'method', ['cash', 'card', 'transit', 'other']), half: true },
  { name: 'location', label: t('f.location'), half: true },
  { name: 'estimated', label: t('f.estimated'), type: 'switch' },
]
export const num = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v))
