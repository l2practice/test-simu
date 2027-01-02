import type { Activity, Expense, PackingItem, PrepTask, Reminder, ReturnTask, Settings, Trip } from './types'
import { activityStart, activityTz } from './phase'
import { addDays, toInstant } from './time'
import type { TFn } from './i18n'

export type Wanted = Pick<Reminder, 'id' | 'fireAt' | 'title' | 'body' | 'sourceType' | 'sourceId' | 'email' | 'url'>

/** Everything that should fire for this trip, derived from its current state. Stable ids make rescheduling a plain diff. */
export function wantedReminders(trip: Trip, d: { activities: Activity[]; prep: PrepTask[]; packing: PackingItem[]; ret: ReturnTask[]; expenses?: Expense[] }, s: Settings, t: TFn, now: number): Wanted[] {
  const out: Wanted[] = []
  const add = (id: string, fireAt: number, title: string, body: string, sourceType: Reminder['sourceType'], sourceId: string, url: string, email = false) => {
    if (fireAt > now) out.push({ id, fireAt, title, body, sourceType, sourceId, url, email: email && s.notifyEmail })
  }
  const home = trip.homeTimeZone
  const at = (date: string, time: string, tz = home) => toInstant(date, time, tz)
  for (const n of [7, 1]) add(`dep_${n}`, at(addDays(trip.startDate, -n), '09:00'), trip.title, t('rem.departure', { n }), 'trip', trip.id, '/', true)
  if (d.packing.some((p) => !p.packed)) add('pack', at(addDays(trip.startDate, -2), '19:00'), t('rem.packTitle'), t('rem.packBody', { n: d.packing.filter((p) => !p.packed).length }), 'trip', trip.id, '/checklist?tab=packing')
  for (const p of d.prep) {
    if (p.done || !p.deadline) continue
    const lead = p.reminderDays ?? (p.category === 'documents' ? 7 : 1)
    add(`prep_${p.id}`, at(addDays(p.deadline, -lead), '09:00'), p.title, t('rem.deadline', { date: p.deadline }), 'prep', p.id, '/checklist', p.category === 'documents' || p.priority === 'high')
    if (lead > 0) add(`prepday_${p.id}`, at(p.deadline, '08:00'), p.title, t('rem.today'), 'prep', p.id, '/checklist', p.priority === 'high')
  }
  for (const a of d.activities) {
    if (a.status !== 'planned') continue
    const start = activityStart(a, trip), url = `/activity/${a.id}`
    if (start && a.reminderMin !== null) add(`act_${a.id}`, start - a.reminderMin * 6e4, a.title, t('rem.activity', { time: a.startTime!, place: a.place ?? a.city ?? '' }), 'activity', a.id, url)
    if (start && a.type === 'flight') {
      add(`chk_${a.id}`, start - 24 * 36e5, t('rem.checkin'), a.title, 'activity', a.id, url, true)
      add(`air_${a.id}`, start - 4 * 36e5, t('rem.airport'), `${a.title} · ${a.startTime}`, 'activity', a.id, url)
    }
    if (a.type === 'hotel' && a.endDate) add(`out_${a.id}`, at(a.endDate, '08:00', activityTz(a, trip)), t('rem.checkout'), a.title, 'activity', a.id, url)
  }
  if (d.ret.some((r) => !r.done)) add('ret', at(addDays(trip.endDate, -1), '18:00', trip.timeZone), t('rem.returnTitle'), t('rem.returnBody', { n: d.ret.filter((r) => !r.done).length }), 'return', trip.id, '/')
  return out
}

/** Smallest set of writes that turns the stored reminders into the wanted ones. */
export function diffReminders(wanted: Wanted[], stored: Reminder[], now: number) {
  const have = new Map(stored.map((r) => [r.id, r]))
  const put = wanted.filter((w) => {
    const h = have.get(w.id)
    return !h || h.fireAt !== w.fireAt || h.title !== w.title || h.body !== w.body || h.email !== w.email || h.status === 'cancelled'
  })
  const ids = new Set(wanted.map((w) => w.id))
  const cancel = stored.filter((r) => r.status === 'scheduled' && r.fireAt > now && !ids.has(r.id) && r.sourceType !== 'weather').map((r) => r.id)
  return { put, cancel }
}
