# Version 2.2.0 (7 Dec 2026)

34 new browser checks plus all earlier suites (44, 56 and 18) and the 2,400-loan comparison pass: markup, alert planning, SMS planning, statement arithmetic and PDF, withdrawal, own-words category, lock screen. Alarms, notifications and SMS sending are Android code and first run for real in the APK.

# Version 2.1.0 (7 Dec 2026)

44 new browser checks, plus the 74 earlier checks and the 2,400-loan ledger comparison, all pass: contacts, 50,000 grouping, keyboard, payment proof on two devices, balance, activity log, fingerprint, Google token sign-in, live update. Android parts (contact list, fingerprint prompt, camera, Google page) were simulated; they first run for real in the APK.

# Version 2.0.0 (6 Dec 2026)

Browser: Chromium (phone and desktop sizes). Login: official Firebase Auth emulator. Cloud database: a local stand-in with the same ownership and revision checks.

| # | Required test | Result |
|---|---|---|
| 1 | New user registration | Pass |
| 2 | Login and logout | Pass |
| 3 | Password reset | Pass (emulator) |
| 4 | Refresh while logged in | Pass |
| 5 | Add a person | Pass |
| 6 | Create a loan | Pass |
| 7 | Partial repayment | Pass |
| 8 | Outstanding balance | Pass (50,500.00 - 12,000.25 = 38,499.75) |
| 9 | Income and expenses | Pass |
| 10 | Reports | Pass, all 9 |
| 11 | Backup and restore | Pass, including undo |
| 12 | Cloud sync | Pass on the stand-in; live Firestore not yet tested |
| 13 | Offline changes, then sync | Pass on the stand-in |
| 14 | Two devices, same account | Pass on the stand-in, including conflict choice |
| 15 | Accounts cannot see each other | Pass in the app; Firestore rules run in GitHub Actions |
| 16 | Android WebView | Bridge simulated in Chromium; APK not yet built or run on a phone |

Finance engine: At 2.0.0, 36 core functions compared with the original. 35 are identical and 1 differs only in hint text. 200 random ledgers (2,400 loans) gave identical balances, schedules and totals in old and new.

Also passed: double tap saves once, wrong PIN, migration from version 1 with sample records removed, deleted records not coming back, 3,000 entries, no sideways scroll from 320 to 1024 px, no script errors.

Not tested: live Firebase, the Kotlin/Gradle build, Firestore rules on Google's engine (no access from the build environment).
