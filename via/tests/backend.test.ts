/** Runs the real Apps Script files against stand-ins for Google's services. */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { beforeEach, describe, expect, it } from 'vitest'
import { guessMapping, SPECS, specFor } from '../src/lib/importer'

const code = readdirSync('gas').filter((f) => f.endsWith('.gs')).map((f) => readFileSync(`gas/${f}`, 'utf8')).join('\n')
const PDF = Buffer.from('%PDF-1.4 test').toString('base64')
const users: Record<string, object> = {
  owner: { localId: 'U1', email: 'Owner@Example.com', emailVerified: true }, friend: { localId: 'U2', email: 'friend@example.com', emailVerified: true },
  stranger: { localId: 'U3', email: 'stranger@example.com', emailVerified: true }, unverified: { localId: 'U4', email: 'owner@example.com', emailVerified: false },
}
let files: Record<string, any>, events: Record<string, any>, settings: Record<string, any>, geminiReply: any, sent: string[], g: any

beforeEach(() => {
  files = { holiday: { id: 'holiday', name: 'private.pdf', mimeType: 'application/pdf', size: 10 } }; events = { mine: { id: 'mine', summary: 'Dentist', status: 'confirmed' } }; settings = {}; geminiReply = {}; sent = []
  const store = new Map<string, string>(), props: Record<string, string> = { FIREBASE_PROJECT_ID: 'p', FIREBASE_API_KEY: 'k', GEMINI_API_KEY: 'secret-key', ALLOWED_EMAILS: 'friend@example.com' }
  let n = 0
  const http = (status: number, body: unknown) => ({ getResponseCode: () => status, getContentText: () => JSON.stringify(body) })
  g = createContext({
    console: { log() {}, warn() {}, error() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t: string) => ({ setMimeType: () => t }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => store.get(k) ?? null, put: (k: string, v: string) => void store.set(k, v) }) },
    LockService: { getUserLock: () => ({ tryLock: () => true, releaseLock() {} }), getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
    ScriptApp: { getOAuthToken: () => 'oauth', getProjectTriggers: () => [] },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 }, sleep() {}, computeDigest: (_: number, s: string) => createHash('sha256').update(s).digest(), base64EncodeWebSafe: (b: Buffer) => Buffer.from(b).toString('base64url'),
      base64Decode: (s: string) => [...Buffer.from(s, 'base64')].map((b) => (b > 127 ? b - 256 : b)), base64Encode: (b: number[]) => Buffer.from(b.map((x) => x & 0xff)).toString('base64'),
      newBlob: (b: number[], type: string) => ({ b, type }), parseDate: (s: string) => new Date(s.replace(' ', 'T') + ':00Z'), formatDate: (d: Date) => d.toISOString().slice(0, 10),
    },
    UrlFetchApp: { fetch: (url: string, o: any) => {
      sent.push(url)
      if (url.includes('accounts:lookup')) { const u = users[JSON.parse(o.payload).idToken]; return u ? http(200, { users: [u] }) : http(400, {}) }
      if (url.includes('/settings/app')) { const s = settings[url.match(/users\/(\w+)/)![1]]; return s ? http(200, { fields: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { booleanValue: v }])) }) : http(404, {}) }
      if (url.includes('generativelanguage')) return http(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(geminiReply.json) }] }, groundingMetadata: geminiReply.grounding }] })
      throw new Error('unexpected ' + url)
    } },
    DriveApp: { getFileById: (id: string) => ({ getBlob: () => ({ getBytes: () => files[id].b ?? [] }) }) },
    Drive: { Files: {
      get: (id: string) => { if (!files[id]) throw new Error('404'); return files[id] },
      create: (r: any, blob: any) => { const id = `f${n++}`; files[id] = { ...r, id, b: blob?.b, mimeType: blob?.type ?? r.mimeType }; return files[id] },
      update: (r: any, id: string) => Object.assign(files[id], r), remove: (id: string) => void delete files[id],
      list: ({ q }: { q: string }) => ({ files: Object.values(files).filter((f) => f.appProperties && !f.trashed && [...q.matchAll(/key='(\w+)' and value='([^']+)'/g)].every((m) => f.appProperties[m[1]] === m[2])) }),
    } },
    Calendar: { Events: {
      get: (_: string, id: string) => { if (!events[id]) throw new Error('404'); return events[id] },
      insert: (r: any) => { const id = `e${n++}`; return (events[id] = { ...r, id }) }, patch: (r: any, _: string, id: string) => Object.assign(events[id], r), remove: (_: string, id: string) => void delete events[id],
      list: (_: string, o: any) => ({ items: Object.values(events).filter((e: any) => `viaId=${e.extendedProperties?.private.viaId}` === o.privateExtendedProperty) }),
    } },
  })
  runInContext(code, g)
})
const call = (idToken: string | undefined, action: string, p: object = {}) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ ...p, action, idToken }) } }))

