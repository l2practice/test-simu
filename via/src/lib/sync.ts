/** Background work: reminders follow the plan, the calendar follows the plan, uploads follow the network. */
import { commit, newRecord, nowFor, opPatch, opSet, realNow, useStore } from './store'
import { diffReminders, wantedReminders } from './reminders'
import { flushUploads } from './docs'
import { pendingPush, pushToCalendar, refreshCalendar, useCal } from './calstore'
import { tFor } from './i18n'
import type { Op } from './repo'

let timer: ReturnType<typeof setTimeout> | null = null

async function reconcile() {
  const s = useStore.getState(), trip = s.trips.find((t) => t.id === s.tripId)
  if (!trip || !s.dataReady || trip.status === 'archived') return
  const now = realNow(), d = s.data
  const want = wantedReminders(trip, { activities: d.itineraryActivities, prep: d.preparationTasks, packing: d.packingItems, ret: d.returnTasks }, s.settings, tFor(s.settings.lang), now)
  const { put, cancel } = diffReminders(want, d.reminders, now)
  const ops: Op[] = [...put.map((w) => opSet('reminders', newRecord('reminders', { ...w, status: 'scheduled' }, trip))), ...cancel.map((id) => opPatch('reminders', id, { status: 'cancelled' }))]
  if (ops.length) await commit(ops)
  if (s.mode === 'live' && s.settings.autoSyncCalendar && s.settings.syncCalendarId && s.online) {
    const p = pendingPush(trip, d.itineraryActivities)
    if (p.upsert.length || p.remove.length) await pushToCalendar(trip, d.itineraryActivities, s.settings.syncCalendarId).catch((e) => console.warn('calendar push', e))
  }
}

/** While VIA is open it raises due reminders itself. Background delivery is the backend's job. */
const raised = new Set<string>()
async function raiseDue() {
  const s = useStore.getState()
  if (!s.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return
  const trip = s.trips.find((t) => t.id === s.tripId)
  if (!trip || trip.phaseOverride) return
  const now = nowFor(trip)
  for (const r of s.data.reminders) {
    if (r.status !== 'scheduled' || r.fireAt > now || now - r.fireAt > 15 * 6e4 || raised.has(r.id + r.fireAt)) continue
    raised.add(r.id + r.fireAt)
    const reg = await navigator.serviceWorker?.getRegistration()
    await reg?.showNotification(r.title, { body: r.body, tag: r.id, icon: '/icon-192.png', data: { url: r.url } })
    await commit([opPatch('reminders', r.id, { status: 'sent' })])
  }
}

export function startSync() {
  const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void reconcile().catch(console.warn), 1500) }
  useCal.subscribe((s, p) => { if (s.mine.length && s.mine !== p.mine) soon() })
  useStore.subscribe((s, p) => {
    if (s.data !== p.data || s.settings !== p.settings || s.trips !== p.trips) soon()
    if ((s.online && !p.online) || (s.dataReady && !p.dataReady)) { void flushUploads(); void refreshCalendar() }
  })
  setInterval(() => void raiseDue(), 30_000)
}
