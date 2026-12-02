# Receipt folders: design

Date: 2026-12-02
Status: draft, for approval
Scope: `index.html` (the whole app: a single-file PWA, vanilla JS, Firebase compat SDK 10.12.2)

## Intent

The owner and their wife want to keep the photos of their receipts so they can look back on them, sorted by pay week, from either phone. Today "Scan receipt" reads the photo with OCR to fill in the expense form and then throws the photo away. This feature keeps it.

## Goals

- Every expense can have one receipt photo, kept with that expense.
- Both signed-in phones see the same photos.
- Photos sit in two folders per pay week: **Diesel** and **Other**.
- It works on the current free Firebase plan (Spark).
- A photo taken with no signal is kept and syncs later (Firestore queues the write). If the OCR reader can't load offline, the photo is still attached and the form is filled by hand. *(Builder's call: the app has no service worker, so making it open, or making the reader run, from a cold start with no signal is out of scope.)*

## Non-goals

- Full camera-quality originals.
- More than one photo per expense. (The owner was told long receipts would need this and raised no objection.)
- Photos in the backup file. The backup stays numbers-only.
- Receipt photos for blocks (the Relay screenshot scan stays OCR-only).
- Export, sharing, or tax-year grouping.

## Anti-goals

- **Must not break the ledger sync.** The ledger is one Firestore document (`ledgers/main`, field `data`) with a 1 MiB cap. Photo bytes must never go into it.
- Must not need the pay-as-you-go plan or a card on file.
- Must not change what any dashboard total says.

## Constraints from the existing app

- **Sync model.** `pushCloud()` writes the whole ledger to `ledgers/main` (last write wins). `startSync()` listens with `onSnapshot` and replaces local data with `setData()`. Offline persistence is on (`db.enablePersistence()`). Local copies live in `localStorage` (`hl_*` keys), which can't hold images.
- **Pay-week rules** (already in the code, reuse them as they are):
  - Diesel, or anything paid on the fuel card (`isFuel(e)`), belongs to the paycheck from `fuelPayday(date)`, i.e. the Thursday-to-Wednesday card week.
  - Everything else belongs to the Sunday-to-Saturday week containing its date, paid on `payday(weekEnd)`.
  - `summarize(p)` already selects a period's expenses this way. The folders must use exactly the same selection, so a folder always matches the expenses the dashboard shows for that period.
- **Folders by category, not by pay week.** "Diesel" means `e.cat === 'Diesel'`. Every other expense goes in "Other", including non-diesel fuel-card purchases. Those still follow the fuel-card pay week, as above.
- **Expenses are identified by array index** (`editExp(i)`, `delExp(i)`). That's fine for this feature because the photo link is stored on the expense itself.
- The scanning section's comment and on-screen copy say "nothing is uploaded". That stops being true when a photo is kept, so update the wording.
- The audit fixes just merged (design tokens, focus ring, 4px grid, labelled controls) stay in force for every new element.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Compressed JPEG in Firestore, one document per receipt | Free plan, uses existing sync and offline cache. Photos are about 1600px, not originals. The owner pastes a security-rules update. | **Chosen by the owner** |
| B | Firebase Storage, full-quality originals | Needs the pay-as-you-go plan, another SDK and its own rules, and weaker offline uploads. | Rejected: cost and setup for quality nobody needs |
| C | Per-phone storage (IndexedDB) | Free, no setup, but the photos don't sync. | Ruled out: both of them need to see the receipts |

## The design

### Data

