# Push Reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Send one notification each evening at 8 p.m. Pacific to each owner's iPhone that turned it on. It's a reminder to log the day, plus a line for every truck service within 500 miles of due, repeating until marked done.

**Architecture:**
- **In the app:** a manifest and a push-only service worker make the Home Screen app push-capable. A Notifications card in More subscribes the phone and saves the subscription to `ledgers/main/push/{sha256(endpoint)}`. All browser-push and Firestore calls go through two small adapters, so tests can swap in fakes through `window.__HL_TEST__`, the same way the receipt store does.
- **The sender:** a GitHub Actions schedule runs a Node script. The script reads the ledger and the subscriptions with firebase-admin and sends Web Push with VAPID. The message builder is a pure module. The run loop takes its dependencies as arguments, so both can be unit tested without the network.

**Tech Stack:**
- **App:** vanilla JS in `index.html` (single file), Firebase compat SDK 10.12.2.
- **Sender:** Node 22 ESM, `web-push` 3.6.7, `firebase-admin` 14.5.1. Pin these exactly. If `npm ci` refuses firebase-admin 14.5.1 on Node 22, use the newest 13.x and note it in the commit.
- **Tests:** `node --test tests/` with Playwright and Chromium (already installed).

**Spec:** `docs/superpowers/specs/2026-12-03-push-reminders-design.md`

## Global Constraints

### Schedule and hosting

- Time zone `America/Los_Angeles`. Send only when the local hour is **20**.
- Crons: `5 3 * * *` and `5 4 * * *` (UTC).
- The app is served at `https://sajad96s.github.io/Haul-ledger/`. Every path in the manifest, the service worker registration and the links must be relative (`./`), never `/`.

### Data and secrets

- Subscriptions never go in `ledgers/main`'s `data` field.
  - Subscription doc: `ledgers/main/push/{id}`, where `{id}` is lowercase hex SHA-256 of the endpoint (64 characters).
  - Fields: exactly `endpoint`, `keys` (`{p256dh, auth}`), `by`, `createdAt`.
- Dedupe doc: `ledgers/main/push/_state` with field `lastSent: 'YYYY-MM-DD'`.
- Secrets live only in GitHub: `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PRIVATE`, `VAPID_PUBLIC`, `VAPID_SUBJECT`. Never commit a private key.
  - The VAPID public key is committed as `VAPID_PUBLIC` in `index.html`.
- Sender logs only counts. Never log endpoints, keys or emails.

### Maintenance and message

- **Maintenance rule:** a service shows when `last + every - odo <= 500`.
  - Wording: `<name> due in <n> mi`, or `<name> overdue by <n> mi` when the value is below 0.
  - `<n>` is the rounded absolute miles with `en-US` thousands separators, matching `num()` in `index.html`.
  - Order: smallest `last + every - odo` first.
- **Notification title:** `Haul Ledger`.
- **Body, line 1:**
  - When no block and no expense has `date === today`: `Nothing logged today. Add your blocks and expenses.`
  - Otherwise: `Anything else from today?`
- **Body, then:** one service line each, joined with `\n`.

### Notifications card copy (exact)

| State | Status line | Button |
|---|---|---|
| unsupported | `To get reminders, open Haul Ledger from your Home Screen (iPhone iOS 16.4 or later).` | none |
| signedout | `Sign in to turn on reminders.` | none |
| off | `Evening reminder at 8 p.m. and truck service alerts.` | `Turn on notifications` |
| on | `On for this phone.` | `Turn off` |
| blocked | `Notifications are blocked. Turn them on in iPhone Settings > Notifications > Haul Ledger.` | none |

Error lines (plan calls):
- Saving failed: `Could not save. Check your signal and try again.`
- Anything else failed: `Could not turn on notifications. Try again.`

### Look and code rules

- **The look doesn't change.** The new card uses the existing `.m-sec`, `h2`, `.card`, `.label` and `.btn` classes, with no new CSS. Nothing else on screen moves.
- **The Hallmark floor holds:** `node .claude/skills/hallmark/scripts/sloplint.mjs index.html --genre modern-minimal --scope app` ends `clean` after the UI task.
- **App code stays in `index.html`,** except `manifest.webmanifest` and `sw.js` at the repo root next to it.
- **Sender code lives in `push/`,** and tests live in `tests/`.

