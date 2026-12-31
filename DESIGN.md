---
name: NextDrop
description: A cinema "coming soon" light box for theatre-to-home release dates
colors:
  ink: "#0b0c10"
  stage: "#17191f"
  raised: "#1e2027"
  line: "#30323a"
  text: "#f2f0ed"
  dim: "#a1a1aa"
  mute: "#777b87"
  red: "#e5484d"
  red-fill: "#cf3a40"
  red-hi: "#ff7b7f"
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
    backgroundColor: "{colors.red-fill}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    padding: "0 1.6rem"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.red-fill}"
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
    backgroundColor: "{colors.ink}"
    textColor: "{colors.text}"
    width: "4.25rem"
  input:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    height: "3.1rem"
---

# Design System: NextDrop

## Overview
A cinema's "coming soon" light box. The home page opens on a premiere board: the most popular upcoming film as TMDB lists it, a huge day count and its source, with the next films as tall poster cards. Below it the radar is a working tool: filters, This week and Latest updates in calm dark panels. Mode is Persuade in the hero and Operate everywhere else. Every date carries its country and source; date-only listings count whole days and never show a clock.

## Colors
Midnight Cinema: a dark auditorium. Near-black ground (`ink`), charcoal surfaces (`stage` for panels, `raised` for cards and glyphs), hairline `line` borders and warm off-white text (`text`). Secondary text is `dim` (6.9:1 on `stage`); `mute` is for footer and fine print on `ink` only (4.6:1). Crimson is the exit-sign accent, never a field: `red` marks the active nav underline, the day-count rule, the active poster ring, hover edges, the rail's dot and focus glows; `red-fill` (one step deeper, white labels 4.8:1) fills only the primary pill and Apply filters; `red-hi` is crimson text and icons on dark (7.4:1 on `stage`). Selection is translucent crimson; focus rings are a 2px `red-hi` outline with a soft crimson halo.

## Typography
One family, Saira Variable, with its width axis as the second voice. Display: weight 800, uppercase, tight leading, normal width, for film titles, panel headings and page titles. Labels, nav, pills, dates and genres: 75% width, uppercase, 0.07em tracking. The day count: 55% width, weight 800, tabular numerals at 10rem. Body copy stays at normal width and weight 400. The NEXTDROP wordmark alone uses Michroma (OFL, Fontsource), a wide squared geometric face at weight 400 with 0.14em tracking; it never sets headings or UI text. The mark beside it is an ink tile with a crimson (`red`) chevron dropping onto a date line, drawn once in `src/app/icon.svg` and inline in the header.

## Layout
Content frame `min(92%, 88rem)`. The hero panel is wider (`min(94%, 90rem)`) and sits under a faint crimson light (a 10% radial glow), not a colour field. The header is a charcoal bar with a hairline bottom border. Hero grid on desktop: copy, poster deck, 4.25rem rail. Below 1100px the deck drops under the copy; below 700px the rail becomes a horizontal strip at the top of the panel and the art sits behind the title. Radar columns are 1.65fr / 1fr and stack below 940px.

## Elevation & Depth
Depth comes from layered darks and long, offset, soft shadows: panels `0 40px 80px -40px`, poster cards `0 18px 30px -16px`, red pills `0 10px 24px -12px` tinted crimson. Posters lift 0.35rem on hover with a deeper shadow and a 1px crimson edge; the active poster gets a 2px crimson ring and lifts 0.6rem. Crimson glow appears only on the primary actions, the rail dot and focus.

## Shapes
Large soft radii: 28px panels, 22px posters, 16px glyphs, full pills for every button, input and select. The only straight edge is the hero rail.

