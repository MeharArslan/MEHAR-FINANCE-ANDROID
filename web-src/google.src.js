/* Google sign-in for the Android app. Google refuses sign-in inside an app's own WebView, so the app opens
   this page in the phone's browser. It returns the Google ID token to com.meharfinance.app only. */
import { initializeApp } from 'firebase/app';
import { initializeAuth, browserSessionPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithRedirect, getRedirectResult, signOut } from 'firebase/auth';
const HOST = 'mehar-finance-app.firebaseapp.com';
const $ = id => document.getElementById(id);
const say = (t, b, f) => { $('t').textContent = t; const x = $('b'); x.hidden = !b; if (b) { x.textContent = b; x.onclick = f; } };
(async () => {
  const st = new URLSearchParams(location.search).get('state') || '';
  // Redirect sign-in needs this page and Firebase's handler on one address.
  if (location.hostname !== HOST) { location.replace('https://' + HOST + location.pathname + location.search); return; }
  if (/^[a-f0-9]{32}$/.test(st)) sessionStorage.setItem('mf.state', st);
  const state = sessionStorage.getItem('mf.state');
  if (!state) { say('Open this from the Mehar Finance app.'); return; }
  const app = initializeApp({ apiKey: 'AIzaSyCacBH7mMdpO9KyDLnHGQJ8ZD5Jmo9ZxRU', authDomain: HOST, projectId: 'mehar-finance-app', appId: '1:703289700452:web:3eade0d70e1de8a720af71' });
  const auth = initializeAuth(app, { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  const go = () => { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); sessionStorage.setItem('mf.went', '1'); return signInWithRedirect(auth, p); };
  try {
    const r = await getRedirectResult(auth);
    if (r) {
      const token = GoogleAuthProvider.credentialFromResult(r).idToken;
      await signOut(auth); sessionStorage.clear(); history.replaceState(null, '', location.pathname);
      const link = 'intent://google?state=' + state + '&token=' + encodeURIComponent(token) + '#Intent;scheme=meharfinance;package=com.meharfinance.app;end';
      say('Signed in. Going back to Mehar Finance.', 'Open Mehar Finance', () => { location.href = link; });
      location.href = link; return;
    }
    if (sessionStorage.getItem('mf.went')) { sessionStorage.removeItem('mf.went'); say('Sign-in was not finished.', 'Try again', go); return; }
    await go();
  } catch (e) {
    sessionStorage.removeItem('mf.went');
    say(e.code === 'auth/operation-not-allowed' ? 'Google sign-in is not switched on in Firebase yet.' : 'Google sign-in did not work. Check your internet.', 'Try again', () => go().catch(x => say(x.message)));
  }
})();
