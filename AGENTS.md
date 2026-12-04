# AGENTS.md — Haul Ledger

Permanent instructions for any AI coding assistant (Claude Code, OpenAI Codex, Cursor, Copilot and others) working in this repository. `CLAUDE.md` holds the same workflow for Claude Code.

## Permanent documentation and handover workflow (applies to every AI coding assistant)

The owner switches between Claude Code, OpenAI Codex and other AI coding assistants. A session can end at any moment, for example when a usage limit is reached, so the repository itself must always hold enough context for the next assistant to carry on with no access to earlier conversations.

### Read before you change anything

1. `HANDOVER.md`: current status, the exact stopping point and the next step. **Start here.**
2. `PROJECT_OVERVIEW.md`: what the app is for and what the owner wants it to become.
3. `ARCHITECTURE.md` and `DESIGN_GUIDELINES.md`: decisions that must be preserved.
4. `TASKS.md` and `KNOWN_ISSUES.md`: open work and open bugs.
5. `SETUP.md`: how to run, test and deploy.
6. `DEVELOPMENT_LOG.md`: history, for when you need the reason behind something.

Do not rebuild, restyle or rewrite working functionality unless the owner asks for it. Extend what exists.

### The documentation set (keep every file current)

| File | What it holds |
|---|---|
| `PROJECT_OVERVIEW.md` | Purpose, features, requirements, overall vision |
| `HANDOVER.md` | Current status, unfinished work, exact stopping point, next steps |
| `DEVELOPMENT_LOG.md` | Dated history of changes, newest first |
| `ARCHITECTURE.md` | Stack, folder structure, data structure, APIs, technical decisions |
| `DESIGN_GUIDELINES.md` | Branding, colours, fonts, UI rules, layouts, design decisions |
| `TASKS.md` | Completed, in-progress and pending tasks, by priority |
| `KNOWN_ISSUES.md` | Bugs, errors, attempted fixes, outstanding fixes |
| `SETUP.md` | Install, configure, run, test, deploy |
| `AGENTS.md` / `CLAUDE.md` | Permanent instructions for AI assistants (this workflow) |

### Update the docs continuously, during the session

Do not wait for the owner to ask for a handover. After every significant checkpoint (a feature step done, a bug fixed, a decision made, tests run), and before any risky or long step:

- Add a dated entry to `DEVELOPMENT_LOG.md`: what changed, and which files were created, modified or removed.
- Record new instructions or requirements from the owner in `PROJECT_OVERVIEW.md` (requirements) or `DESIGN_GUIDELINES.md` (look and feel), in the owner's words where it matters.
- Update `HANDOVER.md`: current status, what is half-done, the exact stopping point (file and function where relevant) and **the single next step**.
- Move items in `TASKS.md`; add or close entries in `KNOWN_ISSUES.md`, including what was tried.
- Record test results and verification status: what was run, the pass/fail counts, and what could not be verified.
- Update `ARCHITECTURE.md`, `DESIGN_GUIDELINES.md` and `SETUP.md` whenever what they describe changes.

Never invent information. If something cannot be verified from the code, git history or the owner, write it down as **Unverified** and say what would confirm it.

### Git and GitHub rules

- Commit in small steps with descriptive messages, and commit the documentation updates with the code they describe.
- Push safe checkpoints to the session's authorised working branch (never `main` directly unless the owner says so).
- Never force-push, rewrite shared history, or overwrite changes you did not make. If a push is rejected, fetch and merge; do not discard remote work.
- Never merge incomplete or untested work into `main` without the owner's approval.
- Never commit passwords, API keys, access tokens, private keys, service-account files or other secrets. (Public web config that is meant to ship in the page, such as a Firebase web `apiKey` or a VAPID **public** key, is not a secret; anything private goes in GitHub Actions secrets.)
- At the end of a session, or if anything could not be committed or pushed, say so plainly in `HANDOVER.md` and to the owner.

### New repositories

Every new application starts with this full documentation set and this workflow in its `AGENTS.md` and `CLAUDE.md`.

## Shared development tools

Use [docs/DEVELOPMENT_TOOLS.md](docs/DEVELOPMENT_TOOLS.md) for approved versions, fresh-session restoration and verification. Research existing professional open-source options before proposing complex new code. Prioritize maintainable implementation, mobile UI quality, accessibility, security, performance and efficient tool context. Keep tooling separate from runtime dependencies. Obtain the owner's explicit approval for feature and design changes, merges and deployments. Keep the shared handover current after authorized work.

## Project-specific rules: Haul Ledger

- **The app is one file, `index.html`**, written in ES5-style vanilla JS with the Firebase **compat** SDK. No framework or build step.
- **Free tier only.** Firebase Spark, GitHub Actions free minutes.
- **Never change the pay-week rules without the owner:** blocks by Amazon week (Sun–Sat, delivery date), fuel by card week (Thu–Wed), both paid the following Friday (`payday`, `fuelPayday`, `PAY_DAY`, `CUTOFF_DAY`).
- **Must not change dashboard numbers or the backup format** as a side effect of other work.
- **Keep the look.** Tokens only (Hallmark floor rules), reuse `.card`, `.label`, `.btn`. See `DESIGN_GUIDELINES.md`. The vendored Hallmark skill lives in `.claude/skills/hallmark/`; don't edit it except to update the skill.
- **Phones first:** wide-screen (≥1024px) changes must not change the phone layout.
- **Push sign-ups never go inside `ledgers/main`.**
- **Firestore rules** live in `docs/firestore-rules.md` with placeholder emails; tell the owner to republish after any change.
- **Tests:** `cd push && npm ci`, then `node --test` each file in `tests/`; use the `window.__HL_TEST__` hook instead of real Firebase. Keep all green.
- **Feature process:** spec in `docs/superpowers/specs/` → owner approval → plan in `docs/superpowers/plans/` → small tested commits → final review.
- **Private keys** (Firebase service-account key, VAPID private key) only in GitHub Actions secrets.
- **Related app:** `sajad96s/Financial-freedom` copies several features from here; the owner likes them to behave the same.
