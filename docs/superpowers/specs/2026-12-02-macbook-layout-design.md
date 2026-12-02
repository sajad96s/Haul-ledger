# MacBook layout: design

Date: 2026-12-02 · Status: draft, for approval · Scope: `index.html`

## Intent

The owner wants to do everything they do on the phone on a MacBook too, and see more at once without scrolling. Today, wide windows show the phone layout: a centred 560px column with the tabs pinned to the bottom.

## Goals

- On a MacBook-sized window, a whole week's dashboard fits on one screen at 1440×900 without scrolling, for a typical week (a few blocks, up to 10 expenses).
- Every phone feature works the same on the laptop, with the same navigation.
- The forms, More, receipt folders and the photo viewer use the width.

## Non-goals

- Changing anything on phones. Below the breakpoint, every screen looks and behaves exactly as today, in the same order.
- New features, a split view, or keyboard shortcuts.
- A separate tablet design. Windows between phone and laptop width keep the phone layout.

## Anti-goals

- The phone layout must not regress. The 28 receipt tests and the Hallmark floor must still pass.

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | A sidebar for navigation, a three-column dashboard, two-column forms, and a grid for More | Mostly CSS. Navigation stays exactly like the phone. | **Chosen by the owner** |
| B | A split view, with the dashboard always on the left and the current task on the right | Totals update beside the form, but it's a bigger behaviour change with more code paths, and the dashboard gets less width | Rejected: less dashboard visible, more risk |
| C | Just widen the column and keep the bottom tabs | Cheapest, but the bottom tabs feel odd on a laptop and little fits at once | Dropped while sketching |

## The design

- **Breakpoint:** 1024px and wider. *(Builder's call.)* Below it, nothing changes.
- **Page frame:** the content is capped at 1280px and centred. At 1920px only the margins grow.
- **Sidebar:**
  - The four tabs (Dashboard, Add Block, Add Expense, More) move from the bottom bar to a fixed left sidebar, about 220px wide. The logo and "Haul Ledger" sit at its top and the sync status at its bottom.
  - It's the same `<nav>` with the same buttons and `show()` calls, restyled.
  - The active screen is shown the same way as on the phone.
- **Dashboard, in three columns:**
  1. **This period's money:** the week/month toggle, the period arrows, net profit, revenue and expenses, arriving, the add buttons, the target, and the stats rows.
  2. **Pictures:** profit trend, where the money went, receipts.
  3. **Lists:** income, then expenses.

  The week/month toggle and period arrows sit at the top of column 1. *(Builder's call; they could also go in a full-width bar above the columns if that reads better.)*

  The phone order is unchanged. Grouping the sections must not reorder them on phones; CSS grid areas on wide screens are the expected way.
- **Forms** (Add Block, Add Expense): two columns. The scan, photo and preview controls go in the left column; the fields go in the right, in their current order. The Save and Cancel buttons span the bottom.
- **More:** the settings cards sit in a two-column grid, in their current order.
- **Receipt folders:** the thumbnail grid fills the width at about 160px per tile.
- **Photo viewer:** the photo is shown as large as the window allows, fitting the height, with the details beside or below it.
- **Sign-in screen:** unchanged, a centred card.

## Left to the builder

- Exact column widths and gaps, within the 4px grid and existing tokens.
- Whether lists that are still long scroll within their column, or the page scrolls. The goal is the typical week fitting on one screen, not a hard no-scroll rule.
- Exact breakpoint tuning between 1024 and 1280px.
