---
name: Tennis Elbow Hub
description: Flat scoreboard-style community hub for Tennis Elbow 4 players
colors:
  emerald: "#10B981"
  ball: "#BEF264"
  score: "#FFFFFF"
  big-point: "#FFB02E"
  background: "#0E1113"
  surface: "#161B1E"
  tone-2: "#1E2529"
  tone-3: "#273036"
  border: "#2B343A"
  border-strong: "#46535B"
  ink: "#E4E8EB"
  ink-secondary: "#9CA3AF"
  error: "#FF8A7A"
  warning: "#FFB454"
  surface-hard: "#4F95FF"
  surface-clay: "#E87448"
  surface-grass: "#8CC152"
  surface-indoor: "#E0AF4E"
  discord: "#5865F2"
typography:
  display:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "3.75rem"
    fontWeight: 700
    lineHeight: 1
  headline:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.25
  section:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "12": "48px"
components:
  button-primary:
    backgroundColor: "{colors.emerald}"
    textColor: "{colors.background}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.tone-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input:
    backgroundColor: "{colors.tone-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  nav-cell:
    textColor: "{colors.ink}"
    padding: "0 16px"
    height: "52px"
---

# Design System: Tennis Elbow Hub

One dark theme, one typeface, one scale. The values live in `frontend/src/assets/styles/variables.css`, the shared pieces in `components.css`. `frontend/src/assets/styles/tokens.test.ts` fails when a style leaves the scale, gives a card a third padding, reserves height by screen size without a reason, uses an undefined variable or brings back `data-theme`.

## Overview

**Creative North Star: "The Scoreboard"**

A flat, dense, tool-like hub. Surfaces are separated by tone steps, not shadows. Each colour has one job, so the eye lands on the match first and on the menu last.

There is only a dark theme. The light theme was removed on 2026-12-23 at the owner's request.

## Colors

The palette is "Pro Scoreboard", chosen by the owner on 2026-12-23: a neutral near-black that sits well with every court, and emerald as the brand.

| Job | Token | Where, and nowhere else |
|---|---|---|
| Score | `--color-score` | points and the games of the set being played; at least 7:1 |
| Ball | `--color-ball` | who serves, and the number that just went up |
| Live and current | `--color-brand-live`, `--color-brand-primary` | live dot, the line under the current page, links, primary button |
| Big point | `--color-break-point` | break, set and match point |
| Court | `--color-surface-*` | 3px top edge and small label of a match card |
| Ink, ink-secondary | `--color-text-primary`, `--color-text-secondary` | names and titles; ELO, finished sets and other details |
| Depth | background, surface, tone-2, tone-3 | page, card, control, selected. Lighter is closer |

- **Never tint a score or its box** with the colour of the court.
- **One loud colour.** The ball yellow stops working if it is also on buttons, filters or charts.
- Text on emerald is `--color-text-inverse`, never white (2.5:1).

## Typography

Inter for everything (400 to 700). System monospace only for paths, scores in the match analysis and outfit codes.

| Role | Token | Size | Weight | Use |
|---|---|---|---|---|
| Display | `--font-size-display` | 32 to 60px | 700 | home hero only |
| h1 | `--font-size-2xl` | 32px | 700 | one per page |
| h2 | `--font-size-xl` | 24px | 700 | sections |
| h3 | `--font-size-lg` | 20px | 700 | cards and subsections |
| h4 to h6, body | `--font-size-base` | 16px | 700 / 400 | default text |
| Small | `--font-size-sm` | 14px | 400 to 600 | controls, dense text |
| Label | `--font-size-xs` | 12px | 500 to 700 | tags, badges, table meta |

Heading sizes come from `base.css`. Components do not restyle headings.
Line heights: 1.25, 1.5, 1.75. Letter spacing: `tight` for large titles, `wide` for small capitals.

## Layout

- **Spacing:** six steps, 4, 8, 12, 16, 24 and 48px (`--space-1` to `--space-12`). Only 1px and 2px are allowed as literals, for hairlines and optical nudges. 32 and 64px left on 2026-12-25: swapping them for 24 and 48 broke nothing on any public page.
- **One step per job.** Blocks, cards and pages use the name of the job, not the number:

| Job | Token | Size |
|---|---|---|
| Between the parts of a control or a line | `--gap-control` | 8px |
| Between controls, and between a title and its content | `--gap-group` | 16px |
| Inside a card or a row | `--pad-card` | 16px |
| Inside a panel that is the page (account, legal, contact) or a window | `--pad-panel` | 24px |
| Between cards and between blocks | `--gap-block` | 24px |
| Between sections of a page | `--gap-section` | 48px |

- 4 and 12px are only for the inside of controls and dense rows.
- **Height comes from the content.** Never reserve it with `vh` or `svh`: it turns into empty space on a tall screen. The few exceptions are listed with their reason in `tokens.test.ts`.
- **Exceptions:** the live tab of `/live` keeps its own spacing.
- **Content column:** 1200px, side padding 24px (16px at 768px and below). Narrow columns: 800px (guides, legal), 640px (contact), 420px (accounts).
- **Page header:** `h1`, then `.page-lead`, then an optional `.page-intro`. Left aligned.
- **Header:** a floating bar of cells, 52px (48px on phones), sticky. What does not fit moves into More.

