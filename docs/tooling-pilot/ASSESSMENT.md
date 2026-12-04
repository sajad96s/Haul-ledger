# Haul Ledger tooling pilot and assessment

Baseline `main` was `0d0d154`. Impeccable branch `claude/amazing-shannon-dqfrru` remained at `b3586e5`. Application files, existing tests and workflows were left byte-for-byte unchanged. The inspection used an isolated Chromium profile on loopback with synthetic entries and external requests blocked before navigation. It made no production data requests. Three browser console errors were the expected blocked Firebase scripts, so screenshots show Offline. They do not evaluate live authentication, receipt storage, or iPhone notification delivery.

## Verification

- The pinned Superpowers snapshot was fetched and its revision verified. Engineering skill files were read, including systematic debugging and verification before completion. Native marketplace auto-loading was outside this project-local install.
- Impeccable reported skill version 4.13.1 and installed the checksum-verified engine 0.1.35 in the local cache. Its static HTML scan ran successfully and returned zero findings. A static detector pass does not establish accessibility or rendered quality.
- Playwright CLI 0.1.25 opened the local app, navigated between views, filled a synthetic expense note, and captured screenshots at 1440×900 and 390×844 viewports. The headless Chromium configuration avoids dependence on a machine-installed Google Chrome.
- The unchanged application suite passed **99 of 99**, with zero failures or skips. Node was 24.22.3 in this run. The vendored Hallmark suite separately reported **6 passed, 17 skipped, 0 failed**. Its browser settings were absent. npm audit reported zero known advisories for the then-current tooling lock and push production dependencies.
- A second clean checkout restored all tools into an empty project cache and repeated the 99/99 application run. A separate clone from GitHub recovered both identical discovery entry points and the shared handover.
- Native discovery in two independent assistant sessions remains unverified. The Codex CLI was available, but a nested ephemeral session could not initialize because its filesystem was read-only. Claude Code was not installed in this executor. The checked-in discovery skill files are identical. See [Development Tools](../DEVELOPMENT_TOOLS.md) for the host-side check.

### Why 105 and 102 differ

The current evidence reproduces 99 application passes and six separate Hallmark passes. Adding those two suites gives 105 passes and 17 skips. The original 105-run log was unavailable, so that arithmetic explains a plausible combined count; its exact provenance is unverified. The saved 102-run log is from the separate parked backup branch at `3404a62`. It ran the 99 application cases plus three backup-specific tests, without Hallmark. Those three tests are absent from the tooling branch. No regression tests were removed or skipped in the 99-test application run.

## Screenshots

- [Desktop dashboard](desktop-dashboard.png) shows existing three-column layout, weekly profit and pay timing, categories, receipt folders, and entry lists.
- [Mobile dashboard](mobile-dashboard.png) shows the existing narrow single-column view in a full-page capture.
- [Mobile expense form](mobile-expense.png) shows the existing inputs, focus styling, and receipt controls. The visible note is synthetic.

## Prioritized improvements for separate approval