describe('Apps Script backend', () => {
  it('refuses missing, forged, unverified and uninvited accounts', () => {
    expect([undefined, 'forged', 'unverified', 'stranger'].map((t) => call(t, 'ping').code)).toEqual(['auth', 'auth', 'auth', 'not_allowed'])
    expect(call('owner', 'ping').data.owner).toBe(true)
  })
  it('keeps the owner’s calendar, sheets and Drive search away from invited users', () => {
    for (const a of ['calendar.list', 'calendar.events', 'calendar.push', 'sheets.read', 'sheets.export', 'drive.search', 'drive.import']) expect(call('friend', a).code).toBe('owner_only')
  })
  it('ignores a user id in the request and inherited property names', () => {
    expect(call('friend', 'ping', { uid: 'U1', email: 'owner@example.com' }).data.email).toBe('friend@example.com')
    expect(call('owner', 'constructor').code).toBe('bad_request')
  })
  it('stores a file once and gives it only to the person it belongs to', () => {
    const up = { tripId: 't', docId: 'd', name: '../ticket.pdf', base64: PDF }, a = call('friend', 'drive.upload', up), b = call('friend', 'drive.upload', up)
    expect(a.data.fileId).toBe(b.data.fileId)
    expect(call('friend', 'drive.get', a.data).data.base64).toBe(PDF)
    expect(call('owner', 'drive.get', a.data).code).toBe('missing')
    expect(call('friend', 'drive.get', { fileId: 'holiday' }).code).toBe('missing')
    expect(files[a.data.fileId].name).not.toContain('/')
  })
  it('checks file types by content', () => expect(call('owner', 'drive.upload', { tripId: 't', docId: 'd', name: 'x.pdf', mimeType: 'application/pdf', base64: Buffer.from('<html>').toString('base64') }).code).toBe('type'))
  it('deletes only the caller’s files on wipe', () => {
    call('friend', 'drive.upload', { tripId: 't', docId: 'd', name: 'a', base64: PDF }); call('owner', 'drive.upload', { tripId: 't', docId: 'd2', name: 'b', base64: PDF })
    call('friend', 'account.wipe', { confirm: 'DELETE' })
    expect(Object.values(files).filter((f) => f.appProperties).map((f) => f.appProperties.viaUid)).toEqual(['U1'])
  })
  it('pushes an activity once and never touches the traveller’s own events', () => {
    const ev = { viaId: 'a1', viaTrip: 't', title: 'Inari', allDay: false, start: '2027-02-11T00:00:00Z', end: '2027-02-11T02:00:00Z', timeZone: 'Asia/Tokyo', reminderMin: 30, hash: 'h' }
    const id = call('owner', 'calendar.push', { calendarId: 'c', events: [ev] }).data[0].eventId
    expect(call('owner', 'calendar.push', { calendarId: 'c', events: [{ ...ev, title: 'Inari early' }] }).data[0].eventId).toBe(id)
    expect(call('owner', 'calendar.push', { calendarId: 'c', events: [{ ...ev, eventId: 'mine' }] }).data[0].eventId).toBe(id)
    call('owner', 'calendar.push', { calendarId: 'c', remove: ['mine', id] })
    expect(Object.keys(events)).toEqual(['mine'])
    expect(events.mine.summary).toBe('Dentist')
  })
  it('sends nothing to Gemini without the consent saved in settings', () => {
    const x = { text: 'Ticket', fileName: 'a.pdf', consent: true }
    expect(call('owner', 'ai.extract', x).code).toBe('consent')
    settings.U1 = { aiConsent: true }
    expect(call('owner', 'ai.extract', { ...x, sensitive: true }).code).toBe('consent')
    expect(sent.some((u) => u.includes('generativelanguage'))).toBe(false)
    geminiReply = { json: { docType: 'train', dates: ['2027-02-11', 'soon'], times: ['08:15', '25:00'] } }
    expect(call('owner', 'ai.extract', x).data).toMatchObject({ dates: ['2027-02-11'], times: ['08:15'] })
  })
  it('gives a fact a source only when the search results support it', () => {
    settings.U1 = { aiConsent: true }
    geminiReply = { json: { website: 'https://fake.example', facts: [{ key: 'hours', value: '9:00–17:00' }, { key: 'admission', value: '600 yen' }] }, grounding: { groundingChunks: [{ web: { uri: 'https://x.test/1', title: 'museum.jp' } }], groundingSupports: [{ segment: { text: 'Open 9:00–17:00 daily' }, groundingChunkIndices: [0] }] } }
    const d = call('owner', 'ai.guide', { name: 'Museum', lang: 'en' }).data
    expect(d.facts.map((f: any) => f.sourceUrl)).toEqual(['https://x.test/1', null])
    expect(d.website).toBeNull()
  })
  it('limits how often costly actions run and hides internal errors', () => {
    expect(Array.from({ length: 6 }, () => call('owner', 'account.wipe', {}).code)).toEqual([...Array(5).fill('bad_request'), 'rate'])
    const r = call('owner', 'weather.get', { lat: 1, lon: 1 })
    expect(r.code).toBe('no_key')
    g.UrlFetchApp.fetch = () => { throw new Error('token secret-key leaked') }
    expect(JSON.stringify(call('fresh', 'ping'))).not.toContain('secret-key')
  })
  it('makes a template the importer understands', () => {
    expect(Object.keys(g.TEMPLATE)).toEqual(SPECS.map((s) => s.sheet))
    for (const [name, head] of Object.entries<string[]>(g.TEMPLATE)) expect(Object.values(guessMapping(specFor(name)!, [...head])).every((i) => i >= 0)).toBe(true)
  })
})
