# Haul Ledger: handover

_Last updated: 2026-12-03, by Claude Code, after the documentation pull request was merged._

## Current checkpoint on the tooling branch

Branch `codex/haul-ledger-tooling-pilot` starts at `main` commit `0d0d154`. The approved scope is tooling and read-only assessment. The original Impeccable branch stays at `b3586e5`. Backup and restore work stays parked separately. The development tools, pinning policy and host-side discovery steps are in [Development Tools](docs/DEVELOPMENT_TOOLS.md).

**Exact stopping point:** the bootstrap, test runner, browser configuration, and paired assistant discovery files are ready for owner review. The application suite passed 99/99 in both the pilot checkout and a second checkout restored from an empty project cache. The branch is synchronized to [draft PR #11](https://github.com/sajad96s/Haul-ledger/pull/11). Hallmark independently passed 6 with 17 skips. See the [assessment](docs/tooling-pilot/ASSESSMENT.md) for the count reconciliation, screenshots, and remaining platform limitations. Native discovery and bidirectional handoff in actual fresh Codex and Claude Code hosts remain unverified.

**Single next step:** review the tooling-only draft PR and run the fresh-session discovery checklist before considering merge or rollout. Feature changes, paid tools, production data access, merge and deployment need further owner approval.

## Prior main-branch handover

## Current status

- **Stable on `main`** (latest merge PR #8, `a839040`): ledger, pay-week dashboard, receipts, MacBook layout and evening push reminders are all merged.
- **Tests:** 99 passed, 0 failed (2026-12-03).
- **Documentation system merged:** https://github.com/sajad96s/Haul-ledger/pull/9 was merged into `main` on 2026-12-03 with the owner's approval (merge commit `58b3259`). All 10 documentation files are on `main`.
- **Tests on the merged `main`:** 99 passed, 0 failed (`tests/`); vendored Hallmark skill tests 6 passed, 0 failed (its browser tests skip unless HALLMARK_PUPPETEER and CHROME_PATH are set).
- **Open pull requests:** only the small follow-up that records this merge in the docs (if it is still open, it just needs the owner's approval).
- **Other branches:** `claude/amazing-shannon-dqfrru` has 1 unmerged commit (adds the "Impeccable" design skill). `claude/eager-goldberg-y4ys3g` and `claude/vigilant-hopper-qx7bz9` are fully merged.

## What was done in the last session

Documentation only: the full handover set plus `AGENTS.md` / `CLAUDE.md`. No code changed.

## Working branch

`claude/dreamy-ride-9rpsan`. Its documentation was merged into `main` through https://github.com/sajad96s/Haul-ledger/pull/9. A new session should start from `main` on a new branch.

## Unfinished work

- Whether the evening reminder now sends successfully is **unverified** (see `KNOWN_ISSUES.md`). The last code work was improving the sender's error messages.
- Decision pending on the Impeccable design skill branch.

## Exact stopping point

The documentation system is merged into `main` (https://github.com/sajad96s/Haul-ledger/pull/9, merge commit `58b3259`) and synchronised with GitHub. No code work is in progress. The repository is ready for any assistant (Claude Code, OpenAI Codex and others) to continue: read `AGENTS.md`, then this file.

## Next step

1. Ask the owner to open GitHub → Actions → reminders and share the result of the latest run (or run it with **force**). If it fails, read the `Reminder run failed (…)` line and fix the named step.
2. Ask whether to merge or drop `claude/amazing-shannon-dqfrru`.
3. For new features: spec in `docs/superpowers/specs/` → owner approval → plan → small tested commits.

## Decisions that must not be undone

Single `index.html`; Firebase compat SDK; free tier only; two-clock pay-week rules (`payday`, `fuelPayday`); push sign-ups outside `ledgers/main`; keep the Hallmark-polished look; phones unchanged by desktop work; no secrets in the repo.