| Priority | Area | Evidence and recommendation |
|---|---|---|
| P0 | Shared data integrity | `pushCloud` and `startSync` write and replace the entire ledger. Simultaneous edits can overwrite one another, and the earlier isolated review reproduced a duplicate expense after an edit conflict. Define stable entry IDs and conflict handling, then add a deterministic two-client regression using synthetic data. Preserve the backup format and pay-week rules. [Sync source](../../index.html#L807) |
| P0 | Reminder reliability | Public Actions logs showed one accepted push on the last manual run and zero sends on the last scheduled run after it started outside the allowed hour. The sender updates the daily marker even when all subscribed sends fail. Report skipped, empty, partial and failed outcomes separately and track retries per device before validating both iPhones. [Sender](../../push/send.mjs#L28) · [Scheduled run](https://github.com/sajad96s/Haul-ledger/actions/runs/47049193267) · [Manual run](https://github.com/sajad96s/Haul-ledger/actions/runs/47038260420) |
| P1 | Safer inputs and existing features | Earlier synthetic checks reproduced empty-object restore, misread OCR amounts, odometer drift after block corrections, and a stale receipt viewer response. Agree on odometer behavior and regression cases before changes. Keep the backup task paused until explicitly reopened. [Source](../../index.html#L411) |
| P1 | Security and privacy | Review deployed rule equivalence separately with owner approval. The repository rules govern shared ledger, image and subscription paths. Validate document shapes, clarify subscription ownership and sign-out behavior, and minimize reminder service-account access and public log contents. Verify against a Firebase emulator or designated synthetic project before any rollout. No live rule or data check was attempted. [Rules](../firestore-rules.md) |
| P1 | Dashboard hierarchy and accessibility | The desktop summary fits, but dense adjacent dollar amounts make the relationship between profit and deposit easy to miss. Keep both and emphasize their labels and calculation context. The mobile view puts detailed stats above later content. Test a compact summary or deliberate progressive disclosure with owner approval. Check keyboard navigation, chart text equivalents, and edit/delete control sizes separately. [Desktop](desktop-dashboard.png) · [Mobile](mobile-dashboard.png) |
| P1 | Mobile form and feedback | The visible focus ring and large Save button work well. Test with a real software keyboard, narrower screens, and larger text. For OCR, distinguish fields the app inferred and make the validation or sync status easy to find after Save. Run a dedicated VoiceOver and Home Screen check before making iPhone claims. [Expense form](mobile-expense.png) |
| P2 | Motion | The app already honors reduced motion for active-button transforms. If approved, consider short feedback for save, receipt loading, or an intentional transition between periods. Keep it responsive to reduced motion and avoid moving financial totals during reading. [Styles](../../index.html) |
| P2 | Performance | `render` performs several summaries and `allocate` compares diesel expenses against blocks. Receipt grid thumbnails fetch documents containing full images. Profile a growing synthetic history on a phone-class viewport and record render time, reads and transferred bytes before choosing caching, indexing or separate lightweight thumbnail metadata. No production timing was measured. [Render and allocation](../../index.html#L304) · [Receipt grid](../../index.html#L675) |
| P3 | Potential premium features | After reliability work, validate demand for a paycheck reconciliation view, a period comparison and export view, or a searchable receipt history. Define whether each improves a real operator task, can reuse the existing pay-week calculations, and fits the current free-tier constraint. These are proposals only. |

## Additional tools and rollout

| Candidate | Value and prerequisites | Recommendation |
|---|---|---|
| [axe-core](https://github.com/dequelabs/axe-core) | Repeatable browser accessibility rules. It needs a rendered synthetic page and manual keyboard/VoiceOver checks for coverage gaps. MPL-2.0. | Best next helper for accessibility, subject to approval. |
| [Lighthouse](https://github.com/GoogleChrome/lighthouse) | Repeatable lab measurements in Chromium. Profile public or synthetic routes, fix the device and network settings, and compare multiple runs. Apache-2.0. | Trial after an agreed performance baseline; no production credentials. |
| [Firebase Emulator Suite](https://firebase.google.com/docs/emulator-suite) | Local Auth and Firestore rules/sync integration. Requires Firebase CLI and the supported Java runtime for Firestore. Configure a disposable demo project and synthetic fixture seed. | Best next step for data correctness once there is approval to add rules tests. |
| [Gitleaks](https://github.com/gitleaks/gitleaks) | Helps detect accidentally committed credential patterns. Review redaction, false positives, and workflow licensing if GitHub integration is considered. MIT scanner. | Try an approved local scan before adding CI gates. |

None of these four tools was installed by the pilot. Start rollout with Financial Freedom, which already has tests and Firebase/push plumbing. Then evaluate Signature Scent and Credit Comeback from their own latest handovers, first identifying one critical user path and its baseline. Copy the handover contract and pinned version policy. Adopt only tooling each application warrants. No rollout has been started.