## Components
- **Hero (`.marquee`)**: backdrop art under a left-to-right stage gradient; title, genres, day count over a 3px red rule, date line naming country and source note, overview (3 lines), pills. Rotates every 14s; pauses on hover, focus and reduced motion.
- **Poster card**: 2:3 TMDB poster, 22px radius, name and date in condensed caps over a bottom fade. A "Series" chip marks TV. Rows of posters scroll horizontally (`.poster-row`).
- **Title pages (movie, series, person)**: full-bleed backdrop at 55% under an ink gradient, 2:3 poster left, kind line in `red-hi`, title at up to 4.6rem, meta line with TMDB rating, the countdown over a 2px crimson rule, overview (4 lines), actions (crimson trailer pill, Add to watchlist, TMDB). Below: Where to watch (three blocks: streaming now via JustWatch, coming to digital, cinemas; series show streaming only), cast cards (2:3 portraits, name, character, episode count for series) with a full-cast disclosure, crew grid, storyline and release dates beside a facts list, video thumbnails, More like this.
- **Homepage sections**: each has its own shape. Trending: ranked posters with outline numerals (crimson for #1). Theatres: a schedule grouped by month (date block, thumbnail, title, day chip) in a panel beside the watchlist preview. Coming to OTT: platform chips over wide 16:9 backdrop cards with a day chip and the platform line. Recently released: posters with streaming logos. Platforms: logo tiles. Section heads are uppercase display with a one-line source note and an optional "View" link.
- **List pages** (Trending, Theatres, OTT releases, Search): an uppercase display title with a one-line source note, then view and filter chips (`.ott-chip`, current one marked with `aria-current` or `aria-pressed` and tinted crimson), then a poster grid, schedule or wide-card grid. Search uses labelled selects on `ink` in an auto-fill grid with one crimson submit. Paging is an outline Previous/Next pair around "Page N of M".
- **Watchlist rows**: cinema, digital and streaming-now dates in a small inline definition list under the title; All/Cinemas/OTT/Series chips with counts and a sort select above the list; one quiet status line saying whether dates were refreshed.
- **No hairlines**: owner decision (23 Dec 2026): no divider lines or card outlines anywhere; cards separate by fill (`stage` on `ink`, `raised` on hover). Borders stay only on inputs, the search pill, filter chips and small badges.
- **Sideways rows**: no visible scrollbars; rows scroll by touch, trackpad or Shift + wheel.
- **Keyboard focus**: text links (nav, footer, section links) show focus as the crimson underline, not a box; cards and controls keep the focus ring.
- **Footer star**: a "Star on GitHub" button (GitHub mark, `stage` fill, star icon turns `red-hi` on hover) under the brand blurb, linking to the public repo.
- **Phone layout (≤700px)**: the primary nav becomes a fixed bottom tab bar (icon over label, `red-hi` when current, blurred `ink` backing, safe-area padding); search filters fold behind a "Filters" toggle; crew and details run in two columns; every tap target is at least 44px and no text drops below 11.5px.
- **Trending lead**: page one opens with the top three as wide artwork cards, #1 large with a crimson rank numeral and a two-line synopsis, #2 and #3 stacked beside it; the poster grid continues from #4.
- **Date groups (OTT)**: scheduled arrivals and digital dates sit under Today, Tomorrow, Next 7 days, then month headings, each with its count. A month or year window groups under that month or year, never a day.
- **Footer credits**: one colophon row, copyright left and sources right-aligned; no dividing line.
- **Filter tracks**: each filter group on a list page is one dark pill rail with its options inside; the chosen option is filled `red-fill` with white text. Groups sit side by side on desktop and stack on phones, a long group scrolling inside its rail.
- **Phone hero**: the artwork is a band across the top that fades into the panel; the title, countdown and copy sit below it, never on the picture.
- **Library shelves**: saved titles sit on one of three shelves (Plan to watch, Watching, Watched) plus a Top pick heart; a Top pick is filed as Watched. The library is a poster wall: each card is poster (countdown chip top left when a date is coming, heart top right), title (two lines reserved), one facts line (year · genre · rating), one where line, and its shelf dropdown, so buttons align across a row. 24 per page, numbered pages five at a time around the current one, crimson-filled current page. Stored on the device under `nextdrop:follow:v1`; rows saved before shelves read as Plan to watch.
- **Dropdowns**: one component (`dropdown.tsx`) for every select on the site, drawn like the country picker: a raised panel, the chosen option in `red-hi` with a check, removal set apart at the end. It opens upward or aligns right when the screen needs it and stays clear of the phone tab bar. Before scripts load, a plain native select stands in so forms still submit.
- **For you**: poster rows with the reason under each card in `dim`, never a bare score. A reason names the exact person, director, theme, franchise or title that links the pick to the library, and a preference counts only once the library repeats it (two titles; plans alone never qualify). Sections show only with three or more picks: Recommended for you, Because you loved <title>, From people you keep watching, Something different. The homepage shows the first row only once the library carries enough weight.
- **Search suggestions**: the header search opens a raised panel (the country picker's surface) after two typed characters: poster or portrait, the name with the typed part in heavier weight, then "Movie · year", "Series · year" or "Department · known for", and a last row for all results. Ranking (`lib/public/suggest.ts`) puts what was typed first (whole name, then a name or word that starts with it), then popularity on a log scale, then how many people rated it; at most three people. Enter on a highlighted row opens it; Enter otherwise searches.
- **Find**: a page for choosing something to watch, not for dates. Quick-pick chips link to ready-made queries; Movies or Series, a mood and the platforms one has are chips that apply at once; language, era, length and sort are dropdowns. A mood is only a set of TMDB genres. Results are released titles only, and "on a platform" means subscription, free or with ads, never rent or buy.
- **Save on cards**: every poster in a result grid carries a round save button at the top right: dark glass with a bookmark-plus, crimson with a filled bookmark once saved. Saving files the title under Plan to watch; tapping again removes it.
- **Header**: wordmark, compact uppercase nav (Discover, Trending, Theatres, OTT, Platforms, Watchlist), a pill search with a "/" key hint that widens and takes the crimson halo on focus, and a country picker that applies on change (no Apply button).
- **Theatres month row**: one horizontal row of month cards on `stage`: uppercase month with year, film count, a fan of up to five tilted posters that straightens on hover, the first film with its day chip, and the next titles. Each card links to that month on /theatres.
- **This week**: no note under the heading. Seven compact day columns from today on `stage` (no outlines): one-line date header (weekday, condensed number, month), small posters with title and a `mute` "Cinemas/Digital · Reported" line; today is a soft crimson-tinted column with a `red-hi` date; empty days are a fainter fill; four per day, the rest behind "+N more".
- **Latest updates**: compact record cards (poster, title, type · status · date, updated date) in an auto-fill grid.
- **Footer**: wordmark with a one-line promise, three link columns (Release radar, Genres, Platforms) under small uppercase `mute` labels, then a base row with the no-accounts line, source attributions and the TMDB notice.
- **Hero clock**: release-day countdown as large condensed digits with mute colons and `red-hi` unit labels, no boxes, followed by a small "Until release day begins · 00:00 IST" basis line.
- **Countdown (`ReleaseCountdown`)**: one component. Clock cells (Days/Hrs/Min/Sec) only for an official time; condensed whole-day digits with a crimson unit for a date; `~` digits and "until window" for a month or year estimate; a small "Released" badge after release. Always followed by its confidence note. Compact chips (`.count-chip`) on cards and the watchlist.
- **Pills**: crimson primary (`red-fill`) with a tinted shadow that lifts on hover; outline with a 1px translucent off-white border that brightens on hover. Only one crimson pill per group.
- **Round arrows**: 44px outline pair; crimson edge and icon on hover.
- **Panels**: `stage` with 1px `line` border, uppercase display heading with a small `red-hi` icon. Inputs sit on `ink` inside the filter deck and take a crimson border and halo on focus.
- **Rail**: dark translucent column with a `line` edge, a glowing crimson dot and the h1 in `text` with "release radar" in `red-hi`.
- **Release row**: rounded glyph (crimson-tinted outline for theatrical, off-white for subscription, raised for digital), title, status badges, condensed date.

## Do's and Don'ts
- Do label every date with its country and its standing (confirmed, listed · not verified, or estimated); a listing is never shown as a verified NextDrop record. Data sources (TMDB, JustWatch, Movie of the Night) are credited once, in the footer, not beside each date (owner decision, 25 Dec 2026).
- Do count whole days for date-only releases in chips; large countdowns tick to the start of the release day in the visitor's zone, labelled as such. Don't show hours, minutes or a ticking clock unless a confirmed timestamp exists.
- Do keep crimson as an accent: the primary action, active states and small markers. Don't paint fields, headers or whole cards red, and don't use it for body text or for status meaning "confirmed".
- Don't add kicker labels above headings or gradient text.
- Don't use system display faces; Saira and the Michroma wordmark are self-hosted through Fontsource.
