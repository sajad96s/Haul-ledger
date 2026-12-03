# Haul Ledger: design guidelines

The look was polished on 2026-12-02 with the Hallmark design skill (audit in `.hallmark/before.txt`, fixes in commits `150350f` and `fcf4d6e`). New work keeps this look and reuses existing classes. The Hallmark "floor" rules in `.claude/skills/hallmark/SKILL.md` were applied and should keep holding (tokens only, visible focus rings, `overflow-x: clip`, sentence case, no tracked-caps labels).

## Branding

- Name: **Haul Ledger**. Icon: `icon.png.PNG` (also the header logo, 40px, radius 8px).
- Dark, iOS-style look.

## Colours (`:root` in `index.html`; no colour literals outside the token block)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0b0f14` | page; manifest theme |
| `--card` | `#151b23` | cards, segmented control |
| `--field` / `--field-line` | `#1b232d` / `#2a3441` | inputs |
| `--line` | `#222b36` | dividers |
| `--tabbar` | `#10161d` | tab bar |
| `--tx` / `--mut` | `#eef2f6` / `#8b97a5` | text / muted |
| `--blue` / `--fill` / `--focus` | `#0a9dff` / `#0070c9` / `#8fd3ff` | accents, filled buttons, focus ring |
| `--scan`, `--scan-tx`, `--scan-line` | `#12324a`, `#8fd3ff`, `#2b6a95` | dashed "Scan" buttons |
| `--green` `--red` `--yel` `--purple` `--orange` `--cyan` | `#30d158` `#ff453a` `#ffd60a` `#bf5af2` `#ff9f0a` `#64d2ff` | status and charts (iOS system colours) |
| `--hero-a/b` | `#0f5a2d` → `#1a8a47` | positive profit hero gradient |
| `--hero-neg-a/b` | `#5a1713` → `#8a2a24` | negative profit hero gradient |

## Type

`--font: -apple-system, Helvetica, Arial, sans-serif`. `h1` 22px; `h2` section heads 15px/600 muted, sentence case; `.big` 34px/700; `.mid` 22px/700; `.label` 13px muted.

## Components

`.card` (radius 16px, padding 16px), `.hero` / `.hero.neg`, `.grid2`, `.row` (label left, bold value right, divider), `.seg` segmented control (on = `--fill`), `.pnav` period navigation, `.btn`, `.btn.alt`, `.btn.scan` (dashed), inputs 16px (avoids iOS zoom), receipt `.tile`s, photo `.viewer` dialog.

## Layout

- **Phone:** content capped at `--measure: 560px`, bottom tab bar (Dashboard, Add Block, Add Expense, More).
- **Wide (≥1024px):** left sidebar (`--side` 220px, 180px at 1024–1279px), frame capped at 1280px, three-column dashboard, two-column forms and More. Phones must not change.

## Copy

Plain sentence case, specific labels that explain the business rule ("Delivery date (decides the pay week)", "Deadhead miles (empty miles to pickup)"). Notification text is short and friendly.
