# Haul Ledger: handover

_Last updated: 2026-12-03, by Claude Code, after the documentation pull request was merged._

## Current checkpoint — evening reminder reliability

Branch `codex/reminder-run-reliability` starts from `main` at `0d0d154`. This draft is separate from the tooling and shared-ledger PRs. It changes reminder scheduling and diagnostics only. The app design, notification text, and subscription UI are unchanged.

**Exact stopping point:** `.github/workflows/reminders.yml` schedules a single 8:05 p.m. Pacific run. `run` in `push/send.mjs` handles late starts and records each accepted device so retries can skip those devices. `reportResult` logs the totals and anonymous device outcomes and returns a failing exit code for skips, failures, or checkpoint errors. Tests use fake providers and stores. No real push was sent and no production data was accessed.

**Verification:** 105 application tests passed, with zero failures or skips. The separate Hallmark suite reported six passes and 17 optional browser skips.

PR #12, the shared-ledger conflict fix, has already merged and passed its full application suite. The owner approved merging this reminder PR next and running all app tests before proceeding to #14.

**Single next step:** verify the reminder merge on main with the full suite.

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
