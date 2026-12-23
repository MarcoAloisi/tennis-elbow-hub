---
name: Tennis Elbow Hub
description: Flat scoreboard-style community hub for Tennis Elbow 4 players
colors:
  lime-signal: "#D4FF5F"
  live-green: "#22C55E"
  night-background: "#0B1210"
  night-surface: "#121B18"
  night-tone-2: "#19261F"
  night-tone-3: "#223229"
  night-border: "#1D2A25"
  night-ink: "#EAF0EC"
  night-ink-secondary: "#AAB8B1"
  night-ink-muted: "#8E9C95"
  error: "#F87171"
  warning: "#F59E0B"
  info: "#60A5FA"
  surface-hard: "#60A5FA"
  surface-clay: "#F97316"
  surface-grass: "#22C55E"
  surface-indoor: "#D6B84A"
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
  "8": "32px"
  "12": "48px"
  "16": "64px"
components:
  button-primary:
    backgroundColor: "{colors.lime-signal}"
    textColor: "{colors.night-background}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.night-tone-2}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  card:
    backgroundColor: "{colors.night-surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input:
    backgroundColor: "{colors.night-tone-2}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  nav-link-active:
    backgroundColor: "{colors.night-tone-2}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
---

# Design System: Tennis Elbow Hub

One dark theme, one typeface, one scale. The values live in `frontend/src/assets/styles/variables.css`, the shared pieces in `components.css`. `frontend/src/assets/styles/tokens.test.ts` fails when a style leaves the scale, uses an undefined variable or brings back `data-theme`.

## Overview

**Creative North Star: "The Scoreboard"**

A flat, dense, tool-like hub. Surfaces are separated by tone steps, not shadows. Colour carries data (live state, court surface, win percentage, tour tags). Lime is reserved for live, links and the primary action.

There is only a dark theme. The light theme was removed on 2026-12-23 at the owner's request.

## Colors

- **Lime Signal**: primary buttons, links, winning values. Text on it is `--color-text-inverse`, never white (1.15:1).
- **Live Green**: live dot and LIVE label.
- **Background, surface, tone-2, tone-3, border**: page, card, control and selected layers.
- **Ink, ink-secondary, ink-muted**: three text levels. Muted is the lowest allowed for text (4.72:1 on tone-3).
- **Data**: court surfaces, win percentage, tags, Discord. Reds and blues use the lighter step (`#F87171`, `#60A5FA`) because `#EF4444`, `#3B82F6` and `#DC2626` fall below 4.5:1 on the dark tones.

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

- **Spacing:** 4, 8, 12, 16, 24, 32, 48, 64px (`--space-1` to `--space-16`). Only 1px and 2px are allowed as literals, for hairlines and optical nudges.
- **Rhythm:** 4 to 8px inside a control, 16px between controls, 24px between blocks, 64px between home sections.
- **Content column:** 1200px, side padding 24px (16px at 768px and below). Narrow columns: 800px (guides, legal), 640px (contact), 420px (accounts).
- **Page header:** `h1`, then `.page-lead`, then an optional `.page-intro`. Left aligned.
- **Header:** 60px sticky (56px phone); the menu collapses at 900px.

## Elevation & Depth

Flat, except inside the live court. Only floating layers (menus, modals, toasts, cookie and promo cards) use `--shadow-lg` or `--shadow-xl`.

## Shapes

4px (tags, selected tab), 8px (controls), 12px (cards and modals), full (chips, badges).

## Components

- **Buttons:** `.btn` plus `.btn-primary`, `.btn-secondary`, `.btn-ghost` or `.btn-danger`. 40px tall; `.btn-sm` 32px, `.btn-lg` 48px. One primary per view.
- **Segmented control:** `.seg` for one choice out of a few (tabs, modes, periods, tours). The current item carries `aria-pressed="true"`, or `aria-current="page"` on links. It scrolls sideways on phones.
- **Chips:** `.chip` for tag filters that wrap onto several lines.
- **Filter panel:** `.filters-bar` with `.filter-group`, `.filter-label`, `.filter-input`, `.filter-select`, `.filter-pair`.
- **Account pages:** `.auth-page`, `.auth-card`, `.auth-links`.
- **Focus:** a global 2px accent outline (`base.css`).
- **Scoreboard match card (signature):** status and court surface, players with ELO, sets and current point in a tonal box, win probability bar, footer with the game log button. On `/live` the whole card is a button that puts the match on court: one real button stretched over the card, with names, win probability and Game log above it.
- **Live court (signature):** one match drawn as a 3D court (`frontend/src/components/court/`). It is the only realistic, lit piece in a flat interface, so there is one per page. See below.

Known exceptions with their own controls: the set tabs in `MatchDetailModal`, the bracket set buttons, the guide editor toolbar and the admin tables.

## Live court

- **It is a scoreboard, not a match broadcast.** Everything on it comes from the feed: surface, points on the floor, who serves and into which box, break, set and match points. No players, shots or ball flight: the feed does not carry them.
- **Meaning of the light:** the half of the player with the big point lights up and the other half dims, more for set and match points. Break point is amber (`--color-break-point`), set and match point are lime.
- **Unknown surface:** grey court. Never guess hard.
- **On `/live`** it sits above the list, 324px tall. On phones the score comes first and the court goes under it, 359px in all: the next match must still show its score on a 390 × 844 screen.
- **On the home page** it builds itself as the page scrolls. The scroll itself is never taken over.
- **Motion:** only when the score changes, plus a slight camera shift that follows the mouse. It draws nothing when idle or off screen.
- **Fallback:** a still with the same names, points and notes when there is no WebGL or the visitor prefers reduced motion.
- **Weight:** three.js loads after the scoreboard, in its own chunk. Heights are reserved in the prerendered page, so nothing moves.
- **Sources:** `tools/court/court.py` (Blender) and `pack.mjs`. All modelled here from ITF measures; do not use models or textures from the game without ManaGames' permission.

## Do's and Don'ts

- **Do** give every control at least 24px of height, 40px when it stands alone.
- **Do** use real buttons and links for anything clickable.
- **Don't** add another tab, chip or button style: extend the shared one.
- **Don't** mark a card with a coloured side bar; use a full border or a tone step.