## Review Focus

1. **A second run on the same evening** (a manual non-forced run, or GitHub retrying) must not send again. It's covered by `run: second run same day sends nothing` in Task 2.
2. **One expired or broken subscription must not stop the others.**
   - A 404 or 410 deletes that doc.
   - Any other error is counted and skipped.
   - Covered by `run: 410 deletes doc, 500 skips, others still sent` in Task 2.
3. **"Today" is the Pacific date, not the UTC date.** At 04:05 UTC on Dec 4, today is `2026-12-03`. Covered by `localParts: 04:05 UTC Dec 4 is Dec 3 hour 20 in LA` in Task 1.
4. **A thin or missing ledger** (no `services`, no `odo`, or no ledger doc at all) still sends the evening line and doesn't crash. Covered by `buildMessage: empty ledger` in Task 1.
5. **Signing out with no signal** still signs out and unsubscribes the browser, even though the doc delete fails. Covered by `signOut unsubscribes even if delete fails` in Task 4.

---

### Task 1: Message builder (pure)

**Files:**
- Create: `push/message.mjs`
- Test: `tests/push-message.test.mjs`

**Interfaces:**
- Produces:
  - `localParts(date: Date, tz: string) -> {ymd: 'YYYY-MM-DD', hour: number}`. Uses `Intl.DateTimeFormat` with `hourCycle: 'h23'`.
  - `buildMessage(ledger: object|null|undefined, today: 'YYYY-MM-DD') -> {title: string, body: string}`. `ledger` is shaped like `backup()`, with `blocks`, `expenses`, `services` and `odo`. Any of them may be missing.

- [ ] **Step 1: Write the failing tests** in `tests/push-message.test.mjs` (`node:test`, `assert/strict`, import from `../push/message.mjs`):

```js
test('localParts: 04:05 UTC Dec 4 is Dec 3 hour 20 in LA', () =>
  assert.deepEqual(localParts(new Date('2026-12-04T04:05:00Z'), 'America/Los_Angeles'), { ymd: '2026-12-03', hour: 20 }));
test('localParts: 03:05 UTC Jul 2 is Jul 1 hour 20 in LA (daylight)', () =>
  assert.deepEqual(localParts(new Date('2026-07-02T03:05:00Z'), 'America/Los_Angeles'), { ymd: '2026-07-01', hour: 20 }));
test('localParts: 03:05 UTC Dec 4 is hour 19 in LA', () =>
  assert.equal(localParts(new Date('2026-12-04T03:05:00Z'), 'America/Los_Angeles').hour, 19));
test('buildMessage: empty ledger', () => {
  for (const l of [null, undefined, {}]) assert.deepEqual(buildMessage(l, '2026-12-03'),
    { title: 'Haul Ledger', body: 'Nothing logged today. Add your blocks and expenses.' });
});
test('buildMessage: a block today', () =>
  assert.equal(buildMessage({ blocks: [{ date: '2026-12-03' }] }, '2026-12-03').body, 'Anything else from today?'));
test('buildMessage: an expense today, block yesterday', () =>
  assert.equal(buildMessage({ blocks: [{ date: '2026-12-02' }], expenses: [{ date: '2026-12-03' }] }, '2026-12-03').body, 'Anything else from today?'));
test('buildMessage: services due, overdue, fine, sorted most urgent first', () => {
  const l = { odo: 100000, services: [
    { name: 'Tires', every: 50000, last: 50400 },     // 400: due in 400
    { name: 'Oil change', every: 5000, last: 94960 }, // -40: overdue by 40
    { name: 'Brakes', every: 30000, last: 80000 },    // 10,000 left: not shown
    { name: 'Filter', every: 10000, last: 90500 },    // 500 left: shown (<= 500)
    { name: 'Belt', every: 20000, last: 78750 },      // -1,250: overdue by 1,250
  ] };
  assert.equal(buildMessage(l, '2026-12-03').body, [
    'Nothing logged today. Add your blocks and expenses.',
    'Belt overdue by 1,250 mi', 'Oil change overdue by 40 mi', 'Tires due in 400 mi', 'Filter due in 500 mi',
  ].join('\n'));
});
```

