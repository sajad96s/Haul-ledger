# Haul Ledger: handover

## Current checkpoint — Repairs tweaks

Branch `claude/estimate-high-priority` from `main` after PR #16. Ask for estimate pre-ticks the urgent unpriced repairs; a shop list loaded after an invoice puts already-fixed items under Fixed; re-uploading an invoice replaces it. `tests/repairs.test.mjs` 11/11.

**Single next step:** owner merges the pull request. If his shop list went in before this fix with everything under To fix, he uploads the LTEK invoice again: matching repairs are ticked, and saving moves them to Fixed without a second invoice.

## Earlier checkpoint — Truck repairs (merged, PR #16)

Branch `claude/truck-repairs` from `main` at `f627a84`. More → Truck and maintenance → Repairs opens a page with To fix (by DOT out-of-service priority), prices, planned dates, Ask for estimate, Add shop list and Upload estimate or invoice, and Fixed. Design: `docs/superpowers/specs/2026-12-04-truck-repairs.md`.

**Verification:** `tests/repairs.test.mjs` 8/8. Full suite 115 passed, 2 failed, 3 skipped; the 2 failures happen identically on `main` here (pre-existing, see `DEVELOPMENT_LOG.md`). Real invoice and screenshot checked privately. iPhone reading of the screenshot (Tesseract) is **unverified**.

**Single next step:** owner merges the pull request, then on his iPhone loads the shop's WhatsApp screenshot (Add shop list) and the invoice PDF (Upload estimate or invoice). He told us the tire with the nail and the lug nuts are already fixed, so he marks those two fixed by hand.

## Approved release — cost per mile

The owner approved [PR #15](https://github.com/sajad96s/Haul-ledger/pull/15) for release from `main` at `456267f`. `index.html` now shows rate, cost and profit per mile for individual blocks and for the week and month dashboard. `allBlockCosts` uses the block's own company cut and directly attributable diesel within the selected period, then spreads the remaining costs by paid plus deadhead miles. The calculation reuses the existing fee, expense, fixed-cost, and period settings. Gross rate still uses paid miles. The styles, ledger data, and overall paycheck and profit totals are unchanged.

**Pre-merge verification:** 122 application tests passed with zero failures or skips, including three new per-mile tests and the existing mobile and desktop layout tests. Hallmark separately reported six passes and 17 optional browser skips.

**Single next step:** reopen the live app and check Rate, Cost, and Profit per mile under Income and in the weekly or monthly dashboard. The release procedure runs the full suite on the merged main revision and checks the GitHub Pages HTML. Real iPhone statement import remains a separate follow-up from the previous release.

## Approved release

The owner approved merging the shared-ledger sync fix, the reminder reliability fix, and statement import in that order. [Tooling PR #11](https://github.com/sajad96s/Haul-ledger/pull/11) stays separate and the backup/restore prototype remains parked.

- [PR #12](https://github.com/sajad96s/Haul-ledger/pull/12) applies changed fields to the most recent Firestore ledger in a transaction. Offline edits stay queued. If two devices change the same field, the second edit stays on its device and the user is asked before replacing the shared value. Post-merge verification: 105 application tests passed.
- [PR #13](https://github.com/sajad96s/Haul-ledger/pull/13) schedules one daily reminder at 8:05 p.m. Pacific and handles late starts. Actions reports red for failed or skipped sends and logs anonymous per-device outcomes. Retries skip devices whose earlier acceptance was recorded. Post-merge verification: 111 application tests passed.
- [PR #14](https://github.com/sajad96s/Haul-ledger/pull/14) adds **Receipts → Company statements**. The pay importer prompts for payday and treats rows with no block ID as separate trips. The fuel importer handles written-out periods and reconciles multi-line stops. The original statements and parsed review stay on the importing phone. Approved ledger edits use the same sync as regular entries. A private transcription matched the owner's screenshots. The owner approved release and will test original PDF extraction on their iPhone. No real statements or financial figures are in GitHub.

The branches originated at `main` revision `0d0d154`. Use the commit history and PRs for the exact merged revisions. The release process requires the full application suite on the fetched main commit after each merge and a public Pages check after PR #14. No production reminder was sent for testing.

## Single next step

On both phones, close and reopen Haul Ledger to load the updated sync code. When the next statements arrive, the owner will save both PDFs to Files and import them under **Receipts → Company statements**. Confirm the Friday for pay and compare the parsed rows and expected deposit to the originals before approving any ledger changes. Keep the original PDFs in Files since clearing Safari website data can remove the in-app copies. If an actual layout fails, record a redacted description and build a synthetic regression fixture.

## Guardrails

Read `AGENTS.md` or `CLAUDE.md` and the shared docs before changes. Keep the existing look, pay-week math, backup format, and free-tier setup. Use synthetic data in tests. Obtain explicit owner approval before changing features, merging, or deploying.
