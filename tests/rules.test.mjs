// Checks firestore.rules against the official Firestore emulator. Run: cd tests && npm install && npm test
import test from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, deleteDoc, getDocs, updateDoc, collection, serverTimestamp } from 'firebase/firestore';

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

/* shared hisaab links, seen marks and chat */
const TOK = 'tokABCDEFGHIJKLMNOPQRSTUV';
const sh = db => doc(db, 'shares', TOK), msg = (db, id) => doc(db, 'shares', TOK, 'msgs', id);
test('share: owner makes it, anyone with the token can read it, nobody can list', async () => {
  await assertSucceeds(setDoc(sh(me), { owner: 'me', data: '{}', at: 'x' })); await assertSucceeds(getDoc(sh(guest)));
  await assertFails(getDocs(collection(guest, 'shares'))); await assertFails(setDoc(sh(other), { owner: 'other', data: '{}', at: 'x' }));
});
test('share: visitor can confirm and add one view, nothing else', async () => {
  await assertSucceeds(updateDoc(sh(guest), { ack: false, ackAt: '2026-12-15T10:00:00Z', ackNote: 'paid more' }));
  await assertSucceeds(updateDoc(sh(guest), { seenAt: '2026-12-15T10:00:00Z', firstSeen: '2026-12-15T10:00:00Z', views: 1 }));
  await assertFails(updateDoc(sh(guest), { seenAt: 'x', views: 5 })); await assertFails(updateDoc(sh(guest), { data: 'hacked' }));
});
test('share: visitor can confirm a loan entry, and only that field', async () => {
  await assertSucceeds(updateDoc(sh(guest), { 'loanAck.tx_abc123': '2026-12-18T10:00:00Z' }));
  await assertFails(updateDoc(sh(guest), { 'loanAck.tx_x': '2026-12-18T10:00:00Z', data: 'hacked' }));
  await assertSucceeds(updateDoc(sh(me), { data: '{"v":2}', at: 'y' }));
});
test('chat: guest and owner write their own messages, payments follow the rules', async () => {
  await assertSucceeds(setDoc(msg(guest, 'm0000001'), { from: 'guest', text: 'hi', at: 'x' }));
  await assertSucceeds(setDoc(msg(guest, 'm0000002'), { from: 'guest', text: '', at: 'x', kind: 'pay', amt: 500000, pdate: '2026-12-15', method: 'JazzCash', img: 'data:image/jpeg;base64,AA' }));
  await assertFails(setDoc(msg(guest, 'm0000003'), { from: 'guest', text: 'ok', at: 'x', kind: 'payok', ref: 'm0000002' }));
  await assertFails(setDoc(msg(guest, 'm0000004'), { from: 'owner', text: 'fake', at: 'x' }));
  await assertSucceeds(setDoc(msg(me, 'm0000005'), { from: 'owner', text: 'Received', at: 'x', kind: 'payok', ref: 'm0000002', amt: 500000 }));
  await assertFails(setDoc(msg(other, 'm0000006'), { from: 'owner', text: 'x', at: 'x' }));
  await assertSucceeds(getDocs(collection(guest, 'shares', TOK, 'msgs'))); await assertFails(updateDoc(msg(guest, 'm0000001'), { text: 'changed' }));
  await assertFails(deleteDoc(msg(guest, 'm0000001'))); await assertSucceeds(deleteDoc(msg(me, 'm0000001')));
});
test('share: stopped link is closed to visitors but open to the owner', async () => {
  await assertSucceeds(updateDoc(sh(me), { active: false })); await assertFails(getDoc(sh(guest))); await assertSucceeds(getDoc(sh(me)));
  await assertFails(getDocs(collection(guest, 'shares', TOK, 'msgs'))); await assertSucceeds(getDocs(collection(me, 'shares', TOK, 'msgs')));
  await assertFails(setDoc(msg(guest, 'm0000007'), { from: 'guest', text: 'hi', at: 'x' }));
});
