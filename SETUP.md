# Haul Ledger: setup

## Requirements

- Any modern browser; iPhone with iOS 16.4+ for push (app opened from the Home Screen).
- For tests: Node 22+ and Playwright with Chromium available to `require('playwright')`.

## Run locally

No build step. Serve the folder:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. Without signing in, data stays in that browser's `localStorage`.

## Configuration

- Firebase web config is inline in `index.html` (`var FB=...`, project `haul-ledger-81f79`). Public by design.
- Firestore rules live in `docs/firestore-rules.md` with placeholder emails. The owner pastes them into Firebase console → Firestore Database → Rules with the two real emails, then publishes.
- The VAPID public key is in `index.html` (public by design).

## Import company statements

On the dashboard, under **Receipts**, open **Company statements**. Import pay and fuel PDFs, or choose a screenshot with the same file picker. When importing pay, confirm or change the suggested Friday in YYYY-MM-DD format. Open past statements by selecting their Friday paycheck date. Keep the originals in Files as well, because clearing site data or removing the web app can remove the local archive. The first screenshot scan can require internet for the existing OCR assets. Do not add real statements or screenshots to this public repo.

## Tests

```bash
cd push && npm ci --no-audit --no-fund && cd ..
```

```bash
for f in tests/*.test.mjs; do node --test "$f"; done
```

Last full run: 2026-12-03, **99 passed, 0 failed** across 7 files. (The vendored Hallmark skill has its own tests in `.claude/skills/hallmark/scripts/`; only `theme.test.mjs` was run: 2 passed.)

## Deploy

Merge to `main` (owner approval required); GitHub Pages publishes https://sajad96s.github.io/Haul-ledger. Rule changes must also be pasted and published in the Firebase console.

## Evening reminder (one-time owner setup)

Follow `docs/push-setup.md`: publish rules, add GitHub Actions secrets `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`, re-add the app to each Home Screen, turn on Notifications in More, then Actions → reminders → Run workflow with **force** to test. Never commit the service-account JSON or the VAPID private key.
