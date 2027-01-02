/** Document bytes on this device. Tickets are stored as they are; passports and visas only encrypted, and only when asked. */
import { createStore, del, get, keys, set } from 'idb-keyval'

const store = createStore('via-files', 'files')
type Stored = { enc: false; blob: Blob } | { enc: true; data: ArrayBuffer; salt: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; type: string }

async function keyFrom(pass: string, salt: Uint8Array<ArrayBuffer>) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310_000 }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function keep(id: string, blob: Blob, passphrase?: string) {
  if (!passphrase) return set(id, { enc: false, blob } satisfies Stored, store)
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(passphrase, salt), await blob.arrayBuffer())
  await set(id, { enc: true, data, salt, iv, type: blob.type } satisfies Stored, store)
}

export class NeedsPassphrase extends Error {}
export class WrongPassphrase extends Error {}

export async function load(id: string, passphrase?: string): Promise<Blob | null> {
  const s = await get<Stored>(id, store)
  if (!s) return null
  if (!s.enc) return s.blob
  if (!passphrase) throw new NeedsPassphrase()
  try { return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv }, await keyFrom(passphrase, s.salt), s.data)], { type: s.type }) } catch { throw new WrongPassphrase() }
}
export const drop = (id: string) => del(id, store)
export const heldIds = async () => (await keys<string>(store)) as string[]

export const toBase64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1]); r.onerror = no; r.readAsDataURL(b) })
export const fromBase64 = (s: string, type: string) => new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type })

export const MAX_BYTES = 15 * 1024 * 1024
/** Trusts the bytes, not the extension or the browser's guess. */
export async function sniff(b: Blob): Promise<string | null> {
  const h = new Uint8Array(await b.slice(0, 16).arrayBuffer()), s = String.fromCharCode(...h)
  if (s.startsWith('%PDF')) return 'application/pdf'
  if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg'
  if (s.startsWith('\x89PNG')) return 'image/png'
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp'
  if (s.slice(4, 8) === 'ftyp' && /hei|mif/.test(s.slice(8, 12))) return 'image/heic'
  return null
}
