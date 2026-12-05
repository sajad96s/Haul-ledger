# Haul Ledger: project overview

## What the app is

Haul Ledger is a private, iPhone-first web app (PWA) for a box-truck business that runs Amazon Relay blocks. It is a shared ledger for **blocks, fuel and expenses** that shows what each **Friday paycheck** will be, profit against a weekly target, where the money went, and truck maintenance due by mileage. The owner and their wife share one ledger through Firebase.

- Live URL (from `docs/push-setup.md`): https://sajad96s.github.io/Haul-ledger (GitHub Pages, from `main`). *Hosting settings could not be checked from the AI session.*
- The whole app is one file, `index.html` (vanilla HTML/CSS/JS, no build step).

## Who it is for

The owner (the driver/operator) and their wife, on iPhones; the owner also on a MacBook (wide layout). Only the two emails in the published Firestore rules can use the shared ledger.

## Features (verified in the code and tests)

Four tabs: **Dashboard, Add Block, Add Expense, More**, plus a Receipts screen.

- **Dashboard** for a week or a month (This Week / This Month, previous/next): net profit hero (green when positive, red when negative), profit target status, "Payday Friday …" showing which blocks and fuel make up that check, income, expenses, "Where the money went", profit trend for the last 6 weeks or months, receipt folders.
- **Pay-week logic (must be preserved):** blocks belong to Amazon's week (Sunday to Saturday, by delivery date); fuel (Diesel or anything on the fuel card) belongs to the fuel-card week (Thursday to Wednesday). Both settle on the Friday after the block week ends (`payday()`, `fuelPayday()`). Example in the code: the Dec 4 check = blocks Nov 22–28 minus fuel Nov 26–Dec 2.
- **Add Block:** block ID, start date, delivery date, paid miles, deadhead miles, payout. **Scan Relay screenshot** fills the form with Tesseract.js OCR.
- **Add Expense:** category, date, amount, gallons (optional, price per gallon computed), paid how, note. **Scan receipt** fills the form and keeps the photo.
- **Receipt photos:** one per expense, compressed (cap 700,000 characters), stored in Firestore so both phones see them; folders **Diesel** and **Other** per pay week; photo viewer; storage used shown in More.
- **More:** shared ledger sign-in, weekly profit target, company fee % taken from block payouts, ELD device fee per week, fixed costs (weekly/monthly), truck odometer and mileage-based maintenance services ("done" resets), notifications, backup (export, copy, restore from file or pasted text).
- **Sharing:** Firebase email/password sign-in; one shared ledger document `ledgers/main`.
- **Evening reminder (push):** at 8 p.m. Pacific, each phone that turned it on gets "Nothing logged today…" or "Anything else from today?", plus a line for each service within 500 miles of due or overdue. Sent from GitHub Actions. One-time owner setup: `docs/push-setup.md`.
- **Wide (MacBook) layout** at 1024px+: sidebar, capped frame, three-column dashboard, two-column forms and More, wide receipts and viewer.

Each block and the week and month dashboard show rate, cost, and profit per mile. Cost and profit include deadhead miles and all applicable ledger costs. Block figures estimate each block's share of period costs.

## Requirements the owner has stated (from `docs/superpowers/specs/`)

- Free: Firebase Spark plan, GitHub Actions free minutes.
- The look doesn't change when features are added; reuse `.card`, `.label`, `.btn`.
- Must not break or slow ledger sync; must not change dashboard numbers or the backup file.
- Backups stay numbers-only; one photo per expense.
- Phones unchanged by the desktop layout.

## Truck repairs

Owner (Dec 4 2026): track "the things I fixed and the things that I need to get fixed", prioritised by what is an automatic DOT violation, with prices he enters, a way to ask the shop for an estimate, and upload of the estimate or invoice so the app reads it. Planned date on each repair. See `docs/superpowers/specs/2026-12-04-truck-repairs.md`.

## Company statement import

The owner approved weekly pay and fuel statement review for truck 2008. Keep both originals on the importing phone and organize them under Receipts by Friday paycheck. Read PDFs or screenshots in the browser, show the two statement periods and expected deposit, and require a deliberate action for each ledger change. Use only invented data for development and testing.

## Vision

As far as the repo shows: one place where both partners log every block and expense, see exactly what Friday's paycheck will be, stay on top of profit and truck maintenance, and get nudged daily so the ledger stays complete.

**Unverified:** no written long-term roadmap exists. Ask the owner before starting new features.
