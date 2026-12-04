# Haul Ledger: known issues

No failing tests on 2026-12-03 (99/99). No open pull requests. The items below are limitations, risks and unverified points.

## Pending draft verification

- Company statement import supports labeled rows and recognized table columns. The real company layouts and iPhone Files/OCR behavior have not been verified. Unrecognized layouts can require parser adjustments. Test privately and use synthetic equivalents for regression fixtures.
- Statement files are an on-device archive. Clearing site storage or uninstalling the web app can remove them, so retain originals in Files.

## Possibly open

- **Evening reminder delivery — unverified.** The last two merged PRs (#7, #8, 2026-12-03) only added detail to the sender's error messages ("say which step failed and why", "log why each send failed"). That points to a failing run being diagnosed. No record in the repo says the cause was found and fixed. **To check:** GitHub → Actions → reminders → latest run → `node send.mjs` step. Typical causes listed in `docs/push-setup.md`: a missing or mismatched secret (a 403 usually means the VAPID keys don't match), rules not published, or no phone subscribed.

## Limitations by design

- Reminders can be up to ~30 minutes late (GitHub schedules); GitHub pauses schedules after 60 days without repo activity.
- Push needs iOS 16.4+ and the app opened from the Home Screen; apps added before the manifest existed must be re-added.
- Maintenance is mileage-only; odometer must be kept current (blocks add their miles automatically).
- One photo per expense; backups exclude photos; photos count against free Firestore storage.
- OCR (Relay screenshots, receipts) is heuristic; the form can be corrected before saving.
- No offline caching: the app needs a network to load.

## Cannot be verified from the repo

- Published Firestore rules contents, GitHub secrets, workflow enabled state, GitHub Pages settings.
