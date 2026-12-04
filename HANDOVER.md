# Haul Ledger: handover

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
