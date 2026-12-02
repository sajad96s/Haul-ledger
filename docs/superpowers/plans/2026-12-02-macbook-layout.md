# MacBook Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At 1024px and wider, Haul Ledger shows a left sidebar, a three-column dashboard, two-column forms, a two-column More screen, a wide receipt grid and a height-fitting photo viewer. Phones stay exactly as they are.

**Architecture:**
- Nearly all of it is one `@media (min-width:1024px)` block in `index.html`.
- Markup changes only add wrapper `<div>`s with classes, so wide screens can place them with CSS grid areas. The order in the source stays the same, so phones render as today.
- `#dbody` becomes `display:contents` on wide screens, so the rendered dashboard sections become grid items of `#dash`.

**Tech Stack:**
- The app: vanilla HTML, CSS and JS in `index.html`.
- Tests: `node:test` and Playwright, reusing `tests/helpers.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-02-macbook-layout-design.md`

## Global Constraints

- Breakpoint: `min-width: 1024px`. Below it, every screen renders as today.
- Frame: sidebar plus content is capped at 1280px and centred. At 1920px only the margins grow.
- The sidebar is about 220px wide and holds the same `<nav class="tabs">` buttons and `show()` calls, restyled. The logo and "Haul Ledger" go at the top; `#sync` goes at the bottom.
- Dashboard columns:
  1. The period controls (toggle and arrows), net profit, revenue and expenses, arriving, the add buttons, the target, and the stats rows.
  2. Profit trend, where the money went, receipts.
  3. Income, then expenses.
- Forms: the media controls in the left column, the fields in the right, and the buttons spanning the bottom. More: its cards in a two-column grid, in their current order.
- Receipt grid: tiles of about 160px filling the width. Viewer: the photo fits the window height.
- The sign-in screen is unchanged.
- The Hallmark floor holds: tokens only, the 4px grid, `:focus-visible`, `overflow-x: clip`, and the capped container. Image grid tracks use `minmax(0,1fr)` or a `minmax(160px,1fr)` floor. `node .claude/skills/hallmark/scripts/sloplint.mjs index.html --genre modern-minimal --render --scope app` ends with `0 FAIL` and no new unwaived REFLEX. Its render tier captures 1280, 1440 and 1920.
- All 28 existing tests in `tests/receipts.test.mjs` still pass. They run at 375px, so they are the phone regression suite.
- Test command: `node --test tests/*.test.mjs`.

## Review Focus

1. **A window between 1024 and 1280px**, such as a MacBook Air or a split screen at 1024×700: no horizontal scroll, and no column narrower than 240px. Tested in Task 2.
2. **The sign-in overlay on a wide screen** must cover the sidebar, so no tab can be clicked before signing in. Tested in Task 1.
3. **A busy month** (30 expenses): column 3 scrolls inside itself, while the page doesn't scroll and columns 1 and 2 stay visible. Tested in Task 2.
4. **A short window** (1440×600): every stat row can still be reached. Tested in Task 2.
5. **The phone section order** is unchanged after the dashboard markup changes. Tested in Task 2.

---

### Task 1: The frame and the sidebar

**Files:**
- Modify: `index.html`. CSS only: add the wide `@media` block. The header, `nav.tabs` and `#sync` keep their markup.
- Create: `tests/layout.test.mjs`
- Modify: `tests/helpers.mjs`. `openApp` gains `height = 812`, which is passed to the viewport.

**Interfaces:**
- Produces: the `@media (min-width:1024px)` block that later tasks append to, and the CSS custom property `--side: 220px` on `:root`.
- In `tests/layout.test.mjs`: a `seedTypicalWeek(page)` helper that later tasks reuse. It seeds 3 blocks and 10 expenses in the current week through `page.evaluate`, sets the target, fee and ELD values, and calls `render()`. Copy the date approach from `seedWeek` in `receipts.test.mjs`.

