/* Cloud Firestore adapter */
import { initializeFirestore, memoryLocalCache, collection, doc, query, where, orderBy, onSnapshot, getDocsFromServer, getDocFromServer,
  runTransaction, serverTimestamp, Timestamp, deleteDoc } from 'firebase/firestore';
let db;
export function init(app) { db = initializeFirestore(app, { localCache: memoryLocalCache() }); }
const recs = uid => collection(db, 'users', uid, 'records');
const since = (uid, ms) => query(recs(uid), where('at', '>', Timestamp.fromMillis(Math.max(0, ms))), orderBy('at'));
function plain(d) {
  const v = d.data();
  return { key: d.id, kind: v.kind, rid: v.rid, rev: v.rev, del: !!v.del, data: v.data || '', dev: v.dev || '', at: v.at && v.at.toMillis ? v.at.toMillis() : 0 };
}
/* Snapshot saved by version 1 of the app; only ever read. */
export async function legacy(uid) {
  const s = await getDocFromServer(doc(db, 'users', uid, 'private', 'appState'));
  return s.exists() ? (s.data().payload || null) : null;
}
export async function fetchSince(uid, ms) { return (await getDocsFromServer(since(uid, ms))).docs.map(plain); }
export function listen(uid, ms, onChanges, onError) {
  return onSnapshot(since(uid, ms), snap => {
    const list = snap.docChanges().filter(c => c.type !== 'removed').map(c => plain(c.doc));
    onChanges(list, snap.metadata.fromCache);
  }, onError);
}
/* items: [{key,kind,rid,base,del,data}] — base is the revision this device last saw. */
export function push(uid, items, dev) {
  return runTransaction(db, async tx => {
    const refs = items.map(i => doc(recs(uid), i.key));
    const snaps = await Promise.all(refs.map(r => tx.get(r)));
    const saved = [], clashes = [];
    items.forEach((i, n) => {
      const cur = snaps[n].exists() ? snaps[n].data().rev : 0;
      if (cur !== i.base) { clashes.push(snaps[n].exists() ? plain(snaps[n]) : { key: i.key, kind: i.kind, rid: i.rid, rev: 0, del: true, data: '' }); return; }
      tx.set(refs[n], { kind: i.kind, rid: i.rid, rev: i.base + 1, del: !!i.del, data: i.del ? '' : i.data, dev, at: serverTimestamp() });
      saved.push({ key: i.key, rev: i.base + 1 });
    });
    return { saved, clashes };
  });
}
/* Payment proof pictures: one document each, written once. */
const fileRef = (uid, id) => doc(db, 'users', uid, 'files', id);
export function putFile(uid, id, data, dev) {
  return runTransaction(db, async tx => {
    const r = fileRef(uid, id);
    if ((await tx.get(r)).exists()) return;
    tx.set(r, { data, dev, at: serverTimestamp() });
  });
}
export async function getFile(uid, id) { const s = await getDocFromServer(fileRef(uid, id)); return s.exists() ? s.data().data : null; }
export function delFile(uid, id) { return deleteDoc(fileRef(uid, id)); }
