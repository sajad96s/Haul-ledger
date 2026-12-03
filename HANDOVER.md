# Haul Ledger: handover

_Last updated: 2026-12-03, by Claude Code (documentation setup session)._

## Current status

- **Stable on `main`** (latest merge PR #8, `a839040`): ledger, pay-week dashboard, receipts, MacBook layout and evening push reminders are all merged.
- **Tests:** 99 passed, 0 failed (2026-12-03).
- **Open pull requests:** https://github.com/sajad96s/Haul-ledger/pull/9 (this documentation set, waiting for the owner's approval; do not merge without it).
- **Other branches:** `claude/amazing-shannon-dqfrru` has 1 unmerged commit (adds the "Impeccable" design skill). `claude/eager-goldberg-y4ys3g` and `claude/vigilant-hopper-qx7bz9` are fully merged.

## What was done in the last session

Documentation only: the full handover set plus `AGENTS.md` / `CLAUDE.md`. No code changed.

## Working branch

`claude/dreamy-ride-9rpsan`, pushed. Pull request https://github.com/sajad96s/Haul-ledger/pull/9 targets `main`; not merged — waiting for the owner's approval.

## Unfinished work

- Whether the evening reminder now sends successfully is **unverified** (see `KNOWN_ISSUES.md`). The last code work was improving the sender's error messages.
- Decision pending on the Impeccable design skill branch.

## Exact stopping point

Documentation committed, pushed and opened as pull request https://github.com/sajad96s/Haul-ledger/pull/9. Nothing half-done in code.

## Next step

1. Ask the owner to open GitHub → Actions → reminders and share the result of the latest run (or run it with **force**). If it fails, read the `Reminder run failed (…)` line and fix the named step.
2. Ask whether to merge or drop `claude/amazing-shannon-dqfrru`.
3. For new features: spec in `docs/superpowers/specs/` → owner approval → plan → small tested commits.

## Decisions that must not be undone

Single `index.html`; Firebase compat SDK; free tier only; two-clock pay-week rules (`payday`, `fuelPayday`); push sign-ups outside `ledgers/main`; keep the Hallmark-polished look; phones unchanged by desktop work; no secrets in the repo.
