# Haul Ledger: development log

Newest first. History before 2026-12-03 is reconstructed from `git log` and `docs/superpowers/`.

## 2026-12-04 — Repairs tweaks: urgent estimates, already-fixed items

- Owner (voice, after testing PR #16): "Ask for estimate" should automatically ask for the high-priority fixes; and loading the shop list after the invoice should recognise what was already fixed.
- `index.html` `repAskStart`: pre-ticks only unpriced "Could put you out of service" repairs (falls back to "Could get a ticket" when there are none). `repStartReview` (shop list): lines that match a job on a saved invoice go under Fixed (with an untick option). `repApplyDoc`: saved jobs keep their part names; uploading the same invoice (same shop and number) again replaces the saved one and doesn't add the expense twice.
- `tests/repairs.test.mjs`: 11 tests (3 new). Checked privately with the owner's real invoice then screenshot: the 7 fixed items plus the one to untick were recognised; the estimate message listed the 5 out-of-service repairs.
- Spec updated: `docs/superpowers/specs/2026-12-04-truck-repairs.md`.

## 2026-12-04 — Truck repairs

- Owner request (voice): track repairs done and still needed, prioritised by the DOT roadside rules, with prices, an "ask for estimate" message and reading of estimates and invoices. Design: `docs/superpowers/specs/2026-12-04-truck-repairs.md` (owner approved it in the call and said "Build it").
- `index.html`: new synced `repairs` list (`syncLists`, `ledgerData`, `setData`, `hl_repairs`), Repairs card in More, Repairs page (`#rep`) with `renderRepairs`, `repPriority`, `repShopList`, `repParseDoc`, `repMatch`, review, edit, mark fixed and ask-for-estimate.
- Added `tests/repairs.test.mjs` (8 tests, made-up shop papers).
- Checked privately with the owner's real invoice PDF and shop list screenshot (not committed): every job, subtotal, total, shop, number and date read correctly, and the repairs the invoice fixed were pre-ticked (plus one the owner should untick).
- Suite: 115 passed, 2 failed, 3 skipped. The 2 failures (`layout` "wide: typical week fits at 1440x900" and `push-ui` "look: card uses existing classes only") fail the same way on `main` without this change in this environment; **unverified** whether they pass on the owner's setup.

## 2026-12-03 — Cost and profit per mile

- Added the per-mile dashboard and block figures in `index.html`, backed by existing period cost and mileage totals.
- Added three synthetic regressions in `tests/cost-per-mile.test.mjs` for week, month, block estimates, existing totals, overlapping diesel, DEF, credits, missing paid miles, and loss.
- Added the specification and plan and updated the architecture, overview, task list, and handover. No runtime dependencies, ledger data, style rules, or deployment settings changed.
- Full application suite: 122 passed, zero failures or skips.

## 2026-12-03 — Clarified statement layouts

- Added a Friday prompt for undated pay statements, independent trip rows, written-out fuel date ranges, and reconciliation of three-line fuel settlements in `index.html`. Added synthetic tests in `tests/statements.test.mjs`.
- Verified the parser privately against the figures transcribed from both screenshots. Original PDF extraction remains unverified because the files were unavailable to this environment. No private inputs or amounts are committed. The conditional merge sequence is paused.
- Full application suite: 107 passed, zero failed or skipped.

## 2026-12-03 — Weekly company statement import

- Implemented weekly pay and fuel statement comparison and review in `index.html`. Original PDFs/screenshots and parsed statements stay in the importing browser's IndexedDB.
- Added pinned PDF.js legacy browser assets and license in `vendor/pdfjs/`, and synthetic browser regression tests in `tests/statements.test.mjs`. The app reuses its screenshot OCR and pay-week helpers.
- Added the approved spec and implementation plan. Updated the handover, setup, architecture, task list, known issues, and project overview. No actual statements or pay information were used.
- Verification: 105 application tests passed, zero failed or skipped. Hallmark separately passed six with 17 optional browser skips.


## 2026-12-03 — Evening reminder reliability

- Changed `.github/workflows/reminders.yml` to use one Pacific-time schedule and identify scheduled runs explicitly.
- Updated `push/send.mjs` to handle late jobs, report unsuccessful or skipped runs with a failing exit code, and record provider acceptance by device. Updated `tests/push-send.test.mjs` with fake-transport coverage for delayed and skipped runs, expiry and errors, retries, checkpoint failure, and redaction.
- Updated `HANDOVER.md`, `ARCHITECTURE.md`, `KNOWN_ISSUES.md`, `TASKS.md`, and `docs/push-setup.md`. The draft makes no changes to the app design or the notification message.
- Verification: 105 application tests passed, zero failed or skipped. Hallmark separately passed six with 17 optional browser skips.


## 2026-12-03 — Shared ledger concurrency fix

- Updated `index.html` to queue changed rows and fields, assign internal record IDs, and commit edits against the latest ledger in a Firestore transaction. The export format, pay-week logic, and design remain unchanged.
- Added `tests/ledger-sync.test.mjs` for concurrent additions and odometer updates, different fields of an open expense, same-field conflicts, offline replay, unrelated deletions, and deletion versus open edit. Updated the existing synthetic receipt test helper to use transactions.
- Updated `ARCHITECTURE.md`, `HANDOVER.md`, `KNOWN_ISSUES.md`, and `TASKS.md`. Production Firestore and user data were untouched.
- Verification: 105 application tests passed, zero failed or skipped. Hallmark separately passed six, with 17 optional browser cases skipped.

## 2026-12-03 — Documentation pull request merged

- https://github.com/sajad96s/Haul-ledger/pull/9 merged into `main` by Claude Code with the owner's written approval (merge commit `58b3259`), after re-checking: GitHub merge state clean, no conflicts, 10 new Markdown files only, no app/design/database/deployment files changed, no sensitive data found.
- **Verified after merge:** all 10 documentation files on `main`; 99 passed, 0 failed (`tests/`); vendored Hallmark skill tests 6 passed, 0 failed (its browser tests skip unless HALLMARK_PUPPETEER and CHROME_PATH are set).
- **Modified (follow-up docs commit):** `HANDOVER.md`, `TASKS.md`, `DEVELOPMENT_LOG.md`.

## 2026-12-03 — Documentation and handover system added

- **Created:** `PROJECT_OVERVIEW.md`, `HANDOVER.md`, `DEVELOPMENT_LOG.md`, `ARCHITECTURE.md`, `DESIGN_GUIDELINES.md`, `TASKS.md`, `KNOWN_ISSUES.md`, `SETUP.md`, `AGENTS.md`, `CLAUDE.md`. No app code changed.
- **Verified:** test suite before writing: 99 passed, 0 failed (layout 21, push-errors 7, push-message 7, push-send 15, push-sw 7, push-ui 14, receipts 28). Hallmark `theme.test.mjs`: 2 passed.
- **Branch:** `claude/dreamy-ride-9rpsan`, from `main` at `a839040`.
- **Pull request:** https://github.com/sajad96s/Haul-ledger/pull/9 (opened 2026-12-03 after re-checking: 10 files present, only new Markdown files in the diff, no conflicts with `main`, no sensitive data found). Not merged.

## 2026-12-03 — Push sender error reporting (PRs #7, #8, merged)

- `push/send.mjs`: say which step failed and why, never printing a key; log why each send failed. Test `push-errors.test.mjs`.

## 2026-12-03 — Evening push reminders (PR #6, merged)

- Spec `docs/superpowers/specs/2026-12-03-push-reminders-design.md` (Pacific time, GitHub Pages paths), plan `docs/superpowers/plans/2026-12-03-push-reminders.md`.
- Added `push/message.mjs`, `push/send.mjs`, `push/package.json` + lock, `.github/workflows/reminders.yml`, `manifest.webmanifest`, push-only `sw.js`, VAPID public key, Notifications card in More (sign-out turns it off), rules for subscriptions, `docs/push-setup.md`. Final review fixes: survive no signal, late runs and iOS prompt rules; one reminders run at a time.

## 2026-12-02 — MacBook layout (PR #5, merged)

- Spec/plan `2026-12-02-macbook-layout*`. Sidebar and capped frame, three-column dashboard, two-column forms and More, wide receipts and viewer. Fix for clipping at 1024–1279px and keeping column scroll on re-render. Test `layout.test.mjs`.

## 2026-12-02 — Receipt folders (PR #4, merged)

- Spec/plan `2026-12-02-receipt-folders*` (storage budget for 10 receipts a week). Receipt store, photo compression and test harness; keep a photo with each expense; folders by pay week with a viewer; storage used in More; edge-case fixes; Firestore rules for ledger and photos (`docs/firestore-rules.md`). Test `receipts.test.mjs`.

## 2026-12-02 — Design polish with Hallmark (PRs #2, #3, merged)

- Vendored the Hallmark design skill (`.claude/skills/hallmark/`, MIT). Audit findings (`.hallmark/before.txt`), accessibility and layout fixes, polish: tokens, sentence-case heads, plain meta lines, 4px grid, states.

## 2026-12-02 — Cleanup (PR #1, merged)

- Removed an old `Index.html` that collided with `index.html` on case-insensitive systems.

## 2026-11-29 / 30 — First versions

- Initial HTML for Haul Ledger, uploads via GitHub web; login and Firebase sync; fuel counted by the Wednesday fuel-card cutoff; each Friday paycheck matched to its block week and fuel-card week. (A commit titled "Update print statement from 'Hello' to 'Goodbye'" does not describe its content; **unverified** what it changed.)
