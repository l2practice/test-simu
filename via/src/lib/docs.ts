/** Document pipeline: validate → keep → extract → match → link, then upload when there is a connection. */
import type { Activity, DocCategory, DocLink, Extracted, LinkTarget, TravelDoc, Trip } from './types'
import { SENSITIVE } from './types'
import { api, GasError, gasUrl } from './gas'
import { drop, fromBase64, heldIds, keep, load, MAX_BYTES, NeedsPassphrase, sniff, toBase64 } from './files'
import { checklistTargets, classify, decide, extractFromText, matchDocument, type Match } from './match'
import { pdfText } from './pdf'
import { commit, newRecord, opDel, opPatch, opSet, useStore } from './store'
import { uid } from './make'
import type { Op } from './repo'

const S = useStore
export const refreshHeld = async () => S.setState({ offlineDocs: await heldIds() })

export class DocError extends Error { constructor(public code: 'type' | 'size' | 'empty') { super(code) } }

export interface Draft { id: string; blob: Blob; name: string; mimeType: string; category: DocCategory; text: string }

/** Reads a file on the device only. Nothing leaves the phone at this step. */
export async function draft(file: Blob, name: string): Promise<Draft> {
  if (!file.size) throw new DocError('empty')
  if (file.size > MAX_BYTES) throw new DocError('size')
  const mimeType = await sniff(file)
  if (!mimeType) throw new DocError('type')
  const text = mimeType === 'application/pdf' ? await pdfText(file).catch(() => '') : ''
  return { id: uid(), blob: new Blob([file], { type: mimeType }), name, mimeType, category: classify(text, name), text }
}

/** Uses the text layer when it says enough, Gemini only when it doesn't and only with consent. */
export async function extract(d: Draft, useAi: boolean): Promise<{ data: Extracted; aiFailed: boolean }> {
  const local = { ...extractFromText(d.text, d.name), docType: d.category }
  const enough = local.dates.length > 0 && (local.venue || local.bookingRef || local.transportNo || local.times.length)
  const sensitive = SENSITIVE.includes(d.category)
  if (!useAi || (enough && d.text.length > 80) || (sensitive && !S.getState().settings.aiSensitiveConsent)) return { data: local, aiFailed: false }
  try {
    const r = await api.extract({ ...(d.text.length > 80 ? { text: d.text.slice(0, 12000) } : { base64: await toBase64(d.blob), mimeType: d.mimeType }), fileName: d.name, consent: true, sensitive })
    return { data: { ...local, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length))), source: 'gemini' } as Extracted, aiFailed: false }
  } catch { return { data: local, aiFailed: true } }
}

export interface Result { doc: TravelDoc; outcome: 'auto' | 'review' | 'none' | 'checklist'; matches: Match[]; links: DocLink[]; aiFailed: boolean }

export const link = (documentId: string, targetType: LinkTarget, targetId: string, origin: DocLink['origin'], score: number | null = null) =>
  // A fixed id per pair makes linking idempotent: the same document can't be attached twice to one activity.
  newRecord('documentLinks', { id: `${documentId}_${targetId}`, documentId, targetType, targetId, origin, score })

export async function saveDraft(d: Draft, useAi: boolean): Promise<Result> {
  const { data, mode } = S.getState()
  const x = await extract(d, useAi)
  const doc = newRecord('documents', { id: d.id, name: d.name, category: d.category, mimeType: d.mimeType, size: d.blob.size, sensitive: SENSITIVE.includes(d.category), extracted: x.data, upload: mode === 'live' ? 'queued' : 'device' })
  await keep(doc.id, d.blob)
  const matches = matchDocument(x.data, data.itineraryActivities), links: DocLink[] = []
  const ct = checklistTargets(d.category, data.preparationTasks, data.returnTasks)
  for (const p of ct.prep) links.push(link(doc.id, 'prep', p.id, 'auto'))
  for (const r of ct.ret) links.push(link(doc.id, 'return', r.id, 'auto'))
  let outcome: Result['outcome'] = decide(matches)
  if (outcome === 'auto') links.push(link(doc.id, 'activity', matches[0].activity.id, 'auto', matches[0].score))
  else if (!matches.length && links.length) outcome = 'checklist'
  await commit([opSet('documents', doc), ...links.map((l) => opSet('documentLinks', l))])
  await refreshHeld()
  void flushUploads()
  return { doc, outcome, matches, links, aiFailed: x.aiFailed }
}

let flushing = false
/** Sends queued originals to the private Drive folder. Safe to call at any time. */
export async function flushUploads() {
  const s = S.getState()
  if (flushing || s.mode !== 'live' || !gasUrl || !navigator.onLine) return
  flushing = true
  try {
    for (const doc of s.data.documents.filter((d) => d.upload === 'queued' || d.upload === 'failed')) {
      try {
        const blob = await load(doc.id)
        if (!blob) continue
        const { fileId } = await api.upload({ tripId: doc.tripId, docId: doc.id, name: doc.name, mimeType: doc.mimeType, base64: await toBase64(blob) })
        await commit([opPatch('documents', doc.id, { driveFileId: fileId, upload: 'stored' }, doc.tripId)])
        // Sensitive originals don't linger on the device. Offline copies of them are made only on request, encrypted.
        if (doc.sensitive) await drop(doc.id)
      } catch (e) {
        if ((e as GasError).code === 'offline' || (e as GasError).code === 'network') break
        await commit([opPatch('documents', doc.id, { upload: 'failed' }, doc.tripId)])
      }
    }
  } finally { flushing = false; await refreshHeld() }
}

const session = new Map<string, Blob>()
export async function openDoc(doc: TravelDoc, passphrase?: string): Promise<Blob> {
  const hit = session.get(doc.id)
  if (hit) return hit
  let blob: Blob | null = null
  try { blob = await load(doc.id, passphrase) } catch (e) { if (!(e instanceof NeedsPassphrase) || !navigator.onLine || !doc.driveFileId) throw e }
  if (!blob && doc.demoPath) blob = await (await fetch(doc.demoPath)).blob()
  if (!blob && doc.driveFileId) { const r = await api.download(doc.driveFileId); blob = fromBase64(r.base64, r.mimeType) }
  if (!blob) throw new GasError('missing', 'No copy of this file is available')
  if (!doc.sensitive) session.set(doc.id, blob)
  return blob
}

export async function keepOffline(doc: TravelDoc, passphrase?: string) { await keep(doc.id, await openDoc(doc), doc.sensitive ? passphrase : undefined); await refreshHeld() }
export async function forgetOffline(doc: TravelDoc) { await drop(doc.id); session.delete(doc.id); await refreshHeld() }

export async function deleteDoc(doc: TravelDoc) {
  const links = S.getState().data.documentLinks.filter((l) => l.documentId === doc.id)
  if (doc.driveFileId && S.getState().mode === 'live') await api.removeFile(doc.driveFileId)
  await commit([opDel('documents', doc.id), ...links.map((l) => opDel('documentLinks', l.id))])
  await forgetOffline(doc)
}

export const createFromDoc = (doc: TravelDoc, fields: Partial<Activity>, trip: Trip): { ops: Op[]; activity: Activity } => {
  const activity = newRecord('itineraryActivities', fields, trip)
  return { activity, ops: [opSet('itineraryActivities', activity), opSet('documentLinks', link(doc.id, 'activity', activity.id, 'confirmed'))] }
}
