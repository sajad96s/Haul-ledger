# Receipt Folders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep a compressed photo with each expense, sync it between both phones through Firestore, and show the photos in Diesel and Other folders for each pay week.

**Architecture:**
- Photos are written as separate Firestore documents at `ledgers/main/receipts/{rid}`, never inside the ledger document. The expense carries only `rid` and `rbytes`.
- All photo I/O goes through one small receipt store, so tests can swap in a fake store.
- The folders reuse `summarize(p)`, so they always match the dashboard's pay-week rules.

**Tech Stack:**
- The app: vanilla JS in the single file `index.html`, with the Firebase compat SDK 10.12.2 (Firestore).
- Tests: Node 22's built-in `node:test` driving Playwright with Chromium. Both are already installed in the cloud environment; on another machine, run `npm i -D playwright` once.

**Spec:** `docs/superpowers/specs/2026-12-02-receipt-folders-design.md`

## Global Constraints

- Photo bytes must never go into `ledgers/main`. The ledger stays under its 1 MiB document limit.
- `full`: about 1600px long edge at JPEG quality 0.7, capped at **700,000 characters** as a data URL. Ladder: (1600, 0.7), then (1600, 0.6), then (1600, 0.5), then (1280, 0.5). If even the last step is over the cap, fail with `Error('too-big')`.
- `thumb`: about 320px long edge.
- The folders follow the existing rules: `isFuel(e)` expenses use `fuelPayday`, everything else uses the block week. Use the selection in `summarize(p)` as it is.
- Folder membership: `e.cat === 'Diesel'` goes in **Diesel**, everything else goes in **Other**.
- No dashboard total changes.
- Exact copy:
  - "Sign in to keep receipt photos."
  - "Receipt photo not saved: sharing isn't set up yet"
  - "Receipt photos: N, about X MB of the free 1 GB"
  - At 80%: "Storage is getting full. Ask Claude to shrink older photos."
  - Folder tiles: "N receipts" or "No receipts", with "1 receipt" for one (the singular is a plan call).
- The Hallmark floor stays in force for every new element:
  - every colour through a `:root` token
  - `:focus-visible` on every control
  - spacing on the 4px grid
  - every control labelled
  - no middle-dot meta strings
  - `node .claude/skills/hallmark/scripts/sloplint.mjs index.html --genre modern-minimal --scope app` ends `clean` after every UI task. Add `--render` where the render dependency is set up; see the Task 1 notes.
- Single file: all app code stays in `index.html`, following the existing pattern. Tests live in `tests/`.

## Review Focus

1. **A full-size iPhone photo** (4032×3024, noisy) must compress under the cap without hanging the page. Tested in Task 1.
2. **Saving with no signal.** The Firestore write never acknowledges, so the expense must still save and return to the dashboard straight away. The UI never waits for the server. Tested in Task 2.
3. **Security rules not yet deployed.** A receipt write is rejected with `permission-denied`. The expense stays saved, its `rid` and `rbytes` are removed, and the exact "not saved" message shows. Tested in Task 2.
4. **A `rid` whose document is gone** (deleted from the other phone, or a write that was denied). The grid tile and the viewer show "Photo not available" instead of breaking. Tested in Task 3.
5. **The reader can't load** (no signal on the first scan). Scan receipt still attaches the photo. Tested in Task 2.

---

### Task 1: Test harness, receipt store and photo compression

**Files:**
- Create: `tests/helpers.mjs`, `tests/receipts.test.mjs`
- Modify: `index.html`, in the script before `// ---------- shared ledger`

**Interfaces:**
- Produces, in `index.html` (globals):
  - `newRid(): string`, a unique id such as `Date.now().toString(36)+Math.random().toString(36).slice(2,8)`.
  - `compressImage(file: Blob, cap = 700000): Promise<{full:string, thumb:string, w:number, h:number, bytes:number}>`. `w`/`h` are the encoded `full` size, and `bytes = full.length + thumb.length`. Rejects with `Error('too-big')`.
  - `receiptStore(): {put(rid, rec): Promise, get(rid): Promise<rec|null>, del(rid): Promise}`. It returns `window.__HL_TEST__.store` when present. Otherwise it returns the Firestore store on `ref.collection('receipts')`; `put` adds `createdAt: serverTimestamp()` and `by: user.email`.
  - `canKeepPhotos(): boolean`, which is `!!(window.__HL_TEST__ && window.__HL_TEST__.user) || !!user`.
- Produces, in `tests/helpers.mjs`:
  - `openApp({signedIn = true, store = 'ok' | 'hang' | 'denied', data = {}, width = 375}) → {browser, page}`. It:
    - blocks `gstatic.com` and `jsdelivr.net`, so Firebase and Tesseract never load and the test is deterministic
    - seeds `localStorage` `hl_*` keys from `data`
    - installs `window.__HL_TEST__ = {user, store}` through `addInitScript`, where the fake store is a `Map` held in the page. `'hang'` puts never settle; `'denied'` puts reject with `{code:'permission-denied'}`.
  - `makeImage(page, w, h, {noise = false}) → Buffer`, a PNG drawn on a canvas, for `setInputFiles`.

