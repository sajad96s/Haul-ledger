# Haul Ledger: architecture

## Stack

- **Front end:** one static file, `index.html` (~850 lines). Vanilla JavaScript (ES5 style: `var`, `function`), no framework, no build step.
- **Hosting:** GitHub Pages from `main` (per `docs/push-setup.md`).
- **Cloud:** Firebase project `haul-ledger-81f79`, **compat** SDK 10.12.2 (`firebase-app-compat`, `firebase-auth-compat`, `firebase-firestore-compat` from gstatic). Email/password Auth, Cloud Firestore, Spark plan. The public web config is inline in `index.html` (`var FB=...`); it is not a secret.
- **OCR:** Tesseract.js from jsDelivr, loaded on demand (`loadTess()`).
- **Push sender:** Node 22 script in `push/` (`firebase-admin` 14.5.1, `web-push` 3.6.7) run by GitHub Actions.
- **Tests:** `node --test` with Playwright/Chromium.
- **Design tooling:** the Hallmark design skill is vendored in `.claude/skills/hallmark/` (MIT, from github.com/Nutlope/hallmark @ 04977e1). `.hallmark/` holds the audit log and the "before" findings from the 2026-12-02 polish.

## Folder structure

```
index.html            the whole app (styles, markup, script, inline Firebase web config)
sw.js                 push-only service worker (no caching)
manifest.webmanifest  PWA manifest (standalone, theme #0b0f14, icon.png.PNG)
icon.png.PNG          app icon (1254×1254)
push/                 message.mjs (text), send.mjs (run loop), package.json + lock
.github/workflows/reminders.yml   evening schedule
tests/                Playwright tests + helpers.mjs
docs/firestore-rules.md   the rules block the owner pastes into Firebase (with real emails)
docs/push-setup.md        owner's one-time reminder setup
docs/superpowers/specs|plans/   approved designs and implementation plans
.claude/skills/hallmark/  vendored design skill (do not edit unless updating the skill)
.hallmark/                design audit artefacts
```

## Data

### On the phone (`localStorage`, helpers `ld()`/`sv()`)

`hl_blocks`, `hl_expenses`, `hl_target`, `hl_fixed`, `hl_services`, `hl_repairs`, `hl_odo`, `hl_fee`, `hl_eld`, and `hl_push` (this phone turned notifications on).

### Firestore (see `docs/firestore-rules.md`)

- `ledgers/main`: the shared ledger.
- `ledgers/main/receipts/{id}`: one compressed photo per expense (create/read/delete only; capped at 750,000 chars in the rules, 700,000 in the app). Expenses carry `rid` and `rbytes`.
- `ledgers/main/push/{id}`: one push sign-up per phone.
- Everything else closed; only the two owner emails.

## Main code areas in `index.html`

- Data and money: `ld`, `sv`, `saveLocal`, `saveAll`, `summarize`, `allocate`, `weeklyFixed`, `payday`, `fuelPayday`, `periodAt`, `isFuel` (`PAY_DAY=5`, `CUTOFF_DAY=3`).
- Views: `render`, `layoutDash`, `show`, `renderMore`, block/expense forms (`saveBlock`, `editBlock`, `saveExp`, …), services (`addService`, `doneSvc`).
- OCR: `loadTess`, `readImage`, `parseBlock`, `parseReceipt`, `scanBlock`, `scanReceipt`.
- Photos: `compressImage` (ladder `R_LADDER`, cap `R_CAP`), `receiptStore`, `putReceipt`, `delReceipt`, `openFolder`, `openViewer`, `storageUsed`.
- Sync: `initSync`, `startSync`, `stopSync`, `signIn`, `signOut`.
- Push: `renderPush`, `pushToggle`, `pushOff`, `pushRefresh`, `pushCloud`.
- Test hook: `window.__HL_TEST__`.

## Per-mile figures

