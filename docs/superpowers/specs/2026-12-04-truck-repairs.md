# Truck repairs — design

_Owner request, 2026-12-04 (voice): keep track of the repairs already done and paid for and the repairs still needed, from the shop's invoice and the list the shop sent by WhatsApp. "Look on the DOT website, see which one is automatic violation, list them as priority", keep a price on each that he types in, give him a way to ask the shop for an estimate ("I need to fix these things in a couple of weeks"), and let him upload the estimate or invoice the shop sends back so the app reads it. Owner agreed to add a planned date on each repair and said "Build it."_

## Where

More → Truck and maintenance → **Repairs** card (summary line) → **Open repairs** page. Nothing changes on the dashboard.

## What it does

- **To fix**, grouped by priority:
  1. **Could put you out of service** (red): flat or leaking tire, ineffective lug nuts, worn suspension bushings, exhaust leak near the cab, steer-tire sidewall cut, audible air leak at a brake chamber.
  2. **Could get a ticket** (yellow): class 3 oil leaks, loose wiring, brakes, tire wear, loose body panels and lights.
  3. **Keep an eye on** (gray): class 1–2 sweats and seeps.
  Priority is suggested from the wording (`repPriority`) using the CVSA North American Standard Out-of-Service Criteria (tires 12, wheels 14, suspension 11, exhaust 6, brakes 1) and 49 CFR 396.5 / 393.28. The owner can change it. The page says the rules are a guide, not a legal ruling, and the mechanic has the final say.
- Each repair has a **price** he types (or an estimate fills), a **planned date** (shown red when past), and a note. The summary shows how many are open, how many could put the truck out of service, the total of priced repairs, and how many have no price.
- **Add shop list**: a screenshot (read with the existing Tesseract scanner) or PDF of the shop's list. One repair per line; lines starting in lower case join the line above (WhatsApp wrapping); times and chat clutter dropped. Review screen with ticks before anything is added. Lines that match a job on an invoice already saved go straight under Fixed (untick to keep them under To fix). Uploading the same invoice again replaces the saved one.
- **Ask for estimate**: tick repairs (the unpriced "out of service" ones are pre-ticked, or the "ticket risk" ones when there are none — owner: "automatically ask for estimate for high priority fixes"), optional "done by" date, editable message, then Send (share sheet), WhatsApp, Text or Copy.
- **Upload estimate or invoice**: PDF (existing PDF.js reader) or screenshot. Reads the shop, number, date, total and each job with its subtotal (LTEK-style "Description" tables, or any line ending in a dollar amount).
  - **Invoice**: open repairs that match a job are pre-ticked; saved ticks move to **Fixed** under that invoice. Optional tick to also add the total as a Maintenance expense (off by default, to avoid double-counting).
  - **Estimate**: each job is matched to an open repair (its price) or added as a new repair, or skipped.
- **Fixed**: invoices with their jobs and total, the repairs each one fixed, and repairs marked fixed by hand (date and optional cost; a cost is also logged as a Maintenance expense, like services).

## Data

New synced list `repairs` in `ledgers/main` (also `hl_repairs` on the phone and in backups). Items `{kind:'item', name, pri, status, price, due, note, added, done, cost, visit, est}`; shop papers `{kind:'visit', vid, doc, date, shop, no, total, jobs}`. Uses the existing row-level sync (`syncLists`). No Firestore rules change. Shop files are not stored.

## Not doing (yet)

- Keeping the PDF or screenshot itself.
- Setting money aside each week for coming repairs.
- Linking repairs to the mileage-based services.
