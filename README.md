# MEHAR FINANCE 2.1 (Web + Android)

`public/` = poori web app. Yehi files website aur APK dono mein jati hain.

| Folder / file | Kaam |
|---|---|
| `public/js/core.js, forms.js, data.js` | Purana finance engine (paisa-based hisaab) |
| `public/js/sync.js` | Cloud sync, conflict, purane records ki migration |
| `public/js/auth.js` | Login, register, password reset, PIN |
| `public/js/views.js`, `public/app.css` | Naya design, saari screens |
| `public/js/cloud.js` | Firebase (bana hua bundle; source `web-src/` mein) |
| `app/` | Android app, package `com.meharfinance.app` |
| `firestore.rules`, `firebase.json` | Security rules aur hosting |
| `.github/workflows/` | APK build, aur rules ka automatic test |

## Deploy: yeh tarteeb zaroori hai

**1. Website aur rules (pehle yeh)**

```bash
npm install -g firebase-tools
firebase login --no-localhost
firebase deploy --only firestore,hosting --project mehar-finance-app
```

Firebase Console > Authentication > Sign-in method mein **Email/Password** ON hona chahiye.

**2. Purane phone app ka data bachayein (uninstall se PEHLE)**

Purani APK internet ke saath kholein. Ab us mein nayi app khulegi. Login karein (ya account banayein), "Records found on this device" aaye to **Add to my account** dabayein, phir More > Cloud sync par **Synced** hone ka intezar karein. Apne records (Loans, Activity) dekh kar tasdeeq karein.

Agar purane records nazar na aayein to purani app uninstall NA karein.

**3. Nayi APK**

```bash
git add -A && git commit -m "Mehar Finance 2.0" && git push origin main
```

GitHub > Actions > *Build MEHAR FINANCE APK* > artifact `mehar-finance-debug-apk`.
Purani APK har build mein alag key se sign hoti thi, is liye sirf is dafa purani app uninstall karni hogi. Aage se update seedha upar install hogi (`app/mehar-debug.keystore`; repo private rakhein).

## Data kahan rehta hai

- Cloud: `users/{uid}/records/{record}`. Rules: sirf apna account, aur har likhai ka revision +1 hona lazmi.
- Device: `localStorage`, har account ki alag key.
- Version 1 ka cloud snapshot (`users/{uid}/private/appState`) sirf parha jata hai, mitaya nahi jata.

`cloud.js` dobara banana ho: `cd web-src && npm install && npm run build`

## Google login

Firebase Console > Authentication > Sign-in method > Google > Enable > support email > Save. Android app Google ka page phone ke browser mein kholti hai (`public/google.html`), kyun ke Google WebView ke andar login nahi hone deta.

Payment proof images: `users/{uid}/files/{id}` (Firestore), device par IndexedDB.
