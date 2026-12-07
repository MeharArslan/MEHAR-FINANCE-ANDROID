// Checks firestore.rules against the official Firestore emulator. Run: cd tests && npm install && npm test
import test from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, deleteDoc, getDocs, collection, serverTimestamp } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-mehar', firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
const me = env.authenticatedContext('me').firestore(), other = env.authenticatedContext('other').firestore(), guest = env.unauthenticatedContext().firestore();
const rec = (o = {}) => ({ kind: 't', rid: 'x1', rev: 1, del: false, data: '{}', dev: 'd', at: serverTimestamp(), ...o });
const ref = (db, k = 't_x1') => doc(db, 'users', 'me', 'records', k);
test.after(() => env.cleanup());
test('owner can create and read', async () => { await assertSucceeds(setDoc(ref(me), rec())); await assertSucceeds(getDoc(ref(me))); await assertSucceeds(getDocs(collection(me, 'users', 'me', 'records'))); });
test('another account cannot read or write', async () => { await assertFails(getDoc(ref(other))); await assertFails(setDoc(ref(other), rec({ rev: 2 }))); await assertFails(getDocs(collection(other, 'users', 'me', 'records'))); });
test('signed-out visitor is refused', async () => { await assertFails(getDoc(ref(guest))); await assertFails(setDoc(ref(guest), rec())); });
test('older or skipped revision is refused', async () => { await assertFails(setDoc(ref(me), rec({ rev: 1 }))); await assertFails(setDoc(ref(me), rec({ rev: 5 }))); await assertSucceeds(setDoc(ref(me), rec({ rev: 2 }))); });
test('mismatched key, extra fields and delete are refused', async () => { await assertFails(setDoc(ref(me, 't_zz'), rec())); await assertFails(setDoc(ref(me, 't_x2'), rec({ rid: 'x2', hack: 1 }))); await assertFails(deleteDoc(ref(me))); });
test('old snapshot is read-only', async () => { const r = db => doc(db, 'users', 'me', 'private', 'appState'); await assertSucceeds(getDoc(r(me))); await assertFails(getDoc(r(other))); await assertFails(setDoc(r(me), { payload: 'x' })); });
test('payment proofs: owner only, pictures only, no overwrite', async () => {
  const f = db => doc(db, 'users', 'me', 'files', 'f1'); const pic = { data: 'data:image/jpeg;base64,AAAA', dev: 'd', at: serverTimestamp() };
  await assertFails(setDoc(f(other), pic)); await assertFails(setDoc(f(me), { ...pic, data: 'text' })); await assertSucceeds(setDoc(f(me), pic));
  await assertFails(setDoc(f(me), pic)); await assertFails(getDoc(f(other))); await assertSucceeds(getDoc(f(me)));
});
