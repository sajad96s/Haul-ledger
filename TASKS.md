# Haul Ledger: tasks

Priorities: **P1** next, **P2** should do, **P3** nice to have.

## Truck repairs — ready for review

- Branch `claude/truck-repairs`. Owner tests on iPhone: More → Repairs → Add shop list (WhatsApp screenshot), then Upload estimate or invoice (the shop invoice PDF), untick anything the invoice didn't fix, Save.

## Cost per mile

- The owner approved [PR #15](https://github.com/sajad96s/Haul-ledger/pull/15) for release. Check the week, month, and per-block figures on the live dashboard.

## Ready for draft review

- Shared-ledger concurrency fix on `codex/concurrent-ledger-sync`. Review transaction behavior, conflict handling, and synthetic regression evidence before merge. Backup and restore development remains parked.

## Ready for draft review

- Evening reminder reliability on `codex/reminder-run-reliability`: report skipped and unsuccessful sends as failures, record anonymous device results, and allow late scheduled sends. Live verification and rollout await approval.

## Ready for draft review

- Weekly company statement import on `codex/weekly-statement-import`. Review the synthetic test results and privately verify both actual company layouts on an iPhone before approving deployment.

## In progress

- *(none as of 2026-12-03)*

## Pending

- **P1 — Owner action, unverified:** finish the evening reminder setup in `docs/push-setup.md` and confirm a forced test arrives on both phones. PRs #7 and #8 improved error logging after setup, which suggests a reminder run was failing and being debugged; whether it now succeeds is **unverified**.
- **P1 — Owner decision:** unmerged branch `claude/amazing-shannon-dqfrru` has one commit not on `main`: "Add the Impeccable design skill as a project skill". Decide whether to merge it or delete the branch.
- **P1 — Owner decision:** what to build next (no written roadmap).
- **P3 — Ideas listed as non-goals in specs (not approved):** date-based maintenance (e.g. every 6 months), instant alerts when a block pushes a service into the 500-mile window, per-person reminder times, offline caching, more than one photo per expense, photos for blocks.

## Completed

- Documentation and handover system, merged into `main` via https://github.com/sajad96s/Haul-ledger/pull/9 (2026-12-03).
- Push sender error reporting (PRs #7, #8).
- Evening push reminders (PR #6).
- MacBook layout (PR #5).
- Receipt folders and photos (PR #4).
- Hallmark design audit and polish (PRs #2, #3).
- Removed colliding `Index.html` (PR #1).
- Login and Firebase sync; pay-week and fuel-card-week paycheck logic (2026-11-30).