- [ ] **Step 1: Write the failing tests** in `tests/receipts.test.mjs`
  - `compress: 4032x3024 noisy photo fits the cap`: `full.length <= 700000`; `max(w, h) <= 1600`; the thumb's decoded long edge is `<= 320`; `bytes === full.length + thumb.length`.
  - `compress: small photo is not upscaled`: an 800×600 input gives `w === 800`.
  - `compress: impossible cap rejects`: `compressImage(file, 1000)` rejects with message `'too-big'`.
  - `store: test seam is used`: after `receiptStore().put('a', {full:'x'})`, `receiptStore().get('a')` resolves to `full === 'x'`, and `get('nope')` resolves to `null`.
- [ ] **Step 2: Run** `node --test tests/`. Expected: FAIL, `compressImage is not defined`.
- [ ] **Step 3: Implement** `newRid`, `compressImage`, `receiptStore` and `canKeepPhotos`, with the values from Global Constraints.
  - Decode with `createImageBitmap(file, {imageOrientation:'from-image'})`, falling back to an `<img>` when that throws.
  - Encode with a canvas and `toDataURL('image/jpeg', q)`.
  - In `receiptStore().get`, a document that doesn't exist resolves to `null`.
- [ ] **Step 4: Run** `node --test tests/`. Expected: 4 pass.
- [ ] **Step 5: Commit** `tests/` and `index.html` with the message "Receipt store, photo compression and test harness".

---

### Task 2: Attaching photos to expenses

**Files:**
- Modify: `index.html`
  - the expense form markup (`<section id="exp">`)
  - `resetExp`, `saveExp`, `editExp`, `delExp`, `scanReceipt`
  - the scanning comment and copy that say "nothing is uploaded"
  - CSS for the preview
- Test: `tests/receipts.test.mjs`

**Interfaces:**
- Consumes: `compressImage`, `receiptStore`, `canKeepPhotos` and `newRid` from Task 1.
- Produces:
  - The expense fields `rid?: string` and `rbytes?: number`.
  - Form state `pendingR: {full, thumb, w, h, bytes} | null` and `dropR: boolean`, both reset by `resetExp()`.
  - `attachPhoto(file: Blob): Promise<void>`, which fills `pendingR` and shows the preview.
  - `forgetReceipt(i: number): void`, which removes `rid`/`rbytes` from `expenses[i]` and calls `saveAll()`.
  - DOM ids:
    - `#eAddPhoto`, the "Add photo" button, plus a hidden file input `#ePhoto`
    - `#ePrev`, the preview `<img>`
    - `#eReplace` and `#eRemove`
    - `#eNoPhoto`, which holds "Sign in to keep receipt photos." when `!canKeepPhotos()`

**Save behaviour:**
1. If `pendingR` is set, `rid = newRid()`.
2. Call `receiptStore().put(rid, {full, thumb, w, h})` without awaiting it.
3. Set `e.rid` and `e.rbytes`.
4. Save as today.
5. On rejection with `code === 'permission-denied'` (or any rejection), call `forgetReceipt` on the expense that holds that `rid` and show the exact "not saved" copy in `#sync`.

Replacing or removing an existing photo calls `del(oldRid)` after the save. Deleting an expense calls `del(e.rid)` when it has one.

- [ ] **Step 1: Write the failing tests**
  - `attach: add photo then save stores one receipt`: the store has 1 entry, `expenses[0].rid` matches its key, and `rbytes > 0`.
  - `attach: scan keeps the photo when the reader cannot load`: with Tesseract blocked, the file goes into `#eFile`; `#ePrev` is visible; saving stores 1 receipt.
  - `attach: offline save does not wait`: with store `'hang'`, after Save the `#dash` section is visible within 1s and `expenses[0].rid` is set.
  - `attach: denied write keeps the expense, drops the photo`: with store `'denied'`, `expenses.length === 1`, `expenses[0].rid === undefined`, and `#sync` text equals "Receipt photo not saved: sharing isn't set up yet".
  - `attach: replace deletes the old receipt`: the store keys go from `[old]` to `[new]`.
  - `attach: remove clears rid and deletes`: the store is empty and `rid` is undefined.
  - `attach: deleting the expense deletes its receipt`: with `confirm` stubbed to true, the store is empty.
  - `attach: signed out disables photos`: `#eAddPhoto` is `disabled` and `#eNoPhoto` text equals "Sign in to keep receipt photos."
- [ ] **Step 2: Run** `node --test tests/`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the markup, the state and the save, replace, remove and delete paths described above. Add a token for any new colour. "Add photo" sits beside "Scan receipt" as a `.btn alt`.
- [ ] **Step 4: Run** `node --test tests/`. Expected: all pass. Then run sloplint (see Global Constraints). Expected: `clean`.
- [ ] **Step 5: Commit** with the message "Keep a receipt photo with each expense".

---

### Task 3: Receipts card, folders and photo viewer