- Each receipt is its own document at `ledgers/main/receipts/{rid}`, where `rid` is a random id generated on the client, e.g. `Date.now().toString(36) + random`.
  - Fields: `full` (JPEG data URL, about 1600px long edge), `thumb` (JPEG data URL, about 320px long edge), `w`, `h`, `createdAt` (server timestamp), `by` (the signed-in user's email).
- The expense object gains two optional fields, `rid` and `rbytes` (see Storage budget). It's an ordinary ledger field, so it syncs, backs up and restores with everything else.
- **Size cap.** `full` must stay under about 700 KB as a data URL, leaving headroom under the 1 MiB document limit.
  - Encode at 1600px, JPEG quality 0.7.
  - If it's still too big, step quality down (0.6, then 0.5), then step the size down (1280px).
  - Give up with a readable error rather than write an oversized document.

### Storage budget

- **Expected volume:** about 10 receipts a week, kept forever (owner's answer).
- **Runway:** at a typical 300 to 450 KB per receipt (full plus thumb), that's about 3 to 5 MB a week, or 150 to 250 MB a year. The free 1 GiB, shared with the ledger, lasts roughly 4 to 6 years.
- **Size tracking.** Each expense with a photo also stores `rbytes`, the total characters written for that receipt's `full` and `thumb`. Summing `rbytes` across the ledger gives storage used without reading any photo.
- **Storage line.** More gets a line under the backup section: "Receipt photos: 212, about 84 MB of the free 1 GB". *(Builder's call.)*
- **Warning.** At 80% it turns yellow and adds: "Storage is getting full. Ask Claude to shrink older photos." Shrinking older photos is a later feature, not part of this build.

### Taking and attaching a photo

- **Scan receipt** (existing button): runs the OCR fill as today, and also keeps the photo, compressed, as the expense's pending receipt.
- **Add photo** (new button next to it): picks or takes a photo and keeps it as the pending receipt, without OCR.
- **The expense form** shows a thumbnail preview with **Replace** and **Remove** while a pending or existing receipt is attached.
- **When the expense is saved:**
  1. Write the receipt document first.
  2. Set `e.rid`.
  3. Then save the ledger as today.

  Firestore queues writes offline, so this works with no signal.
- **Editing an expense** shows its existing photo, which can be replaced or removed.
  - Replacing writes a new document and deletes the old one.
  - Removing deletes the document and clears `rid`.
- **Deleting an expense** also deletes its receipt document.
- **Not signed in** ("Working on this phone only"): photos can't be kept. Show the Add photo button disabled, with the line "Sign in to keep receipt photos." Scan receipt still runs the OCR fill. *(Builder's call, approved as part of the design.)*

### Finding receipts

- **The Receipts card.** The dashboard gets a new **Receipts** card for the period on screen, placed after the "Where the money went" section.
  - The card holds two folder tiles, **Diesel** and **Other**, each with a count ("3 receipts", "No receipts").
  - Week view uses the pay-week rules above. Month view uses the month's expenses, selected the same way `summarize` already does for months.
  - The counts come from the ledger alone (expenses in the period that have a `rid`), so they cost no photo reads.
- **Folder view.** Tapping a tile opens the folder: a header with the folder name, the paycheck or month label and a back button, then a grid of thumbnails, newest first.
  - Each thumbnail is labelled with the amount and the date.
  - Thumbnails load when the folder opens. Loading a folder reads only that folder's receipt documents.
- **Photo viewer.** Tapping a thumbnail opens the full photo, filling the screen with the amount, date, category and note under it, and a close button.
  - Esc closes it, and focus returns to the thumbnail that opened it.
- **The expense list.** The Expenses list on the dashboard shows a small receipt icon on expenses that have a photo. Tapping the icon opens the viewer.

### Security rules (the owner pastes these into the Firebase console)

The receipts subcollection needs the same access as `ledgers/main`. The existing rules live only in the console, not in this repo. The handoff gives the owner a snippet that mirrors whatever condition already guards `ledgers/main`, e.g.:

```
match /ledgers/main/receipts/{rid} {
  allow read, write: if <the same condition as ledgers/main>;
}
```

The app must fail softly until the rules are in place. A `permission-denied` on a receipt write shows "Receipt photo not saved: sharing isn't set up yet". The expense itself still saves.

## Left to the builder

- Whether `thumb` and `full` share a document or `thumb` lives in a lighter sibling document. Either is fine, as long as the folder grid doesn't download full-size photos.
- Image decoding: a canvas with `createImageBitmap` or an `<img>` fallback; handling EXIF orientation.
- The exact look of the tiles, grid and viewer, within the existing tokens and the 4px grid.
- Cleaning up orphaned receipt documents (e.g. a delete that failed offline) is optional. A stray document costs storage, never correctness.
- The wording of messages beyond the ones given here.