- [ ] **Step 2: Run** `node --test tests/push-message.test.mjs`. Expected: FAIL, cannot find module.
- [ ] **Step 3: Implement** `localParts` and `buildMessage` in `push/message.mjs`. Treat `odo`, `every` and `last` as numbers (`+x || 0`). Leave out services whose `every` isn't positive.
- [ ] **Step 4: Run** `node --test tests/push-message.test.mjs`. Expected: 7 pass.
- [ ] **Step 5: Commit** `push/message.mjs tests/push-message.test.mjs`, with the message "Push sender: message builder".

---

### Task 2: Sender run loop, package and workflow

**Files:**
- Create: `push/send.mjs`, `push/package.json`, `push/package-lock.json` (from `npm install`), `.github/workflows/reminders.yml`
- Modify: `.gitignore` (create it if it's missing) to add `push/node_modules/`
- Test: `tests/push-send.test.mjs`

**Interfaces:**
- Consumes: `localParts` and `buildMessage` from Task 1.
- Produces:
  - `run({ db, send, now, tz, force }) -> Promise<{skipped?: 'hour'|'sent-today', sent: number, removed: number, failed: number}>`
    - `db`: `{ getLedger() -> Promise<object|null>, listSubs() -> Promise<Array<{id, endpoint, keys}>>, deleteSub(id) -> Promise<void>, getLastSent() -> Promise<string|null>, setLastSent(ymd) -> Promise<void> }`. `listSubs` must leave out `_state`.
    - `send`: `(sub: {endpoint, keys}, payload: string) -> Promise<void>`. On failure it rejects with an error carrying `statusCode`, like web-push does.
    - The payload is `JSON.stringify({title, body})`.
  - `firestoreDb(adminFirestore) -> db`: the real adapter over `ledgers/main`, `ledgers/main/push`, and `ledgers/main/push/_state`.
  - CLI: when run directly (`node push/send.mjs`), it reads the env secrets and `FORCE` (`'true'` forces), wires firebase-admin and web-push (`setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)`), calls `run` with `tz: 'America/Los_Angeles'`, and prints the result object, which holds counts only. It exits 1 if a required env var is missing.

- [ ] **Step 1: Write the failing tests** in `tests/push-send.test.mjs`. Use an in-memory fake `db` (a ledger, a subs array, `lastSent`), plus a fake `send` that records calls or throws `{statusCode}` per endpoint. Constants: `AT8 = new Date('2026-12-04T04:05:00Z')` and `AT7 = new Date('2026-12-04T03:05:00Z')`.
  - `run: wrong hour sends nothing`: `AT7`, not forced, gives `{skipped:'hour', sent:0, ...}`. `send` is never called, and `lastSent` is unchanged.
  - `run: sends to every sub and records the day`: 2 subs at `AT8` gives `sent === 2`, `lastSent === '2026-12-03'`, and each payload parses to `{title:'Haul Ledger', body: ...}`.
  - `run: second run same day sends nothing`: `lastSent = '2026-12-03'` at `AT8` gives `skipped:'sent-today'` with 0 calls.
  - `run: 410 deletes doc, 500 skips, others still sent`: subs A (410), B (500), C (ok) and D (404) give `sent:1, removed:2, failed:1`. A and D are deleted. B stays. `lastSent` is set.
  - `run: forced run ignores hour and lastSent and does not record`: `AT7` with `lastSent='2026-12-03'` and `force:true` sends to all subs, and `lastSent` is still `'2026-12-03'`. Also, `force:true` with `lastSent=null` leaves it `null`.
  - `run: missing ledger still sends the evening line`: `getLedger` resolves `null`, and the payload body is `Nothing logged today. Add your blocks and expenses.`
- [ ] **Step 2: Run** `node --test tests/push-send.test.mjs`. Expected: FAIL, cannot find module.
- [ ] **Step 3: Create `push/package.json`.** Fields: `"type": "module"`, `"private": true`, and `engines.node >= 22`. Dependencies: exact `web-push` 3.6.7 and `firebase-admin` 14.5.1. Then run `cd push && npm install`.
- [ ] **Step 4: Implement `run`, `firestoreDb` and the CLI entry in `push/send.mjs`.**
  - Detect direct execution with `import.meta.url === pathToFileURL(process.argv[1]).href`, so importing it in tests has no side effects.
  - Only import `firebase-admin` and `web-push` inside the CLI branch (dynamic `import()`), so tests don't need `push/node_modules`.
  - In `run`, write `lastSent` only after the send loop, and only when not forced. Send to subs in parallel, using `Promise.allSettled`.
- [ ] **Step 5: Run** `node --test tests/`. Expected: all pass, with the earlier suites unchanged.
- [ ] **Step 6: Write `.github/workflows/reminders.yml`.**
  - `on.schedule`: the two crons from Global Constraints.
  - `on.workflow_dispatch.inputs.force`: a boolean, default `false`.
  - One job on `ubuntu-latest`: `actions/checkout@v4`, then `actions/setup-node@v4` with `node-version: 22`, `cache: npm` and `cache-dependency-path: push/package-lock.json`, then `npm ci` in `push`, then `node send.mjs` in `push`.
  - `env`: the four secrets, plus `FORCE: ${{ inputs.force || false }}`.
  - `permissions: contents: read`.
  - Check it with `python3 -c "import yaml;d=yaml.safe_load(open('.github/workflows/reminders.yml'));print(sorted(d[True]))"` (YAML reads the `on` key as `True`). Expected output: `['schedule', 'workflow_dispatch']`.
- [ ] **Step 7: Smoke test the CLI's guard.** Run `node push/send.mjs` with no env. Expected: exits 1, naming the missing variable and printing no secret.
- [ ] **Step 8: Commit** the files above, with the message "Push sender: run loop, package and evening workflow".

---

### Task 3: Manifest, service worker and VAPID key

**Files:**
- Create: `manifest.webmanifest`, `sw.js`
- Modify: `index.html` `<head>` (add `<link rel="manifest" href="manifest.webmanifest">`, and keep the `apple-mobile-web-app-*` tags). Also modify the script near `initSync()`: add the `VAPID_PUBLIC` constant and the service worker registration.
- Test: `tests/push-sw.test.mjs`

**Interfaces:**
- Produces:
  - `VAPID_PUBLIC: string` (base64url) in `index.html`.
  - `swReady: Promise<ServiceWorkerRegistration|null>` in `index.html`. It resolves `null` when `serviceWorker` isn't in `navigator` or `location.protocol !== 'https:'`. Otherwise it's `navigator.serviceWorker.register('sw.js')` followed by `.ready`, and resolves `null` on any error.
  - `sw.js` push behaviour: on `push`, it parses `event.data.json()` and calls `self.registration.showNotification(title || 'Haul Ledger', {body, icon: 'icon.png.PNG', tag: 'evening'})` inside `event.waitUntil`. If the JSON is bad, it shows `Haul Ledger` with the body `Time to log today.`
  - `sw.js` click behaviour: on `notificationclick`, it closes the notification, then focuses an existing window client whose URL starts with `self.registration.scope`, or else calls `clients.openWindow('./')`. There's no `fetch` handler and no caching.

- [ ] **Step 1: Generate the VAPID key pair** in the scratchpad with `npx --yes web-push@3.6.7 generate-vapid-keys --json`.
  - Save the JSON to the scratchpad file `vapid.json`, outside the repo.
  - Only the public key goes into the repo. The private key is handed to the owner in Task 5's summary and is never committed.
- [ ] **Step 2: Write the failing tests** in `tests/push-sw.test.mjs`.
  - `manifest: standalone, relative paths, icon`: parse `manifest.webmanifest`. Expect `display === 'standalone'`, `start_url === './'`, `scope === './'`, `name === 'Haul Ledger'`, an icon whose `src` doesn't start with `/`, and `background_color` and `theme_color` equal to `#0b0f14`, the app's `--bg`.
  - `index links the manifest`: `index.html` contains `<link rel="manifest" href="manifest.webmanifest">`.
  - `sw: push shows the payload`: run `sw.js` in `node:vm` with a fake `self` that has `addEventListener`, `registration.showNotification` (which records its arguments), `registration.scope` and `clients`. Dispatch a fake push with `data.json() -> {title:'Haul Ledger', body:'a\nb'}`. Expect `showNotification('Haul Ledger', {body:'a\nb', icon:'icon.png.PNG', tag:'evening'})`, and expect the promise passed to `waitUntil` to resolve.
  - `sw: bad payload still shows a notification`: make `data.json()` throw. Expect title `Haul Ledger` and body `Time to log today.`
  - `sw: click focuses existing window else opens ./`: run it twice, once with a matching client (expect `focus` to be called and `openWindow` not) and once with none (expect `openWindow('./')`).
  - `sw: no fetch handler`: the fake `addEventListener` is never called with `'fetch'`.
  - `app on file:// does not register a worker`: use `openApp()`, then `await page.evaluate(() => swReady)` and expect `null`, with no page errors.
- [ ] **Step 3: Run** `node --test tests/push-sw.test.mjs`. Expected: FAIL.
- [ ] **Step 4: Implement** `manifest.webmanifest`, `sw.js`, the `<link>`, `VAPID_PUBLIC` and `swReady`.
- [ ] **Step 5: Run** `node --test tests/`. Expected: all pass.
- [ ] **Step 6: Commit** with the message "Push: manifest, push-only service worker, VAPID public key".

---

### Task 4: Notifications card in More

**Files:**
- Modify: `index.html`:
  - Add a new `.m-sec` "Notifications" section directly above the Backup section, with `<div class="label" id="pushLine">` and `<button class="btn hidden" id="pushBtn" onclick="pushToggle()">`.
  - Push code next to the receipt store.
  - Call `renderPush()` at the end of `renderMore()`.
  - Call `pushRefresh()` from `startSync()`.
  - Change `signOut()`.
- Modify: `tests/helpers.mjs`. Add an option `push` to `openApp()` that installs `window.__HL_TEST__.push` and `window.__HL_TEST__.pushDocs` fakes (below).
- Test: `tests/push-ui.test.mjs`

**Interfaces:**
- Consumes: `swReady` and `VAPID_PUBLIC` from Task 3. Also the existing `user`, `ref`, `canKeepPhotos()`-style test-user check, `$`, and `show('more')`.
- Produces (all in `index.html`):
  - **`pushApi()`** returns `window.__HL_TEST__.push` if present. Otherwise it returns the real adapter:
    - `supported() -> boolean`: true when `'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator && location.protocol === 'https:'`.
    - `permission() -> 'default'|'granted'|'denied'`
    - `request() -> Promise<permission>`: `Notification.requestPermission()`.
    - `current() -> Promise<{endpoint, keys:{p256dh, auth}}|null>`: from `(await swReady).pushManager.getSubscription()`, then `.toJSON()`.
    - `subscribe() -> Promise<{endpoint, keys}>`: calls `pushManager.subscribe({userVisibleOnly: true, applicationServerKey: <VAPID_PUBLIC decoded to Uint8Array>})`, then `.toJSON()`.
    - `unsubscribe() -> Promise<void>`
  - **`pushDocs()`** returns `window.__HL_TEST__.pushDocs` if present. Otherwise `{put(id, rec), del(id)}` over `ref.collection('push')`.
    - `put` writes `{endpoint, keys, by: user.email, createdAt: serverTimestamp()}`.
  - **`pushId(endpoint) -> Promise<string>`**: lowercase hex SHA-256 via `crypto.subtle.digest`.
  - **`pushSignedIn() -> boolean`**: the test user if present, else `!!user`.
  - **`pushState() -> Promise<'unsupported'|'signedout'|'blocked'|'on'|'off'>`**: checks in that order.
    - `on` means permission is `granted`, `current()` isn't null, and `pushOnHere` is true.
    - `pushOnHere` is a `localStorage` flag `hl_push`. Turning on sets it, and turning off or signing out clears it.
  - **`renderPush() -> Promise<void>`**: sets `#pushLine` text and `#pushBtn` text and visibility from the copy table in Global Constraints.
  - **`pushToggle() -> Promise<void>`**:
    - When off:
      1. `request()`. If the result isn't `granted`, render and stop. A denial shows the blocked state.
      2. `subscribe()`, then `pushDocs().put(await pushId(sub.endpoint), sub)`, then set the flag, then render.
      3. If `put` fails, unsubscribe and show `Could not save. Check your signal and try again.` If anything else fails, show `Could not turn on notifications. Try again.`
    - When on: `pushOff()`, then render.
    - Disable `#pushBtn` while it runs.
  - **`pushOff() -> Promise<void>`**:
    - Gets `current()`. If there's a subscription, runs `pushDocs().del(id)` with errors swallowed, then **always** runs `unsubscribe()` with errors swallowed.
    - Clears the flag in every case.
  - **`pushRefresh() -> Promise<void>`**: on launch while signed in. If the flag is set, permission is granted, and `current()` isn't null, it re-runs `put` with errors swallowed. This picks up subscriptions iOS rotated.
  - **`signOut()`**: inside the existing `confirm`, `pushOff()` runs before `auth.signOut()`. Sign-out always follows, even if `pushOff` rejects. Use `.then(f, f)`.
- **Test fakes in `helpers.mjs`:** `push: { supported = true, permission = 'default', grant = 'granted', subscribeFails = false, putFails = false, delFails = false }` installs:
  - `window.__HL_TEST__.push`, with a call log in `window.__HL_TEST__.pushLog`.
  - `pushDocs`, with a `Map` in `window.__HL_TEST__.pushMap`.
  - A fake subscription: `{endpoint: 'https://push.example/abc', keys: {p256dh: 'p', auth: 'a'}}`.
  - Fake `request()` sets permission to `grant`.

- [ ] **Step 1: Write the failing tests** in `tests/push-ui.test.mjs`. Each test opens the app, calls `show('more')`, and awaits `renderPush()`.
  - `card: unsupported`: `push: {supported: false}`. Expect `#pushLine` to be the unsupported line and `#pushBtn` hidden.
  - `card: signed out`: `signedIn: false`. Expect the signed-out line and the button hidden.
  - `card: off`: expect the off line and the button text `Turn on notifications`.
  - `card: blocked`: `permission: 'denied'`. Expect the blocked line and the button hidden.
  - `turn on: saves doc keyed by sha256(endpoint) and shows on`: click `#pushBtn`. Expect `pushMap` to have exactly one key, equal to the SHA-256 hex of `https://push.example/abc` (compute it in Node with `crypto`). Its value has that `endpoint` and `keys`. The line reads `On for this phone.` and the button `Turn off`.
  - `turn on: denied shows blocked, saves nothing`: `grant: 'denied'`. Click. Expect the blocked line and `pushMap.size === 0`.
  - `turn on: save fails unsubscribes and says so`: `putFails: true`. Click. Expect the line `Could not save. Check your signal and try again.`, `pushLog` to include `unsubscribe`, and the state not `on`.
  - `turn off: deletes doc, unsubscribes, shows off`: turn on, then click again. Expect `pushMap.size === 0`, `pushLog` to include `unsubscribe`, and the off line.
  - `signOut unsubscribes even if delete fails`: `delFails: true`, turned on. Stub `confirm` to return true, and stub `auth = {signOut(){ window.__so = 1; return Promise.resolve() }}`. Call `signOut()` and wait for `window.__so`. Expect `pushLog` to include `unsubscribe` and `localStorage.hl_push` to be cleared.
  - `look: card uses existing classes only`: the Notifications section's elements use only `m-sec`, `card`, `label`, `btn` and `hidden`, and the `<style>` block is byte-identical to `git show HEAD:index.html`'s. Read both files in Node and compare the text between `<style>` and `</style>`.
- [ ] **Step 2: Run** `node --test tests/push-ui.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the HTML section, the helpers fakes, and the functions above.
- [ ] **Step 4: Run** `node --test tests/`. Expected: all pass, including the earlier layout and receipt suites.
- [ ] **Step 5: Run sloplint** (the command in Global Constraints). Expected: `clean`. Take a 375px screenshot of More (deviceScaleFactor 1) and confirm the card sits above Backup and looks like the cards around it.
- [ ] **Step 6: Commit** with the message "Push: Notifications card in More, sign-out turns it off".

---

### Task 5: Rules and the owner's setup doc

**Files:**
- Modify: `docs/firestore-rules.md` (the rules block, the bullet list at the top, and "Checking it worked")
- Create: `docs/push-setup.md`

**Interfaces:**
- Consumes: the doc shape and ID format from Task 4, the secret names from Task 2, and the workflow name "reminders" from Task 2.

- [ ] **Step 1: Add the rule** inside `match /ledgers/main` in `docs/firestore-rules.md`:

```
      match /push/{pid} {
        allow read, delete: if isOwner();
        allow create, update: if isOwner()
          && pid.matches('^[0-9a-f]{64}$')
          && request.resource.data.keys().hasOnly(['endpoint', 'keys', 'by', 'createdAt'])
          && request.resource.data.endpoint is string
          && request.resource.data.endpoint.size() <= 1000
          && request.resource.data.endpoint.matches('^https://.*')
          && request.resource.data.keys is map
          && request.resource.data.keys.keys().hasOnly(['p256dh', 'auth'])
          && request.resource.data.keys.p256dh is string && request.resource.data.keys.p256dh.size() <= 200
          && request.resource.data.keys.auth is string && request.resource.data.keys.auth.size() <= 100
          && request.resource.data.by == request.auth.token.email;
      }
```

Add a bullet for push subscriptions to the list at the top, written in the same voice as the existing bullets.

- [ ] **Step 2: Write `docs/push-setup.md`.** Use the voice and phone-first format of `docs/firestore-rules.md`, with numbered steps:
  1. **This works only after the branch is merged.** GitHub Pages publishes it within a few minutes.
  2. **Paste the updated Firestore rules** (link to `firestore-rules.md`).
  3. **Make a Firebase service-account key:** Firebase console > Project settings > Service accounts > Generate new private key. Then paste the whole file's text into GitHub: repo > Settings > Secrets and variables > Actions > New repository secret, named `FIREBASE_SERVICE_ACCOUNT`.
  4. **Add the other three secrets:**
     - `VAPID_PUBLIC`: the value in `index.html`.
     - `VAPID_PRIVATE`: given to you once in chat, never stored in the repo.
     - `VAPID_SUBJECT`: `mailto:` followed by your own email.
  5. **On each phone:**
     - If Haul Ledger is already on the Home Screen, delete it and add it again from Safari: Share > Add to Home Screen.
     - Open it from the Home Screen, go to More > Notifications, tap **Turn on notifications**, and allow.
  6. **Test it:** in the GitHub app or site, go to Actions > reminders > Run workflow, tick **force**, and run. Both phones should buzz within a minute. A forced test doesn't use up that evening's reminder.
  7. **Good to know:**
     - It arrives at 8 p.m. Pacific, sometimes up to half an hour late.
     - In Arizona in winter that's 9 p.m.
     - If the repo has no changes for 60 days, GitHub pauses the schedule and emails you. Actions > reminders > Enable workflow turns it back on.
     - Signing out turns notifications off on that phone.
  8. **If it doesn't arrive:** check the workflow run's log for `sent: 0` or a missing secret, then check that the More card says "On for this phone."
- [ ] **Step 3: Check it.** Run `grep -c "push/{pid}" docs/firestore-rules.md` and expect `1`. Read both docs end to end against Tasks 2 to 4: secret names, the workflow name and the card copy must match exactly.
- [ ] **Step 4: Commit** with the message "Push: rules for subscriptions and the owner's setup steps".

---

**Notes for the executor:**
- `node --test tests/` needs Playwright. The cloud environment already has it, with Chromium at `/opt/pw-browsers`.
- sloplint: see the notes at the end of `docs/superpowers/plans/2026-12-02-receipt-folders.md` for the optional `--render` setup.
- Real iPhone delivery can't be tested here. The owner's forced run in setup step 6 is the end-to-end check. Say so plainly when reporting.
