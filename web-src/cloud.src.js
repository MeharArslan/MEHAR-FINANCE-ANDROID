/* MEHAR FINANCE — Firebase access. Bundled to public/js/cloud.js with `npm run build`.
   Records live at users/{uid}/records/{kind_id}. Every write goes through a Firestore
   transaction that checks the record's revision, so an older copy can never replace a newer one. */
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, updateProfile, updatePassword, sendEmailVerification,
  EmailAuthProvider, reauthenticateWithCredential, GoogleAuthProvider, signInWithPopup, signInWithCredential, browserPopupRedirectResolver, connectAuthEmulator } from 'firebase/auth';
import * as store from './store.js';

const config = {
  apiKey: 'AIzaSyCacBH7mMdpO9KyDLnHGQJ8ZD5Jmo9ZxRU',
  authDomain: 'mehar-finance-app.firebaseapp.com',
  projectId: 'mehar-finance-app',
  messagingSenderId: '703289700452',
  appId: '1:703289700452:web:3eade0d70e1de8a720af71'
};
const app = initializeApp(config);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
if (typeof __AUTH_EMULATOR__ !== 'undefined' && __AUTH_EMULATOR__) connectAuthEmulator(auth, __AUTH_EMULATOR__, { disableWarnings: true });
store.init(app, auth);

window.MFCloud = {
  onUser: cb => onAuthStateChanged(auth, cb),
  user: () => auth.currentUser,
  signIn: (email, pw) => signInWithEmailAndPassword(auth, email, pw),
  async signUp(name, email, pw) {
    const c = await createUserWithEmailAndPassword(auth, email, pw);
    try { await updateProfile(c.user, { displayName: name }); } catch (e) { /* name is also kept in settings */ }
    return c;
  },
  googlePopup() { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return signInWithPopup(auth, p, browserPopupRedirectResolver); },
  googleToken: t => signInWithCredential(auth, GoogleAuthProvider.credential(t)),
  reset: email => sendPasswordResetEmail(auth, email),
  signOut: () => signOut(auth),
  setName: name => updateProfile(auth.currentUser, { displayName: name }),
  verify: () => sendEmailVerification(auth.currentUser),
  reload: () => auth.currentUser.reload(),
  reauth: pw => reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pw)),
  setPassword: pw => updatePassword(auth.currentUser, pw),
  store: { legacy: store.legacy, fetchSince: store.fetchSince, listen: store.listen, push: store.push, putFile: store.putFile, getFile: store.getFile, delFile: store.delFile }
};