- [ ] **Step 1: Write the failing tests** in `tests/layout.test.mjs`
  - `wide: tabs become a left sidebar`. At 1440×900, the `nav.tabs` box has `x < 40`, `width` between 200 and 260, and `height > 600`; the `#t-more` top is greater than the `#t-dash` top; `#sync` bottom > 800; the `#logo` top < 60 and its x falls inside the nav box.
  - `wide: frame is capped at 1280 and centred`. At 1920×1080, the nav box `x >= 320`, the `#dash` box right edge `<= 1600`, and `document.documentElement.scrollWidth === 1920`.
  - `wide: sign-in overlay covers the sidebar`. At 1440×900 with `signedIn: false`, after `$('login').className='login'`, `document.elementFromPoint(100, 400)` is inside `#login`.
  - `narrow: tabs stay at the bottom`. At 375×812, the `nav.tabs` box top > 700 and width === 375.
- [ ] **Step 2: Run** `node --test tests/*.test.mjs`. Expected: the 3 `wide:` tests FAIL; `narrow:` passes, which pins today's phone layout.
- [ ] **Step 3: Implement** the frame and sidebar in the wide block.
  - Lay out the body as a capped, centred frame with a left gutter of `--side` plus a gap.
  - Make the nav fixed, vertical, full height, aligned to the frame's left edge: `left: max(16px, calc((100vw - 1280px)/2 + 16px))`.
  - Lay the header out at the top of the sidebar, with `#sync` pinned at its bottom.
  - Tab buttons are left-aligned rows, at least 44px tall.
  - Leave `.login` covering everything (`z-index` above the nav).
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass, 28 + 4. Then run sloplint. Expected: `0 FAIL`.
- [ ] **Step 5: Commit** with the message "Wide screens: sidebar and capped frame".

---

### Task 2: The three-column dashboard

**Files:**
- Modify: `index.html`.
  - `#dash` markup: wrap `.seg` and `.pnav` in `<div class="d-period">`.
  - `render()`: wrap each section in its own `<div>`:
    - `.d-money`: the hero, `grid2` stats, arriving, add buttons, target and stats rows
    - `.d-trend`: the "Profit trend" h2 and card
    - `.d-inc`: "Income"
    - `.d-exp`: "Expenses"
    - `.d-where`: "Where the money went"
    - `.d-rcpt`: "Receipts"

    Keep today's order in the source.
  - The wide block: grid areas on `#dash`, and `#dbody{display:contents}`.
- Test: `tests/layout.test.mjs`

**Interfaces:**
- Consumes: `seedTypicalWeek(page)` and the wide block from Task 1.
- Produces: the section classes `d-period`, `d-money`, `d-trend`, `d-where`, `d-rcpt`, `d-inc` and `d-exp`.
- Layout: column 1 is `d-period` then `d-money`; column 2 is `d-trend`, `d-where`, `d-rcpt`; column 3 is `d-inc` then `d-exp`. Each column is as tall as the viewport minus the page padding, and scrolls inside itself (`overflow-y:auto`) only when its content doesn't fit.

- [ ] **Step 1: Write the failing tests**
  - `wide: dashboard is three columns`. At 1440×900 with a typical week, the x of `.d-money` < the x of `.d-trend` < the x of `.d-inc`, and the tops of `.d-period`, `.d-trend` and `.d-inc` are within 8px of each other.
  - `wide: typical week fits at 1440x900`. `scrollingElement.scrollHeight <= 900`. Columns 1 and 2 have no internal overflow (`scrollHeight <= clientHeight + 1` on the column elements). The bottom of `.d-rcpt` is `<= 900`.
  - `wide: busy month scrolls inside column 3`. With 30 expenses this month and `setMode('month')`, the page `scrollHeight <= 900` and column 3 has `scrollHeight > clientHeight`.
  - `wide: short window keeps every stat reachable`. At 1440×600, after `scrollIntoViewIfNeeded()` on the last `.d-money .row`, its box sits fully inside the viewport.
  - `wide: 1024 window has no sideways scroll`. At 1024×700, `scrollWidth <= 1024`, and the widths of `.d-money`, `.d-trend` and `.d-inc` are each `>= 240`.
  - `narrow: dashboard order unchanged`. At 375×812 with a typical week, the h2 texts in DOM order and the top-to-bottom order are both `['Profit trend, last 6 weeks', 'Income', 'Expenses', 'Where the money went', 'Receipts']`, and every `.d-*` element is full width (`width >= 343`).