The dashboard keeps gross rate on paid miles. Cost and profit divide by paid plus deadhead miles. Weekly and monthly totals reuse `summarize`, including the configured company cut and weekly fee, fixed costs, and all applicable logged expenses and credits. In the selected period, `allBlockCosts` assigns each block its own company cut and date-matched diesel, then distributes other period costs in proportion to total miles. Overlapping diesel is split by miles. A block with no reported mileage has no per-mile result, though its costs still count toward the period. Existing period definitions, paycheck math, and the prior diesel attribution display remain separate and unchanged.

## Shared ledger concurrency

The shared document remains `ledgers/main`. The browser queues field-level changes in its per-account local outbox and applies them to the latest document in a Firestore transaction. Transaction retries re-read the document. Internal row IDs keep edits attached to the right entry and are stripped from backup exports. Existing records gain IDs without a separate migration. Ledger settings are compared individually and new blocks contribute an additive odometer increment. A per-browser acknowledgment and document version prevent replaying an acknowledged change or applying an older snapshot.

Different rows and different fields on the same row can sync independently. If both phones change the same field differently, or a deletion conflicts with an edit, the earlier shared change stays in Firestore and the second change is kept on its device. The conflict prompt lets the user explicitly apply their edit. Cancel leaves the queue paused on that device. Reopen the app to review the conflict again. No Firestore rule, collection, or push-sender change is required by the repository's rules. Both phones must load the updated app before relying on the fix because an already-open old version can still write a whole stale ledger.

## Company statement import

`index.html` uses the pinned same-origin PDF.js legacy assets in `vendor/pdfjs/` for PDF text extraction and reuses the existing browser OCR for screenshots. `parseCompanyStatement` validates unit 2008 and the pay and fuel date ranges before `statementCompare` checks against ledger entries. The original file and parsed document stay in IndexedDB, scoped by signed-in account (or the local ledger), Friday, and statement kind. Only explicitly approved entry changes use the existing ledger sync. Paycheck estimates use statement cents, the existing pay-week helpers, a 12% cut, the $45 fee, and net diesel, DEF and discounts. They are separate from dashboard calculations.

## Evening reminder sender

`.github/workflows/reminders.yml` schedules one run at 8:05 p.m. Pacific using `America/Los_Angeles`, and supports manual dispatch with `force`. Scheduled jobs target the most recent 8:05 p.m. Pacific, even if GitHub starts them past midnight. `push/send.mjs` reads the ledger with the service account, builds the existing message with `push/message.mjs`, and sends Web Push with VAPID. It reports subscribed, attempted, accepted, failed, expired/removed, and previously accepted device counts and anonymous per-device outcomes. An unsuccessful or skipped run exits nonzero. Provider acceptance does not confirm display on an iPhone.

All reminder jobs serialize through GitHub Actions. The sender checkpoints provider acceptances per date and subscription in `ledgers/main/push/_state`, using the existing `lastSent` field for compatibility with old runs. A run repeated for the same evening attempts only subscriptions that have not been accepted. Forced runs leave the evening's checkpoint unchanged. A provider acceptance followed by an interrupted or failed checkpoint can lead to a duplicate on retry.

Secrets: `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` (GitHub Actions secrets).

## Truck repairs

`repairs` is a synced list like `services`. Items and shop papers (`kind:'visit'`, linked by `vid`) live in the same list. `repPriority` suggests a priority from the wording (CVSA out-of-service criteria). `repShopList` turns OCR or PDF text into lines; `repParseDoc` reads estimates and invoices (`Description` tables with `Subtotal:` or lines ending in an amount); `repMatch` scores an open repair against a job by shared part words (position words ignored, axle 2/3 never matched to steer-axle jobs, inspections never matched). Everything read goes through a review screen. See `docs/superpowers/specs/2026-12-04-truck-repairs.md`.

## Technical decisions to preserve

- Single file, no build step, compat Firebase SDK.
- Free tier only; scheduled work in GitHub Actions, not Cloud Functions.
- Photos in Firestore documents (no Firebase Storage), compressed under the cap.
- The two-clock pay-week rules above.
- Push sign-ups never go inside `ledgers/main`.
- Service worker only receives notifications; no offline caching.
