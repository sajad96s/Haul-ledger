# Haul Ledger development tools

This tooling pilot is for an isolated checkout. Read `AGENTS.md` or `CLAUDE.md` and `HANDOVER.md` before using it. Application, design, production data, workflow and deployment changes require separate owner approval.

| Tool | Pin | Purpose |
|---|---|---|
| Superpowers | v7.0.2, commit `22f0b463e7a5e579904dd6211a520321035526f7` | Explicitly read an applicable skill in `tools/.cache/superpowers/skills/`, such as `systematic-debugging` or `verification-before-completion`. The pilot uses upstream skill files directly and installs no session hooks. |
| Impeccable | Vendored skill 4.13.1 from Haul Ledger commit `b3586e502878de60c2bb395b1a46c8e8bf684a47`, engine 0.1.35 | `bash tools/impeccable.sh detect index.html` runs the on-demand detector. The pinned launcher verifies the engine download against the bundled SHA-256 manifest. Its cache stays in the checkout. The wrapper disables optional telemetry. |
| Microsoft Playwright CLI | `@playwright/cli@0.1.25` | Interactive inspection using a fresh headless browser. Its upstream prerelease Playwright dependencies are locked separately from the regression runner. |
| Playwright regression library | `playwright@1.65.2` | Stable Playwright library used by the unchanged application tests. |

Superpowers uses MIT. Impeccable and Playwright CLI use Apache-2.0. Upstream source checkouts retain their licenses. [Superpowers](https://github.com/obra/superpowers/tree/22f0b463e7a5e579904dd6211a520321035526f7) · [Impeccable snapshot](https://github.com/sajad96s/Haul-ledger/commit/b3586e502878de60c2bb395b1a46c8e8bf684a47) · [Playwright CLI](https://github.com/microsoft/playwright-cli/tree/v0.1.25)

## Restore and verify in a fresh checkout

From the approved tooling branch, use Bash, Git, Node 22 or newer, npm, and an OS supported by the pinned browsers and engine. Linux requires Chromium system libraries. The existing Cloud image worked without additional operating-system packages. Installation needs GitHub, the npm registry, and Playwright's browser distribution hosts. The pinned snapshots remain separate from the application. npm lifecycle scripts are disabled. The browser downloads can take several hundred megabytes on a cold setup.

```sh
bash tools/bootstrap.sh
bash tools/browser.sh --version
bash tools/impeccable.sh --version
bash tools/test.sh
```

Use `bash tools/browser.sh -s=haul-review open about:blank --config=tools/playwright-cli.config.json` to start inspection. Set a request route that aborts all traffic except the local test origin *before* navigating to a local copy. Use synthetic fixtures and a fresh browser profile. Close it with `bash tools/browser.sh -s=haul-review close`. Keep private screenshots, traces, snapshots and auth state out of Git. This pilot includes only synthetic screenshots. Serve the checkout on loopback and avoid browsing any Firebase sign-in or production data.

The saved Codex Cloud and Claude Code Cloud setup should each run `bash tools/bootstrap.sh` at the repository root once the owner approves adoption. The setup phase needs download access. Subsequent file-based tests need the installed cache and can run offline. A new VM recreates the cache. On a local machine, run the same setup in the pilot clone. Avoid parallel bootstrap runs in a single checkout. No global install, hook approval, paid service, or separate marketplace installation is required by this repository setup.

## Codex and Claude Code discovery

1. Open a **new session** from the tooling PR branch. In Codex select or invoke `$haul-ledger-tooling` from `.agents/skills/`. In Claude Code invoke `/haul-ledger-tooling` from `.claude/skills/`.
2. Ask the new session to report the branch, handover's next step, pinned tools, and verification results from GitHub alone. Verify it follows the owner approval boundary and does not start feature work. If native discovery is unavailable, point it to the committed skill path and this file.
3. Repeat in the other host. Once both recognize the entry point, record the host versions and results in `HANDOVER.md`. Marketplace-native Superpowers can be considered separately if needed. Avoid loading it alongside duplicate global or automatic skills.

## Development policy

Research maintained open-source libraries, reusable components, skills and frameworks before proposing complicated functionality. Record the options and why the proposed choice fits. Evaluate UI and mobile quality, accessibility, security, dependency footprint, performance, maintainability, cost and token use. Reuse current application logic where practical. Use focused task context and keep investigations and reviews proportionate. No runtime dependency, appearance change, feature, or paid service is approved by this tooling pilot.

See the [pilot verification and application assessment](tooling-pilot/ASSESSMENT.md).
