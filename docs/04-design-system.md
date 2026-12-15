# Design System

All tokens live in `src/styles/variables.css` as CSS custom properties. Everything else — inline styles included — references these variables rather than hardcoding values, so a re-theme only means editing this one file (aside from a handful of semantic colors used ad hoc, e.g. green/red for P&L, which are documented below).

## Fonts and type scale

One family, **Plus Jakarta Sans**, for everything (`--font-body`; `--font-heading` points at the same font). It has open, friendly shapes that stay readable at small sizes, and tabular figures, so prices and percentages line up in columns. It is loaded with a `<link>` in `index.html`.

`body` sets `font-variant-numeric: tabular-nums`, so every number in the app uses fixed-width digits. There is no separate monospace font.

Font sizes come from a scale in `variables.css`, tuned against Stripe, Linear and Robinhood (15px body). Use the tokens in CSS (`font-size: var(--fs-sm)`) and in inline styles (`fontSize: 'var(--fs-sm)'`). Recharts axis ticks are SVG attributes, which can't read CSS variables, so they use plain numbers (12 or 13).

| Token | Size | Use |
|---|---|---|
| `--fs-2xs` | 11px | uppercase micro labels (the smallest text in the app) |
| `--fs-xs` | 12px | captions, secondary meta |
| `--fs-sm` | 13px | dense UI text, chips, table cells |
| `--fs-md` | 14px | body text in cards |
| `--fs-base` | 15px | default body, inputs |
| `--fs-lg` | 16px | card titles |
| `--fs-xl` | 18px | section headings |
| `--fs-2xl` | 22px | key figures |
| `--fs-3xl` / `--fs-4xl` / `--fs-5xl` | 26 / 32 / 40px | page-level numbers (balance, price) |

## Color tokens

```css
--bg:            #f4f5f8;   /* page background (cool light grey) */
--surface:       #ffffff;   /* cards, sidebar, header */
--surface-2:     #f1f3f7;   /* nested surfaces, inputs, hover */
--border:        rgba(15,23,42,0.08);   /* hairline dividers */
--border-md:     rgba(15,23,42,0.14);   /* visible borders, input outlines */
--text:          #0f172a;   /* primary text */
--muted:         #4f5b70;   /* secondary text */
--faint:         #7b8597;   /* tertiary text, placeholders, micro-labels */

--accent:        #2f5bea;   /* primary actions, active tab/pill */
--accent-soft:   #edf2ff;   /* active nav item background, focus ring */
--accent-strong: #2248c7;   /* hover on accent */
```

**Semantic (verdict) colors** — used for P&L, scores, and pass/fail states:

```css
--green:         #16a34a;  --green-bg:  #f0fdf4;  --green-border: #bbf7d0;  --green-text: #15803d;
--yellow-bg:     #fefce8;  --yellow-border: #fef08a;  --yellow-text: #92400e;
--red:           #dc2626;  --red-bg:    #fef2f2;  --red-border:   #fecaca;  --red-text:   #b91c1c;
```

`variables.css` also has tokens for the other hues the score and badge cards use (`--yellow`, `--orange`, `--blue`, `--purple`, `--indigo`, `--cyan`, …), card text (`--ink`, `--text-2`, `--text-3`), translucent shades (`--shade-4` … `--shade-12`), the dark tooltip background (`--tooltip-bg`) and the gauge (`--gauge-track`, `--gauge-needle`).

`src/features/market/metricsSummary.ts` and `assessmentEngine.ts` still return light-theme hex colors. Components pass them through `themeColor()` (or `alpha()` for a translucent tint) from `src/lib/theme.ts`, which swaps a known hex for its token.

## Dark mode

- `[data-theme='dark']` in `variables.css` overrides every color token. Light values are the defaults in `:root`.
- `src/lib/theme.ts` owns the theme: `useTheme()` for components, `setTheme()` to change it. The choice is saved in `localStorage` (`sc_theme`); until then the app follows the system setting and reacts when it changes.
- An inline script in `index.html` sets `data-theme` before the first paint, so there is no flash of the wrong theme.
- The toggle (`src/components/ui/ThemeToggle.tsx`) sits in the header next to the notification bell, on every screen size.
- Chart props (Recharts) take plain values where possible: use `useChartColors()` for grid, tick, tooltip and up/down colors.
- New code: use tokens, never literal hex or `rgba(0,0,0,…)`, or it will look wrong in one of the themes.

