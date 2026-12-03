# Push reminders: design

Date: 2026-12-03
Status: for approval
Scope: `index.html` (the whole app: a single-file PWA, vanilla JS, Firebase compat SDK 10.12.2), plus new files: `manifest.webmanifest`, `sw.js`, a sender script under `push/`, a GitHub Actions workflow, and a setup doc.

## Intent

The owner and their wife want their iPhones to nudge them so the ledger stays complete and the truck stays serviced:

1. **Every evening**, a reminder to log the day's blocks and expenses.
2. **Before a truck service is due**, a reminder that keeps coming back until the service is marked done.

Today the app only shows maintenance status when someone opens More. Nothing reminds anyone to log.

## Goals

- **One notification per evening, at 8 p.m. local time, to every phone that has turned it on.**
  - **Nothing logged today** (no block and no expense with today's date): "Nothing logged today. Add your blocks and expenses."
  - **Something logged today:** "Anything else from today?"
- **Maintenance rides along in the same notification. There is never a second one.**
  - Each service within 500 miles of due, or overdue, adds a line: "Oil change due in 120 mi" or "Oil change overdue by 40 mi".
  - Repeats every evening until someone taps **done** on that service (which already resets `last` to the current odometer).
  - The 500-mile threshold is the same one the More screen already uses to turn a service yellow.
- **Each person turns notifications on for their own phone** with a "Notifications" switch in More. Turning it off stops notifications to that phone.
- **Free.** Stays on the Firebase Spark plan with no card on file.
- **The look doesn't change.** The new switch reuses the existing `.card`, `.label` and `.btn` styles. Nothing else on screen changes.

## Non-goals

- Instant alerts the moment a block pushes a service into the 500-mile window. The first alert comes that evening.
- Different times for each person, a time picker, or quiet days. The time is fixed in config.
- Date-based maintenance (like "every 6 months"). Services stay mileage-only.
- Offline use, or caching the app in the service worker. The service worker exists only to receive notifications.
- Android or desktop as targets. They may work as a side effect, but nothing is tested for them.

## Anti-goals

- **Must not break or slow the ledger sync.** Push subscriptions never go into `ledgers/main`. They live in their own documents.
- **Must not need the pay-as-you-go plan.**
- **Must not change any dashboard number or the backup file.**
- **Must not leak a secret.** The Firebase service-account key and the private VAPID key live only in GitHub secrets, never in the repo or the page. (The VAPID *public* key is meant to be public and goes in `index.html`.)
- **Must not nag strangers.** Only the two owner accounts can subscribe.

## Constraints

### iPhone web push

- Requires **iOS 16.4 or later**, and the app must be **opened from the Home Screen**. Safari tabs can't receive web push.
- Requires a **web app manifest** with `display: standalone`, and a **service worker** at the app's origin. The app has neither today. It already has the `apple-mobile-web-app-*` tags and `apple-touch-icon`.
- Permission can only be asked for **in response to a tap**, which is why there's a switch instead of a prompt on launch.
- iOS requires every push to **show a notification** (no silent pushes), so each send must carry visible text.
- If the app was added to the Home Screen **before** the manifest existed, it may need to be removed and added again for push to work. The setup doc must say so.

### Sending

- **Firebase scheduled functions need the Blaze plan**, which is ruled out. So the sender is a **GitHub Actions scheduled workflow** in this repo.
- GitHub cron runs in **UTC** and can start **5 to 30 minutes late** at busy times. Being late is acceptable. Running twice in one evening is not.
- GitHub **disables scheduled workflows after 60 days with no repo activity**. It emails the owner first, and re-enabling is one tap. The setup doc must say so.
- The script uses **Web Push with VAPID** (the `web-push` npm package) and **firebase-admin** with a service-account key to read Firestore. Both are free.

### Existing app

- **The ledger** is the single document `ledgers/main`, field `data`, shaped like `backup()`: `{blocks, expenses, services, odo, ...}`.
  - Blocks have `date` (the delivery date, `YYYY-MM-DD`).
  - Expenses have `date`.
  - Services have `{name, every, last}`, and the shared `odo` is the current odometer.
  - "Due in" is `last + every - odo` (see `renderMore()`).
- **Dates are local `YYYY-MM-DD` strings** made by `iso(new Date())` on the phone. The script must compute "today" in the owners' time zone, not in UTC.
- **Firestore rules** (`docs/firestore-rules.md`) close everything except `ledgers/main` and its `receipts`. Subscriptions need a new, tightly shaped rule, and the doc must be updated.
- **Tests** are Node's test runner plus Playwright, opening `index.html` from `file://` with Firebase blocked and a `window.__HL_TEST__` hook for fakes. Service workers and push don't exist on `file://`, so the UI must handle "not supported" without errors and stay testable through the same hook.

## Approaches

1. **GitHub Actions scheduler. Chosen by the owner.** A scheduled workflow runs a small Node script. The script reads the ledger and the subscriptions with firebase-admin, builds the message, and sends Web Push.
   - Pros: free, and lives in the repo the app already lives in.
   - Cons: can run late, pauses after 60 idle days, and needs a one-time secrets setup.
2. **Firebase Cloud Functions with Cloud Scheduler.** Most punctual, and everything stays in Firebase. Rejected because it needs the Blaze plan and a card, which the owner ruled out in the receipt-folders design.
3. **Cloudflare Workers cron.** Free, punctual, and never pauses. Rejected because it adds a new account and one more place to look after.

Dropped early: iOS Reminders or Shortcuts. They need no code, but they can't see mileage or what was logged.

## The design

### In the app (`index.html`, plus two new static files)

- **`manifest.webmanifest`:**
  - `name` and `short_name`: "Haul Ledger"
  - `display`: `standalone`
  - `start_url` and `scope`: `./`
  - Icon: the existing icon
  - Background and theme colours taken from the app's existing tokens
  - Linked from `<head>`
- **`sw.js`:** handles `push` (shows the notification from the payload's `title` and `body`) and `notificationclick` (focuses an open app window, or opens `./`). It does no caching and doesn't handle `fetch`.
- **Registration:** register `sw.js` on load when `serviceWorker` is supported and the page isn't on `file://`.
- **A "Notifications" card in More**, above Backup. It shows a line of status plus one button, and has these states:
  - **Not supported:** browser lacks push, or the page is open in a Safari tab and not from the Home Screen. "To get reminders, open Haul Ledger from your Home Screen (iPhone iOS 16.4 or later)." No button.
  - **Not signed in:** "Sign in to turn on reminders." No button.
  - **Off:** "Evening reminder at 8 p.m. and truck service alerts." Button: **Turn on notifications**.
  - **On:** "On for this phone." Button: **Turn off**.
  - **Blocked:** permission was denied. "Notifications are blocked. Turn them on in iPhone Settings > Notifications > Haul Ledger."
- **Turning on:**
  1. Ask for permission (from the tap).
  2. `pushManager.subscribe({userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC})`.
  3. Write the subscription to Firestore (below).
  - If any step fails, show the reason in the card's status line.
- **Turning off:** unsubscribe in the browser and delete this phone's document.
- **Signing out also turns notifications off for that phone.** *(Builder's call: otherwise a signed-out phone keeps getting reminders about a ledger it can't see, with no way to stop them.)* `signOut()` deletes the phone's document and unsubscribes **before** calling `auth.signOut()`, while the rules still allow the delete. The browser unsubscribe always runs, even if the delete fails (for example, no signal), and sign-out still goes ahead. Once unsubscribed, the push service answers the next send with 404/410, and the sender's cleanup deletes the leftover document.
- **Keeping the subscription fresh:** on each launch while signed in and permission is granted, re-save the current subscription. This covers subscriptions that iOS rotated, or a phone whose document was deleted after an expired-subscription error.

### Subscription storage

- **Where:** collection `ledgers/main/push/{id}`. `{id}` is a hash of the subscription endpoint, so the same phone always lands on the same document.
- **Shape:** `{endpoint, keys: {p256dh, auth}, by, createdAt}`.
  - `by` is the signed-in email.
  - `createdAt` is the server timestamp.
- **New rule in `docs/firestore-rules.md`:**
  - Owners can read, create, update and delete.
  - Create and update are only allowed in exactly this shape, with `by == request.auth.token.email` and size limits on the strings.
  - The setup doc explains how to paste the updated rules, the same way the existing doc does.

### The sender (`push/send.mjs` plus `push/package.json`)

1. **Load and initialise.** Read the service-account JSON and the VAPID keys from environment variables (GitHub secrets), then initialise firebase-admin.
2. **Check the local time.** Compute local time in `TZ_NAME` (config, owner's time zone). Exit quietly unless the local hour is 20.
   - The cron minute is early in the hour (around :05), so a run that starts late still lands in the 8 p.m. hour. *(Builder's call.)*
   - The workflow fires at two UTC times so that one of them lands in the 8 p.m. hour in both standard and daylight time. This check discards the other run.
3. **Don't double-send.** Store `lastSent: 'YYYY-MM-DD'` in a small document `ledgers/main/push/_state`. If it equals today, exit. Otherwise send, then write today's date.
   - Firestore rules don't apply to the admin SDK, but the doc ID mustn't clash with a real subscription. Subscription IDs are hex hashes, so `_state` can't collide.
4. **Build the message.**
   - Title: "Haul Ledger".
   - Body line 1: "Nothing logged today. Add your blocks and expenses." when no block or expense has `date === today`. Otherwise "Anything else from today?"
   - Then one line per service with `last + every - odo <= 500`, in the More screen's wording ("Oil change due in 120 mi" or "Oil change overdue by 40 mi"), most urgent first.
5. **Send** to every subscription document. Delete documents that come back 404 or 410 (expired). Log counts, never endpoints, keys or emails. The Actions logs may be public.
6. **Manual check.** The workflow can also be run by hand (`workflow_dispatch`) with a `force` input. A forced run skips steps 2 and 3, and doesn't write `lastSent`, so the owner can test from the GitHub app at any hour without blocking that evening's reminder. *(Builder's call.)*

### Workflow (`.github/workflows/reminders.yml`)

- Schedule: two crons, an hour apart, covering 8 p.m. local in standard and daylight time. Plus `workflow_dispatch` with a `force` input.
- Steps: Node LTS, `npm ci` in `push/`, then run `send.mjs` with the secrets: `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`.

### One-time setup doc (`docs/push-setup.md`)

Phone-friendly steps, in the style of `docs/firestore-rules.md`:

1. Paste the updated Firestore rules.
2. Create a Firebase service-account key and paste it into a GitHub secret.
3. Paste the VAPID keys into GitHub secrets. The builder generates the pair. The public key is committed in `index.html`, and the private key is handed to the owner once, to paste as a secret. It is never committed.
4. On each phone: remove the app from the Home Screen and add it again if it was added before this change, open it from the Home Screen, go to More, and tap **Turn on notifications**.
5. Test with **Run workflow** and `force` checked.
6. A note about GitHub pausing the schedule after 60 idle days, and how to turn it back on.

## Left to the builder

- Exact copy in the Notifications card and its error lines, within the voice of the existing More screen.
- Hash function for document IDs, string size limits in the rule, the Node version, and the exact cron minutes.
- How the Notifications card is faked in tests through `window.__HL_TEST__`. Covered: all five states, turning on, turning off, and the signed-out case. The sender's message-building is a pure function with its own unit tests: nothing logged, something logged, services due, overdue and fine, and the time-zone "today".
- Whether `apple-mobile-web-app-*` tags stay alongside the manifest. Keeping them is the safe default.

## Settled with the owner

- **Time zone: Pacific.** `TZ_NAME = America/Los_Angeles`. 8 p.m. Pacific is 04:00 UTC in standard time and 03:00 UTC in daylight time, so the crons are `5 3 * * *` and `5 4 * * *`. The reminder follows Pacific time wherever the phones are; the owner knows that in Arizona in winter it arrives at 9 p.m. local.
- **Hosting: GitHub Pages at `https://sajad96s.github.io/Haul-ledger/`.**
  - The app lives under the `/Haul-ledger/` path, so `start_url`, `scope`, the manifest link and the service worker registration all use relative `./` paths, never `/`.
  - Pages is HTTPS, which push requires.
  - A change goes live when it reaches the branch Pages publishes from (the default branch). There's no separate deploy step. The setup doc says the phone steps only work after the change is merged.
