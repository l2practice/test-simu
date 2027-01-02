import type { CalEvent, Extracted, Proposal } from './types'
import type { Workbook } from './importer'

export const gasUrl = import.meta.env.VITE_GAS_URL ?? ''
export const liveConfigured = !!(import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID)

export class GasError extends Error { constructor(public code: string, message: string) { super(message) } }

/**
 * Calls the Apps Script backend. The body is sent as text/plain on purpose: Apps Script cannot answer
 * a CORS preflight, and a "simple" request never triggers one. The ID token travels in the body.
 */
export async function gas<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (!gasUrl) throw new GasError('unconfigured', 'VITE_GAS_URL is not set')
  if (!navigator.onLine) throw new GasError('offline', 'No connection')
  const { idToken } = await import('./firebase')
  let r: Response
  try {
    r = await fetch(gasUrl, { method: 'POST', body: JSON.stringify({ ...payload, action, idToken: await idToken() }), redirect: 'follow' })
  } catch { throw new GasError('network', 'Could not reach the VIA backend') }
  const text = await r.text()
  let j: { ok: boolean; data?: T; code?: string; error?: string }
  try { j = JSON.parse(text) } catch { throw new GasError('backend', 'The backend did not return JSON. Check that the web app is deployed to "Anyone".') }
  if (!j.ok) throw new GasError(j.code ?? 'backend', j.error ?? 'Backend error')
  return j.data as T
}

export interface RawCalendar { id: string; name: string; primary: boolean; writable: boolean }
export const api = {
  ping: () => gas<{ email: string; owner: boolean; features: Record<string, boolean> }>('ping'),
  calendars: () => gas<RawCalendar[]>('calendar.list'),
  events: (ids: string[], from: string, to: string) => gas<CalEvent[]>('calendar.events', { ids, from, to }),
  pushEvents: (calendarId: string, events: unknown[], remove: string[]) => gas<{ viaId: string; eventId: string; hash: string }[]>('calendar.push', { calendarId, events, remove }),
  sheet: (id: string) => gas<Workbook>('sheets.read', { id }),
  sheetTemplate: () => gas<{ url: string }>('sheets.template'),
  exportExpenses: (title: string, rows: unknown[][]) => gas<{ url: string }>('sheets.export', { title, rows }),
  upload: (p: { tripId: string; docId: string; name: string; mimeType: string; base64: string }) => gas<{ fileId: string }>('drive.upload', p),
  download: (fileId: string) => gas<{ base64: string; mimeType: string }>('drive.get', { fileId }),
  removeFile: (fileId: string) => gas<null>('drive.remove', { fileId }),
  renameFile: (fileId: string, name: string) => gas<null>('drive.rename', { fileId, name }),
  driveSearch: (q: string) => gas<{ id: string; name: string; mimeType: string; size: number; modified: number }[]>('drive.search', { q }),
  driveImport: (fileId: string, tripId: string, docId: string) => gas<{ fileId: string; name: string; mimeType: string; size: number; base64: string }>('drive.import', { fileId, tripId, docId }),
  chat: (p: { messages: { role: string; text: string }[]; context: unknown; lang: string }) => gas<{ reply: string; proposals: Proposal[] }>('ai.chat', p),
  extract: (p: { text?: string; base64?: string; mimeType?: string; fileName: string; consent: true; sensitive: boolean }) => gas<Extracted>('ai.extract', p),
  guide: (p: { name: string; city: string | null; lang: string }) => gas<Record<string, unknown>>('ai.guide', p),
  weather: (lat: number, lon: number) => gas<Record<string, unknown>>('weather.get', { lat, lon }),
  wipe: () => gas<null>('account.wipe', { confirm: 'DELETE' }),
}