## Elevation & Depth

Flat, except inside the live court. Only floating layers (header, menus, modals, toasts, cookie and promo cards) use `--shadow-lg` or `--shadow-xl`.

## Shapes

4px (tags, selected tab), 8px (controls), 12px (cards and modals), full (chips, badges).

## Components

- **Buttons:** `.btn` plus `.btn-primary`, `.btn-secondary`, `.btn-ghost` or `.btn-danger`. 40px tall; `.btn-sm` 32px, `.btn-lg` 48px. One primary per view.
- **Segmented control:** `.seg` for one choice out of a few (tabs, modes, periods, tours). The current item carries `aria-pressed="true"`, or `aria-current="page"` on links. It scrolls sideways on phones.
- **Chips:** `.chip` for tag filters that wrap onto several lines.
- **Filter panel:** `.filters-bar` with `.filter-group`, `.filter-label`, `.filter-input`, `.filter-select`, `.filter-pair`.
- **Account pages:** `.auth-page`, `.auth-card`, `.auth-links`.
- **Focus:** a global 2px accent outline (`base.css`).
- **Header (signature):** one bar at every width, like the score on television. The first cell is the live count. The current page has a thin emerald line and no filled cell: a filled one draws the eye more than the court does.
- **Scoreboard match card (signature):** status and court surface, with its pace (Slow, Medium or Fast) when the exact court is known, players with ELO, sets and current point in a tonal box, win probability bar in greys, footer with the game log button. The number that just went up turns ball yellow for 2.5 s (`lastPoint.ts`). In the list, set and match points replace the LIVE label; break points are too frequent to call out there. The LIVE dot does not pulse: a pulsing shadow repaints the page all the time and cost more processor than the players on the court. On `/live` the whole card is a button that puts the match on court: one real button stretched over the card, with names, win probability and Game log above it.
- **Game log button:** `GameLogButton.vue`, a tinted button (`.btn-tinted`) with its own icon, the same on cards and results. A whole result card opens its log.
- **Game log (signature):** `MatchDetailModal.vue`. From the top: the scoreboard, the sets, one column per game towards who won it (taller means more points, amber outline means break), the points of the chosen game in the row of who won them, and three totals. It opens on the game being played. Player 1 is white and player 2 sky (`--color-log-player-2`). On phones it comes up from the bottom.
- **Match board (home):** `MatchBoard.vue`. Always the same number of rows: live matches, then up to two players waiting for an opponent, then the last finished ones. So it is never empty and nothing moves when a match ends. A finished match opens its game log.
- **Live court (signature):** one match drawn as a 3D court (`frontend/src/components/court/`). It is the only realistic, lit piece in a flat interface, so there is one per page. See below.

Known exceptions with their own controls: the bracket set buttons, the guide editor toolbar and the admin tables.

## Live court

- **It is a scoreboard, not a match broadcast.** Everything on it comes from the feed: surface, points on the floor, who serves and into which box, break, set and match points. The painted numbers stay readable at all times.
- **The players act out the score** (`players.ts`), by the owner's choice of 2026-12-24. Who serves, from which side and who wins each point are exact. The rally is a recreation: it goes on until the feed moves, so it never tells a result early, and the painted number waits for the ball 1.6s at most. When points are missed nobody celebrates. There is a pause button, and no players on the home page.
- **Meaning of the light:** the half of the player with the big point lights up and the other half dims, more for set and match points. Break, set and match points are amber (`--color-break-point`).
- **Unknown surface:** grey court. Never guess hard.
- **On `/live`** it sits above the list, 324px tall. On phones the score comes first and the court goes under it, 363px in all: the next match must still show its score on a 390 × 844 screen.
- **On the home page** it builds itself as the page scrolls, by the owner's choice of 2026-12-25. The scroll itself is never taken over. What it scrolls past is the match board and the most active players: never give it distance with empty space. It is 720px tall at most, so a tall screen still leaves enough scroll to finish it.
- **Motion:** the players, at 60 pictures per second and 30 on phones, plus a slight camera shift that follows the mouse. It draws nothing when paused or off screen.
- **Fallback:** a still with the same names, points and notes when there is no WebGL or the visitor prefers reduced motion.
- **Weight:** three.js loads after the scoreboard, in its own chunk. Heights are reserved in the prerendered page, so nothing moves.
- **Sources:** `tools/court/court.py` (Blender) and `pack.mjs`. All modelled here from ITF measures; do not use models or textures from the game without ManaGames' permission. The serve is a real one, recorded by the University of Bath (CC BY 4.0, `tools/court/serve.py`), and its credit on `/about` must stay. The other strokes are our own keyframes (`motion.ts`).

## Do's and Don'ts

- **Do** give every control at least 24px of height, 40px when it stands alone.
- **Do** use real buttons and links for anything clickable.
- **Don't** add another tab, chip or button style: extend the shared one.
- **Don't** colour the edge of a card for decoration: the 3px top edge means the court of a match.
- **Don't** use false urgency or invented counters. Every number on the site comes from the feed or the database.