- [ ] **Step 2: Run** `node --test tests/*.test.mjs`. Expected: the five `wide:` tests FAIL, and `narrow: dashboard order unchanged` passes, pinning the phone order.
- [ ] **Step 3: Implement** the wrappers and the grid.
  - Columns go about 1fr, 1fr, 1fr with a 16px gap.
  - Wide screens only may tighten card padding and stat-row spacing (on the 4px grid) so that column 1 fits at 900px. Phone values stay the same.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`, then sloplint. Expected: all pass, and `0 FAIL`.
- [ ] **Step 5: Commit** with the message "Wide screens: three-column dashboard".

---

### Task 3: Forms, More, receipt grid and viewer

**Files:**
- Modify: `index.html`.
  - Expense form: wrap into `<div class="f-media">` (title, scan and photo buttons, file inputs, `#eScan`, `#eNoPhoto`, `#eRcpt`), `<div class="f-fields">` (the label and input pairs), and `<div class="f-acts">` (`#eBtn`, `#eCancel`).
  - Block form: the same three wrappers.
  - More: wrap each `h2` and the card(s) that follow it in `<div class="m-sec">`. The two Truck cards share one `.m-sec`.
  - The wide block: the rules for all of the above, plus `.rgrid` and the viewer.
- Test: `tests/layout.test.mjs`

**Interfaces:**
- Consumes: the wide block from Task 1, and `seedWeek`-style receipt seeding (copy its approach).
- Produces: the classes `f-media`, `f-fields`, `f-acts` and `m-sec`.
- Layout:
  - Forms: a two-column grid with areas `media fields` / `acts acts`.
  - More: `#more` becomes a two-column grid of `.m-sec`, in source order.
  - `.rgrid`: `repeat(auto-fill, minmax(160px, 1fr))`.
  - Viewer: `#vImg img` gets `max-height: calc(100vh - <header and padding>)`, `width: auto`, `max-width: 100%`, centred. `.vbox` widens to the frame.

- [ ] **Step 1: Write the failing tests**
  - `wide: expense form is two columns`. At 1440×900 after `show('exp')`, the x of `#eAddPhoto` < the x of `#eAmt`, the top of `#eAddPhoto` < the bottom of `#eAmt`, and the width of `#eBtn` is `>= 600`.
  - `wide: block form is two columns`. The x of the `#block .btn.scan` < the x of `#bId`.
  - `wide: More cards sit in two columns`. After `show('more')`, the first two `.m-sec` have different x, and their tops are within 8px.
  - `wide: receipt grid fills the width`. With 8 Other receipts this week, after `click('#tOther')`, the count of `.thumb` sharing the first tile's top is `>= 5`.
  - `wide: viewer photo fits the window height`. With a 900×1600 receipt image, after opening the viewer, the `#vImg img` box bottom is `<= 900` and its height is `>= 600`.
  - `narrow: forms and More unchanged`. At 375×812, `#eAddPhoto` and `#eAmt` share the same x as the card content, `#eAmt` is below `#eAddPhoto`, and the first two `.m-sec` share the same x.
- [ ] **Step 2: Run** `node --test tests/*.test.mjs`. Expected: the five `wide:` tests FAIL and `narrow:` passes.
- [ ] **Step 3: Implement** the wrappers and the wide rules above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`, then sloplint. Expected: all pass, and `0 FAIL`.
- [ ] **Step 5: Commit** with the message "Wide screens: two-column forms and More, wide receipts and viewer".