**Files:**
- Modify: `index.html`
  - `render()`: the new card goes after "Where the money went", and the expense rows get a receipt icon
  - new folder and viewer markup and CSS
- Test: `tests/receipts.test.mjs`

**Interfaces:**
- Consumes: `receiptStore().get`, and `rid` on expenses (Task 2).
- Produces:
  - `receiptsFor(p, folder: 'diesel' | 'other'): Array<expense & {i}>`. It returns the `summarize(p).ex` items that have a `rid`, filtered by `cat === 'Diesel'` (or not), sorted by date, newest first.
  - `openFolder(folder)`: shows `<section id="rcpt">`. It has a back button (`#rBack`), a heading with the folder name and `p.label`, and a grid of `<button class="thumb">` elements, each showing the amount and date.
  - `openViewer(i)`: shows `#viewer`, a full-screen dialog, with the photo, amount, date, category and note. It has a close button `#vClose`, and Esc closes it.
- Behaviour:
  - Folder counts come from `receiptsFor(...).length`. Counting reads no photos.
  - Opening a folder calls `get(rid)` for each item and uses `thumb`.
  - A `null` result shows the text "Photo not available" in the tile and in the viewer.
  - Closing the viewer returns focus to the button that opened it.
  - In the expense list, rows with a `rid` get a labelled receipt button (`aria-label="View receipt"`) that calls `openViewer(i)`.

- [ ] **Step 1: Write the failing tests.** Seed a week with: a Diesel expense dated in this week's fuel window, a Food expense in this block week, and a Food expense without a photo. Put matching receipts in the store.
  - `folders: counts follow pay-week rules`: the Diesel tile reads "1 receipt" and the Other tile reads "1 receipt". After moving to an empty week with ‹, both read "No receipts".
  - `folders: grid is newest first`: two Other receipts on different dates appear in descending date order.
  - `folders: month view uses month selection`: after `setMode('month')`, the counts equal the month's `summarize` expenses that have a `rid`.
  - `viewer: Esc closes and returns focus`: after Esc, `document.activeElement` is the tile that opened it.
  - `viewer: missing document shows placeholder`: a `rid` that isn't in the store gives tile and viewer text containing "Photo not available".
  - `list: receipt icon opens the viewer`.
- [ ] **Step 2: Run** `node --test tests/`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `receiptsFor`, the card, `openFolder` and `openViewer` as specified. The viewer uses `role="dialog"`, `aria-modal="true"` and a labelled heading.
- [ ] **Step 4: Run** `node --test tests/`, then sloplint. Expected: all pass, and sloplint is `clean`.
- [ ] **Step 5: Commit** with the message "Receipt folders by pay week, with a photo viewer".

---

### Task 4: Storage line in More

**Files:**
- Modify: `index.html`, in `renderMore()` and the More markup, under the Backup card
- Test: `tests/receipts.test.mjs`

**Interfaces:**
- Produces:
  - `storageUsed(): {count: number, bytes: number}`, which sums `rbytes` over the expenses that have a `rid`.
  - The element `#storeLine`.
- Copy:
  - The line: "Receipt photos: {count}, about {Math.round(bytes/1048576)} MB of the free 1 GB".
  - When `bytes >= 0.8 * 1073741824`, add the `yel` class and append " Storage is getting full. Ask Claude to shrink older photos."

- [ ] **Step 1: Write the failing tests**
  - `storage: sums rbytes`: two expenses with `rbytes` 1048576 and 2097152 give "Receipt photos: 2, about 3 MB of the free 1 GB".
  - `storage: warns at 80%`: one expense with `rbytes` 900000000 gives `#storeLine` the class `yel` and text that contains "Storage is getting full."
- [ ] **Step 2: Run** `node --test tests/`. Expected: FAIL.
- [ ] **Step 3: Implement** `storageUsed` and the line.
- [ ] **Step 4: Run** `node --test tests/`, then sloplint. Expected: pass, and sloplint is `clean`.
- [ ] **Step 5: Commit** with the message "Show receipt storage used in More".

---

### Task 5: Security rules handoff (blocked on the owner's current rules)

**Files:**
- Create: `docs/firestore-rules-receipts.md`

- [ ] **Step 1:** Once the owner has pasted their current Firestore rules, write the full updated rules. Add `match /ledgers/main/receipts/{rid}` with exactly the same condition that guards `ledgers/main`. Give step-by-step console instructions: Firestore Database, then Rules, then paste, then Publish.
- [ ] **Step 2:** Have the owner confirm that a receipt saves on one phone and appears on the other.
- [ ] **Step 3: Commit** with the message "Firestore rules for receipt photos".

Until then, the app shows the "not saved" message and keeps every expense. Tasks 1 to 4 don't depend on this task.

---

**Notes for the executor:**
- `node --test tests/` needs Playwright. The cloud environment already has it, with Chromium at `/opt/pw-browsers`.
- sloplint `--render` needs `puppeteer-core`. In this environment, install it in the scratchpad and set:
  - `HALLMARK_PUPPETEER` to that `node_modules`
  - `CHROME_PATH` to a wrapper that adds `--no-sandbox`