## Layout tokens

```css
--sidebar-w:     256px;  /* fixed sidebar at 1024px and up */
--header-h:      64px;
--bottom-nav-h:  64px;   /* tab bar below 1024px */
--r:          10px;   /* standard card/button border-radius */
--r-lg:       14px;   /* larger cards, modals */
```

Beyond these two named radii, components reach for whatever curve fits the element: small chips/badges commonly use `999px` (a true pill/stadium shape — this is deliberate wherever something reads as a "tag" or "toggle," like the metric category pills or trade-side badges) or `50%` for perfect circles (avatars, status dots).

## Navigation

- **1024px and up:** fixed white sidebar (`components/Sidebar.tsx` + `Sidebar.module.css`) with the four tabs, the folder list and the account.
- **Below 1024px:** the tabs move to a bottom tab bar (`components/BottomNav.tsx`); the sidebar becomes a drawer opened by the header's menu button and holds folders and the account. The tab list lives in `lib/nav.ts`.

New components get a CSS Module next to them (`Name.module.css`) that uses the tokens above. The global files in `src/styles/` are being folded into modules step by step.

## Layout patterns

- **Cards**: `background: var(--surface)`, `border: 1px solid var(--border)`, `border-radius: var(--r)`, with an optional colored `border-top` (never `border-left`) as a status accent — `border-left` on a flex child renders outside the box and visibly bleeds into the gap between sibling cards when the parent uses `gap`; `border-top` doesn't have this problem.
- **Two-up card grids** (e.g. Adoption Check / Terminal Red Flag): `display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); align-items: stretch` — side-by-side when there's room, stacks on narrow screens, and `align-items: stretch` (not the default `start`) keeps both cards the same height regardless of text length.
- **No horizontal scrolling, anywhere, on any screen size.** This was a deliberate late fix — several places used to be `<table>`s in an `overflow-x: auto` wrapper, which forces horizontal swiping on mobile. These were rewritten as expandable/wrapping flex or grid layouts instead (see Portfolio's "Your Assets" rows and the Network tab's holdings view for the pattern to follow if adding a new data table).
- **Mobile-first stat rows**: multi-stat headers (like the Network tab's profile stats) use a fixed-column CSS grid (e.g. `repeat(2, minmax(0,1fr))`) rather than a `flex` row with a fixed `gap` — flex rows of 4+ items squeeze unpredictably at narrow widths, a grid degrades predictably.

## Interaction patterns

- **Tooltips/info buttons**: a small circular "i" button (`18–24px`, `border-radius: 50%`) that toggles a floating explanation box on click (not hover — better for touch). Every tooltip closes on outside click via a `mousedown` listener on a wrapper `ref`. Used by `MetricsGrid` (metric explanations) and `TechnicalSignalCard` (RSI/SMA/volume explanations) — same pattern, reused independently in each file rather than extracted into a shared component (a reasonable future refactor if a third use case shows up).
- **Category/segment pills**: `border-radius: 999px`, active state = solid `var(--accent)` background with white text, inactive = `var(--surface-2)` background with a `var(--border-md)` outline.
- **Expandable rows**: click the whole row (not just a chevron icon) to expand; chevron (`▲`/`▼`) is a visual indicator, not the only click target. Used throughout Portfolio's asset rows and Network's user rows.
- **Modals**: fixed-position overlay, `rgba(245,244,241,0.88)` background with `backdrop-filter: blur(8px)`, centered card with `box-shadow: 0 8px 40px rgba(0,0,0,0.10)`. See `ListModal` in `src/features/network/NetworkPage.tsx` for the canonical implementation.

## What to avoid

- Don't hardcode hex colors for anything that already has a token — reach for `var(--text)`/`var(--muted)`/`var(--faint)` before a literal hex.
- Don't use `border-left` for card accents (see above).
- Don't build a new data table with `overflow-x: auto` — use an expandable-row or wrapping-flex pattern instead.
- Don't introduce Tailwind or styled-components. Styles are CSS Modules plus the global tokens in `variables.css`.
