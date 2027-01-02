/** Loaded only in live mode, so the demo never downloads the Firebase SDK. */
import { initializeApp } from 'firebase/app'
import { GoogleAuthProvider, connectAuthEmulator, getAuth, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut, type User } from 'firebase/auth'
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDocs, initializeFirestore, limit, onSnapshot, orderBy, persistentLocalCache, persistentMultipleTabManager, query, setDoc, writeBatch, type DocumentReference } from 'firebase/firestore'
import { COLLECTIONS, type Base, type Coll, type Settings, type Trip } from './types'
import type { Op, Repo } from './repo'

const env = import.meta.env
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
})
const auth = getAuth(app)
// The persistent cache is what makes VIA work offline: reads come from IndexedDB and writes queue until the network returns.
const db = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
if (import.meta.env.VITE_EMULATORS === '1') { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080) }

export const watchUser = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb)
export const signIn = () => {
  // The Auth emulator accepts a plain JSON identity, which lets the tests sign in without Google's popup.
  if (import.meta.env.VITE_EMULATORS === '1') return signInWithCredential(auth, GoogleAuthProvider.credential(localStorage.getItem('via-test-user')!))
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return signInWithPopup(auth, p) }
export const logOut = () => signOut(auth)
export const idToken = async () => { if (!auth.currentUser) throw new Error('signed-out'); return auth.currentUser.getIdToken() }

export class FirestoreRepo implements Repo {
  constructor(private uid: string, private onError: (e: Error) => void) {}
  private ref(o: { coll: Coll | 'trips'; tripId: string; id: string }): DocumentReference {
    return o.coll === 'trips' ? doc(db, 'users', this.uid, 'trips', o.id) : doc(db, 'users', this.uid, 'trips', o.tripId, o.coll, o.id)
  }
  watchTrips(cb: (t: Trip[], p: boolean) => void) {
    return onSnapshot(collection(db, 'users', this.uid, 'trips'), { includeMetadataChanges: true }, (s) => cb(s.docs.map((d) => d.data() as Trip), s.metadata.hasPendingWrites), this.onError)
  }
  watchTrip(tripId: string, cb: (c: Coll, r: Base[], p: boolean, ok: boolean) => void) {
    const offs = COLLECTIONS.map((c) => {
      const base = collection(db, 'users', this.uid, 'trips', tripId, c)
      const q = c === 'aiConversations' ? query(base, orderBy('createdAt', 'desc'), limit(60)) : base
      return onSnapshot(q, { includeMetadataChanges: true }, (s) => cb(c, s.docs.map((d) => d.data() as Base), s.metadata.hasPendingWrites, !s.metadata.fromCache), this.onError)
    })
    return () => offs.forEach((f) => f())
  }
  watchSettings(cb: (s: Partial<Settings> | null) => void) {
    return onSnapshot(doc(db, 'users', this.uid, 'settings', 'app'), (s) => cb((s.data() as Partial<Settings>) ?? null), this.onError)
  }
  async saveSettings(s: Partial<Settings>) { await setDoc(doc(db, 'users', this.uid, 'settings', 'app'), { ...s, updatedAt: Date.now() }, { merge: true }) }
  async commit(ops: Op[]) {
    for (let i = 0; i < ops.length; i += 400) {
      const b = writeBatch(db)
      for (const o of ops.slice(i, i + 400)) {
        const r = this.ref(o)
        // update() touches only the named fields, so edits from two devices to different fields both survive.
        if (o.kind === 'set') b.set(r, o.data)
        else if (o.kind === 'patch') b.update(r, o.data)
        else b.delete(r)
      }
      const done = b.commit()
      // Offline, commit() stays pending until the server answers. The local cache already has the change, so don't wait.
      if (navigator.onLine) await done
      else done.catch(this.onError)
    }
  }
  async readTrip(tripId: string) {
    const all = await Promise.all(COLLECTIONS.map(async (c) => [c, (await getDocs(collection(db, 'users', this.uid, 'trips', tripId, c))).docs.map((d) => d.data())] as const))
    return Object.fromEntries(all) as unknown as Record<Coll, Base[]>
  }
  async saveProfile(u: User) {
    await setDoc(doc(db, 'users', this.uid), { ownerId: this.uid, displayName: u.displayName, email: u.email, updatedAt: Date.now() }, { merge: true })
  }
  async saveDevice(token: string) {
    await setDoc(doc(db, 'users', this.uid, 'devices', token.slice(-40)), { ownerId: this.uid, token, userAgent: navigator.userAgent.slice(0, 200), updatedAt: Date.now() })
  }
  async wipe() {
    const trips = await getDocs(collection(db, 'users', this.uid, 'trips'))
    for (const t of trips.docs) {
      const all = await this.readTrip(t.id)
      await this.commit([...COLLECTIONS.flatMap((c) => all[c].map((r): Op => ({ kind: 'del', coll: c, tripId: t.id, id: r.id }))), { kind: 'del', coll: 'trips', tripId: t.id, id: t.id }])
    }
    for (const c of ['devices', 'settings']) for (const d of (await getDocs(collection(db, 'users', this.uid, c))).docs) await deleteDoc(d.ref)
    await deleteDoc(doc(db, 'users', this.uid))
  }
}

/** Returns a push token, or the reason there isn't one. */
export async function registerPush(): Promise<{ token: string } | { reason: 'unsupported' | 'denied' | 'unconfigured' }> {
  if (!env.VITE_FIREBASE_VAPID_KEY) return { reason: 'unconfigured' }
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging')
  if (!(await isSupported())) return { reason: 'unsupported' }
  if ((await Notification.requestPermission()) !== 'granted') return { reason: 'denied' }
  const reg = await navigator.serviceWorker.ready
  return { token: await getToken(getMessaging(app), { vapidKey: env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: reg }) }
}
