/** Needs the Firestore emulator: npm run test:rules */
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collectionGroup, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { DEFAULTS } from '../../src/lib/make'
import { COLLECTIONS } from '../../src/lib/types'

let env: RulesTestEnvironment
const as = (uid: string, verified = true) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: verified }).firestore()
const base = { ownerId: 'an', tripId: 't', createdAt: 1, updatedAt: 1 }
const trip = { ...base, id: 't', title: 'Japan', startDate: '2027-02-08', endDate: '2027-02-15' }
const T = 'users/an/trips/t'
const extra: Record<string, object> = { itineraryActivities: { date: '2027-02-08' }, documentLinks: { documentId: 'd', targetId: 'a', targetType: 'activity', origin: 'auto' }, documents: { name: 'x', sensitive: false }, expenses: { amount: 1, currency: 'JPY', date: '2027-02-08' }, reminders: { fireAt: 1, title: 'x', status: 'scheduled' } }

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-via', firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } }) })
afterAll(() => env.cleanup())
beforeEach(async () => { await env.clearFirestore(); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), T), trip)) })

describe('firestore rules', () => {
  it('owner reads and writes; nobody else does', async () => {
    await assertSucceeds(getDoc(doc(as('an'), T)))
    await assertFails(getDoc(doc(as('binh'), T)))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), T)))
    await assertFails(getDoc(doc(as('an', false), T)))
    await assertFails(updateDoc(doc(as('binh'), T), { title: 'Mine' }))
    await assertFails(deleteDoc(doc(as('binh'), T)))
    await assertFails(getDocs(collectionGroup(as('binh'), 'reminders')))
  })
  it('accepts what the app writes in every collection', async () => {
    for (const c of COLLECTIONS) await assertSucceeds(setDoc(doc(as('an'), `${T}/${c}/x`), { ...DEFAULTS[c], ...base, ...extra[c], id: 'x' }))
  })
  it('refuses a false owner, unknown collections and broken records', async () => {
    const a = { ...DEFAULTS.itineraryActivities, ...base, id: 'x', title: 'Inari', date: '2027-02-11' }
    await assertFails(setDoc(doc(as('an'), `${T}/itineraryActivities/x`), { ...a, ownerId: 'binh' }))
    await assertFails(setDoc(doc(as('an'), `${T}/itineraryActivities/x`), { ...a, date: '11/02' }))
    await assertFails(setDoc(doc(as('an'), `${T}/expenses/x`), { ...base, id: 'x', amount: -5, currency: 'JPY', date: '2027-02-11' }))
    await assertFails(setDoc(doc(as('an'), `${T}/secrets/x`), { ...base, id: 'x' }))
    await assertFails(updateDoc(doc(as('an'), T), { endDate: '2027-02-01' }))
  })
  it('keeps the reminder address equal to the signed-in one', async () => {
    await assertSucceeds(setDoc(doc(as('an'), 'users/an'), { ownerId: 'an', email: 'an@example.com' }))
    await assertFails(setDoc(doc(as('an'), 'users/an'), { ownerId: 'an', email: 'victim@example.com' }))
  })
})
