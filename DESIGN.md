---
name: NextDrop
description: A cinema "coming soon" light box for theatre-to-home release dates
colors:
  ink: "#0b0b0d"
  stage: "#141417"
  raised: "#1e1e23"
  line: "#2e2e35"
  text: "#f6f6f8"
  dim: "#a9a9b4"
  red: "#e8142b"
  red-hi: "#ff5466"
  red-deep: "#a80b1d"
typography:
  display:
    fontFamily: "Saira Variable, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 5.4vw, 5.6rem)"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  digits:
    fontFamily: "Saira Variable, system-ui, sans-serif"
    fontSize: "clamp(5.5rem, 11vw, 10rem)"
    fontWeight: 800
    lineHeight: 0.78
    letterSpacing: "-0.02em"
  label:
    fontFamily: "Saira Variable, system-ui, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.07em"
  body:
    fontFamily: "Saira Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  wordmark:
    fontFamily: "Michroma, Saira Variable, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.14em"
rounded:
  card: "28px"
  poster: "22px"
  glyph: "16px"
  pill: "999px"
spacing:
  gutter: "clamp(2rem, 4.5vw, 4.25rem)"
  section: "clamp(1.75rem, 3vw, 2.75rem)"
  row: "1.15rem"
components:
  button-primary:
    backgroundColor: "{colors.red}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "0 1.6rem"
    height: "48px"
  button-primary-hover:
    backgroundColor: "#ff1f37"
  button-outline:
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "0 1.6rem"
    height: "48px"
  panel:
    backgroundColor: "{colors.stage}"
    rounded: "{rounded.card}"
  poster-card:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.poster}"
  rail:
    backgroundColor: "{colors.red}"
    textColor: "{colors.text}"
    width: "4.25rem"
  input:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    height: "3.1rem"
---

# Design System: NextDrop

## Overview
A cinema's "coming soon" light box. The home page opens on a premiere board: the most popular upcoming film as TMDB lists it, a huge day count and its source, with the next films as tall poster cards. Below it the radar is a working tool: filters, This week and Latest updates in calm dark panels. Mode is Persuade in the hero and Operate everywhere else. Every date carries its country and source; date-only listings count whole days and never show a clock.

## Colors
Near-black ground (`ink`) with raised dark panels (`stage`, `raised`), white text and one saturated cinema red. Red owns whole regions rather than scattered accents: the header bar and the field behind the hero (`red-deep`), the hero's vertical rail, primary pills, the theatrical glyph and active states (`red`). `red-hi` is the only red used for text on dark (6.1:1 on `stage`). Secondary text is `dim` (8.1:1 on `ink`). Selection is red with white text; focus rings are white.

## Typography
One family, Saira Variable, with its width axis as the second voice. Display: weight 800, uppercase, tight leading, normal width, for film titles, panel headings and page titles. Labels, nav, pills, dates and genres: 75% width, uppercase, 0.07em tracking. The day count: 55% width, weight 800, tabular numerals at 10rem. Body copy stays at normal width and weight 400. The NEXTDROP wordmark alone uses Michroma (OFL, Fontsource), a wide squared geometric face at weight 400 with 0.14em tracking; it never sets headings or UI text. The mark beside it is an ink tile with a red-hi chevron dropping onto a date line, drawn once in `src/app/icon.svg` and inline in the header.

## Layout
Content frame `min(92%, 88rem)`. The hero panel is wider (`min(94%, 90rem)`) and sits on a red field that bleeds full width from the header and stops two thirds down the panel. Hero grid on desktop: copy, poster deck, 4.25rem rail. Below 1100px the deck drops under the copy; below 700px the rail becomes a horizontal strip at the top of the panel and the art sits behind the title. Radar columns are 1.65fr / 1fr and stack below 940px.

## Elevation & Depth
Depth comes from layered darks and long, offset, soft shadows: panels `0 40px 80px -40px`, poster cards `0 18px 30px -16px`, red pills `0 12px 26px -10px` tinted red. The active poster gets a 3px red ring and lifts 0.6rem. No zero-offset glows, no glass.

## Shapes
Large soft radii: 28px panels, 22px posters, 16px glyphs, full pills for every button, input and select. The only straight edge is the red rail and the red bar on inner-page heroes.

## Components
- **Hero (`.marquee`)**: backdrop art under a left-to-right stage gradient; title, genres, day count over a 3px red rule, date line naming country and source note, overview (3 lines), pills. Rotates every 14s; pauses on hover, focus and reduced motion.
- **Poster card**: 2:3 TMDB poster, 22px radius, name and date in condensed caps over a bottom fade.
- **Pills**: red primary with tinted shadow; outline with 2px translucent white border that turns red on hover.
- **Round arrows**: 44px, red filled for previous, outline for next.
- **Panels**: `stage` with 1px `line` border, uppercase display heading with a red icon.
- **Release row**: rounded glyph (red for theatrical, white for subscription, raised for digital), title, status badges, condensed date.

## Do's and Don'ts
- Do label every date with its country and source; a TMDB listing is never shown as a verified NextDrop record.
- Do count whole days for date-only releases. Don't show hours, minutes or a ticking clock unless a confirmed timestamp exists.
- Do keep red as a field or an action. Don't use red for body text or for status meaning "confirmed".
- Don't add kicker labels above headings or gradient text.
- Don't use system display faces; Saira and the Michroma wordmark are self-hosted through Fontsource.
