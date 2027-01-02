---
version: 1
name: Rookahead
description: A calm, dark chess app. Neutral black and charcoal, one white card and one deep-blue card to lead the eye, blue buttons, green for progress. Rounded rectangles, never pills.
colors:
  page: "#111111"
  card: "#222222"
  card-hover: "#2a2a2a"
  raised: "#333333"
  line: "rgba(255, 255, 255, 0.07)"
  line-strong: "rgba(255, 255, 255, 0.14)"
  text: "#ededee"
  text-2: "#bdbdc0"
  muted: "#85858a"
  paper: "#f4f4f6"
  on-paper: "#111113"
  primary: "#2f4bd1"
  primary-hover: "#3a57e0"
  on-primary: "#ffffff"
  link: "#93a3ff"
  brand-card: "#101c4c"
  on-brand-card: "#e3e7ff"
  progress: "#2ee87a"
  win: "#7fc35f"
  loss: "#e5735f"
  legendary: "#6a35e0"
  brilliant: "#00a9a9"
  blunder: "#cb3026"
  streak: "#ff9a4d"
  heart: "#db61a2"
typography:
  greeting:
    fontFamily: Elms Sans
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.02em
  card-title-lg:
    fontFamily: Elms Sans
    fontSize: 21px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.02em
  card-title:
    fontFamily: Elms Sans
    fontSize: 19px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.02em
  tile-title:
    fontFamily: Elms Sans
    fontSize: 16.5px
    fontWeight: 700
    lineHeight: 21px
    letterSpacing: -0.02em
  number:
    fontFamily: Elms Sans
    fontSize: 32px
    fontWeight: 700
    lineHeight: 1
    letterSpacing: -0.02em
  name:
    fontFamily: Cabin
    fontSize: 15.5px
    fontWeight: 600
    lineHeight: 21px
  body:
    fontFamily: Cabin
    fontSize: 14.5px
    fontWeight: 400
    lineHeight: 20px
  label:
    fontFamily: Cabin
    fontSize: 13.5px
    fontWeight: 600
    lineHeight: 19px
  caption:
    fontFamily: Cabin
    fontSize: 12px
    fontWeight: 400
    lineHeight: 17px
  button:
    fontFamily: Cabin
    fontSize: 14.5px
    fontWeight: 600
    lineHeight: 1
  meta:
    fontFamily: DM Mono
    fontSize: 11px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.08em
    textTransform: uppercase
  micro:
    fontFamily: DM Mono
    fontSize: 9px
    fontWeight: 400
    lineHeight: 1
    letterSpacing: 0.16em
    textTransform: uppercase
rounded:
  xs: 6px
  sm: 9px
  row: 10px
  md: 12px
  card: 16px
  full: 9999px
spacing:
  unit: 4px
  tile-gap: 13px
  widget-gap: 12px
  section-gap: 24px
  column-gap: 48px
  card-padding: 20px
  tile-padding: 16px
layout:
  sidebar: 216px
  main: 720px
  right: 360px
  content-max: 1128px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    height: 42px
    padding: 0 16px
  button-secondary:
    backgroundColor: transparent
    border: "1px solid {colors.line-strong}"
    textColor: "{colors.text}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    height: 42px
  button-row:
    border: "1px solid color-mix({colors.link} 40%)"
    textColor: "{colors.link}"
    rounded: "{rounded.row}"
    height: 36px
    width: 92px
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-padding}"
  card-highlight:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.on-paper}"
    rounded: "{rounded.card}"
  card-brand:
    backgroundColor: "{colors.brand-card}"
    textColor: "{colors.on-brand-card}"
    rounded: "{rounded.card}"
  card-highlight-size:
    height: 176px
  card-brand-size:
    height: 320px
  widget:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    height: 128px
  tile:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    height: 176px
    padding: "{spacing.tile-padding}"
  game-row:
    height: 72px
    rounded: "{rounded.md}"
  result-mark:
    size: 22px
  badge:
    height: 20px
    rounded: "{rounded.xs}"
    typography: "{typography.meta}"
---

# Rookahead design

## Overview

Rookahead is where people play chess, review their games and get better, for free. The look should feel calm, sure of itself and a little playful, like a
good coach: not a casino, not a dashboard. Most of the screen is neutral black and charcoal, so the few things in
colour are the ones that matter. On every page, at most **one white card** (the thing to do next, like Game review)
and **one deep-blue card** (the other big way in, like Play online) lead the eye. Everything else is a flat charcoal
card. Buttons are blue, progress is green, and nothing else carries colour unless it means something (a win, a loss,
a Legendary move).

Shapes are rounded rectangles throughout. Avatars and status dots are the only circles.

## Colors

### Brand & accent

- **Primary** ({colors.primary}): every button that does the main thing: Review, Play, Sign up. (The logo is a rook in this blue, #1b4ef5, on a square tile of pale blue #dbe5ff: the tab icon, the app icons and everywhere outside the site. On dark it's a brighter blue, #2f66ff, on near-black navy #000d33, as the app's opening. On the site itself (header, blog) it's black and white: a black rook on a square white tile, white on black in the light theme. In the sidebar there's no tile, only the rook in the text's colour.)
- **Primary hover** ({colors.primary-hover}): the same button, pointed at.
- **Link** ({colors.link}): words in the accent colour on dark: links, the name in the greeting, the current page in
  the sidebar, outlined row buttons. The primary blue is too dark to read as text on charcoal; this lighter blue is
  the same hue.
- **Dark blue** (--navy, #00206b, the same in both themes): the ground of the site's banners and the rewind, under white words and a light blue, #a8c6ff (never the board's own #99b3eb). Big shapes on it are one step lighter (#002c88), never a purple.
  Pictures that leave the site (link preview, daily puzzle, channels, the app's opening) are on the logo's near-black navy instead, #000d33, shapes #03195a, with #2f66ff (the daily puzzle's board there is #a8c6ff and #3a6cf5 for everyone); an invite's is on the pale blue.
- **Brand card** ({colors.brand-card}): the one deep-blue card (Play online on Play's front). Its buttons are the primary blue, one
  shade brighter in the same hue, so they sit in the card rather than on it.
- **Paper** ({colors.paper}): the one white card (Game review), with {colors.on-paper} text and a primary-blue button.

The last move on the default blue board: rgba(18, 174, 219, 0.85), strong but in the board's own family; the piece you pick up gets the same. A
highlight covers its square to the last pixel, never a line round it (src/lib/pixelGrid.ts).

### Surface

- **Page** ({colors.page}): the page and the sidebar. Neutral, no tint: the reference app's own black.
- **Card** ({colors.card}): every ordinary card, widget and tile. Flat: no border, no shadow.
- **Card hover** ({colors.card-hover}): a card under the pointer.
- **Raised** ({colors.raised}): things on a card: chips, inputs, steppers.
- **Line** ({colors.line}): hairlines between list rows. **Line strong** ({colors.line-strong}): outlines of
  secondary buttons.

### Text

- **Text** ({colors.text}): headings, names, numbers.
- **Text 2** ({colors.text-2}): the coach's line, secondary copy.
- **Muted** ({colors.muted}): captions, meta, ratings beside names.

### Semantic

- **Progress** ({colors.progress}): goal rings, ticks, accuracy bars, the online dot. Progress is always green,
  whatever the accent.
- **Win / Loss** ({colors.win}, {colors.loss}): the W and L marks, rating up and down.
- **Legendary** ({colors.legendary}), **Brilliant** ({colors.brilliant}), **Blunder** ({colors.blunder}): move grades, as in a review.
- **Cassie** (#ffffff, eyes #17171c): the rook mascot (Cassie's tile, Play's tile, the greeting's face), white
  (lilac #e9b6fb in the light theme): the rook's battlements over a straight body, as wide at the foot as at the top
  (never heavy at the bottom), tipped -6° on her tile and floating slowly. Her eyes are
  pills, close together, a little above the middle. Her face stays square: it grows and shrinks by a tenth at most and never
  slants, and her eyes do most of the moving. On a puzzle she watches the piece in your hand, gets smaller and glows when
  you've been stuck a while, grows a touch at a right move, hops at a clean solve and only smiles at one after a miss.
  At a wrong move she's shocked for half a second (eyes wide, still), then red (#f4474d) for a second and a half, eyes
  screwed up (> <), shaking her head. Her glow is faint and goes with the moment.
- **Streak flame**: one flame everywhere, Home's: hollow (a small flame cut out of it), in the goal green once lit,
  muted when the streak is 0, with its number in the text colour. Home's counter at the greeting's end is the visit
  streak (days in a row you opened Rookahead). **Level**, before it in the same pill
  (36px on a computer, its top level with the cards of the right column; 42px on a phone; the cards' colour, 12px corners): a shield with the rook's battlements and a small shield cut out of it, as soft and as tall as the
  flame, in the same green. The pill opens Your XP (/xp); a guest's has only the flame. The level is nowhere on Play or Game review. **Heart** ({colors.heart}): Donate.

### Modes

One dark theme, on the reference app's own blacks (#111111 page, #222222 cards); no separate AMOLED. Light swaps the
surfaces: a neutral grey page #e4e4e4 and off-white cards #f7f7f7 (no tint in either), text #111113, link
{colors.primary}. The page you're on in the sidebar is a card-coloured pill under the dark word, not a filled colour. Game review in the
sidebar takes the pale card's colours (#d9e1ff under navy words, its count navy with a white number).
The navy cards (Play online, the welcome card, Play's online card) turn pale: card #d9e1ff, controls #c3cfff, words
navy #0d1b5e, small words #2f4fc9, and only the main button stays strong (#1b4ef5, white words).

## Typography

### Font family

- **Elms Sans** (OFL): headings, card titles, big numbers. Weight 700, tracking -0.02em.
- **Cabin** (OFL): everything you read: names, buttons, the sidebar, body copy.
- **DM Mono** (OFL): small uppercase meta ("10 MIN · NOV 17"), micro labels ("ACCURACY"), badges.

### Logo

The rook (RookLogo.tsx, on a 24 grid) has two eyes cut through its head, right of its middle, leaning 16° as AHEAD does: it looks
ahead. Each is a sharp-cornered block 2.1 wide and 3.2 tall. Its colours are under Brand & accent.

### Wordmark

ROOKAHEAD in one word, drawn, not typed (src/wordmark.json, from Russo One, OFL):

- **ROOK** stands upright in the text colour. Its two O's are squared, with narrow tall openings: two eyes.
- **AHEAD** leans 16° in the link blue, and its A is pushed into the K. The K is cut along the A's edge, leaving a
  thin gap, so AHEAD grows out of ROOK.
- Beside the logo tile it's 13.5px tall at the capitals, centred on the tile by its capitals.
- In the sidebar it's stacked, ROOK over AHEAD, beside the rook: R and K grey (#8c8c90), the O's in the text colour
  each with the coach's oval eye in the page's colour, set towards its right (looking ahead), AHEAD in the text colour.
- On the pages before the app (Get started, the account page, invites, the rewind) and the blog it's the sidebar's
  logo again, larger: black and white, no tile, the rook as tall as the two lines.

### Hierarchy

| Token | Size | Weight | Line height | Tracking | Use |
|---|---|---|---|---|---|
| greeting | 20px | 700 | 26px | -0.02em | "Good morning, name" |
| card-title-lg | 21px | 700 | 26px | -0.02em | The white and blue cards' titles |
| card-title | 19px | 700 | 24px | -0.02em | "My games" and other card headings |
| tile-title | 16.5px | 700 | 21px | -0.02em | Small tiles: Coach, Puzzles, Play the computer |
| number | 32px | 700 | 1 | -0.02em | Widget numbers (81.9, ↗19), tabular |
| name | 15.5px | 600 | 21px | 0 | Opponent names in game rows |
| body | 14.5px | 400 | 20px | 0 | The coach's line, card subtitles |
| label | 13.5px | 600 | 19px | 0 | Widget names |
| caption | 12px | 400 | 17px | 0 | Lines under widget names, tile subtitles |
| button | 14.5px | 600 | 1 | 0 | Buttons; 16px in the sidebar |
| meta | 11px | 400 | 18px | 0.08em | Uppercase mono meta |
| micro | 9px | 400 | 1 | 0.16em | Uppercase mono labels under numbers |

### Principles

- Elms for anything you'd glance at, Cabin for anything you'd read.
- Numbers are tabular, so columns of accuracy line up.
- Never more than three sizes in one card.

## Layout

### Spacing system

A 4px unit. Between cards and tiles: 13px; between widgets: 12px. Greeting to widgets: 24px; widgets to My games:
28px; My games to the Feed's heading: 32px. Between the two columns: 48px. Inside cards: 20px; inside small tiles: 16px. (These are the reference app's
own measurements, in CSS pixels.)

### Grid & container

Desktop: sidebar 216px (its items 192px wide, 12px either side); content 1128px at most (a 720px main column, a 48px gap, a 360px right column), centred
in the rest. The right column stays put while the main column scrolls. Designed against a 1536 × 696 CSS-pixel window (a
1920 × 1080 screen at 125%): the right column scrolls on its own when it's taller than that.

Right column (HomePanel.tsx): as tall as the window, 648px at most, so it all shows without scrolling. In a short window the space
above and below goes first (36 to 24px), then Play online's buttons (80 to 56px), then the cards (174 to 140px). Four cards, two by two,
174px square, 24px corners, 12px apart, all one pattern: the name (16px) and at most one short line at the top left, one 52px subject 18px
from the bottom right corner, and on dark a faint glow of the subject's own colour from halfway down. Puzzles: a corner of a board in your
colours, a back-rank mate, perfectly still. Coach: Cassie. Bots: a coral rook (#f2836b), one eyebrow raised. Play a friend: yellow
(#f3c55b), crowned, in thick black glasses that slip down now and then; it opens a window with your friends and a search. The subjects
lean 3 degrees either way over 8 to 10 seconds, each at its own pace, and blink. Under them Play online, a plain card too (no colour, no glow, not on
Start either): the players on Lichess now, Powered by Lichess with its knight, the time beside an 80px Rated/Casual block (a trophy or a
cup and its word; tapping flips it), both #313131 on the card's #222222 (the page's grey in light), Start (#1b4ef5). A time with no increment is said in minutes everywhere, "10 min"; with one it's "10+5" (timeText in lib/clock.ts). The other times slide open under the time, a row a speed, and push Start down.
A phone's Play page is this column too, its words a size up (18.5px and 14px on the cards, 25px on Play online): square cards, and Play online fills the rest of the screen, its buttons 84px (68px on a short phone); the time opens Choose a time control, a sheet from the foot (as in the online and friend setups): a handle to pull it down by, the title in the middle, a ✕, and a card a speed, its times 44px tall and sharing the width. On a computer Play's front keeps the blue card (an 80px time selector, Rated or Casual, an 80px Start; one saturated blue in three steps: card #00206b,
controls #002f9e, Start #3874ff with white text, small text #88a2dd), as does Home's first-visit welcome card.
The tiles' little boards use the board pieces (see Pieces), shrunk to 82% about the square's centre. Widgets: five to a row, 128px tall,
sharing the main column's width. Game rows: 72px.

The sidebar, top to bottom: Home, Puzzles, Community, Study, More (rows 34px tall, 42px apart), then Game review on its own, 28px under them
(its hollow button). More opens in place, unfolding in 0.24s (0.2s to shut): Become a contributor and Discord as 32px rows, 14px words, Game review moving along; At the sidebar's foot Support, Search, the icons and you. No Play: Home's right column has every way
to play, and Back from a setup goes there. A row is lit on its own page only, never beside a board opened from it (a game, a puzzle). A row that only opens a menu (Community, Study, More) is never lit: the page is the menu's, not its. No banners in it: they have their place on Home.

Folded (beside a board and only there: every way to play, every puzzle, a game you watch; there's no button for it), the sidebar
is 72px: the logo, the pages' icons, Game review and your picture, nothing else, with a dot on the picture when the bell,
Messages or Friends have something new. Pointed at, it wipes open to its full 216px over the page in 0.2s, the words
clipped by its edge, and shut the same way; the page and every icon keep still. It's the page's own colour, with no edge line and no dark shadow. It stays while
anything opened from it is up. Going to a board's page or away from one, it wipes shut or open
the same way while the page you leave fades where it stood, never stretched to the next one's width.

### Whitespace philosophy

Room between things, not inside them: cards are generous apart, compact within. A widget row may end short of the
column's edge rather than stretch.

## Elevation & depth

Flat. Cards sit on the page by colour alone. The white card alone may carry a soft drop shadow
(0 18px 40px -28px rgba(0,0,0,.6)). Small boards in card art get a shadow to lift off their card.

## Shapes

### Border radius scale

| Token | Value | Use |
|---|---|---|
| xs | 6px | Badges, steppers |
| sm | 9px | Chips, time choices |
| row | 10px | Row buttons, result marks |
| md | 12px | Buttons, inputs, sidebar items, hovered rows |
| card | 16px | Cards, widgets and tiles |
| full | 9999px | Avatars and status dots only |

### Illustration geometry

Card art is a corner of a chessboard, tilted 8–12°, partly cut off by the card's edge, or the coach (the rook) rising
from the card's foot. Art never sits behind text.

### Pieces

The app's own board is #99b3eb and #2a58db: deep and strong in colour, not bright, its two squares one hue.

The board's pieces are Contour, Rookahead's own and the default (src/pieces.css, built by scripts/build-pieces.mjs from
the drawings in scripts/pieces/contour): flat shapes with curved profiles, each standing on the same rounded plate.
The pieces take their colours from the board (src/lib/pieceColors.ts). On the app's own blue board, black is a soft navy, #3a4869 with a dark edge (#1d2841), and white is #f9fbfe with a
soft greyish blue edge (#48587b: it almost goes into the dark squares; a near-black one made the pieces glow). On every other board black is a soft black, #3e3e3e with a #191919 edge, and white's edge and shade lean to that board's dark squares.
The drawings are in the blue board's colours. On any board, black has a thin ring all the way round it (white at 22.5%, 1.5 wide on the 64 grid) that lifts it
off every square. Edges are 1.7 on the 64 grid, and the few inside lines are as thick as the edge: the plate's top (a low
arc from corner to corner, where every body stops), the pawn's collar, the rook's line under its battlements, the
king's crown rim and the queen's band. A soft shade, lit from the top left, runs down the right of each part
(head, body, plate) and ends in an arc: on the blue board #d7deed on white (plate #e2e8f3), #2f3c59 on black (plate #313f5d). Drawn to size, so the board shows them as they are: every piece's foot is 10% of
the square above its bottom edge; heights as a share of the square, edge included: pawn and rook 75%, queen 77%,
knight 79%, bishop 81.5%, king 83% (the tallest); the plate is 54% wide (the knight's a little wider for its back).
The king is a thick cross on a crown that widens upward, the queen five ball-tipped points on a band, the bishop a
mitre with an open slit and a ball that flows into it, the rook a block of battlements over a body that widens to the
plate. Flat (src/pieces-flat.css, built with Contour) is the same pieces without the shade. Solid, the first set (src/pieces-solid.css: solid shapes with almost no detail on a flat plate, white #34343e
edges, black #34343f), and the classic Lichess set (cburnett) can be picked in Board settings; Solid is shown smaller
about its plate's foot on the board (index.css).

## Components

**`button-primary`**: the main action. Primary blue, white text, 42px tall, radius 12px. On the white card and the
blue card alike. Hover: primary hover. Press: opacity 0.7.

**`button-secondary`**: the second action beside it (Import, Play a friend). Transparent with a 1px line-strong
outline on dark cards; on the blue card, a 12% wash of its text colour instead.

**`button-row`**: the action at a list row's end. Outlined in the link blue, 36px tall and 92px wide, radius 10px; it fills with primary blue
while its row is pointed at. A row whose review exists says Open, in the muted outline.

**`card`**: flat charcoal, radius 16px, padding 20px. **`card-highlight`**: the white card. **`card-brand`**: the
blue card. One of each per screen at most.

**`widget`**: a card in Home's row: picture on top (a ring, a number, a corner of a board), name and line at the foot,
centred. 126 x 128px (120 wide on a phone), radius 16px, one size however many there are: the row never stretches them.
A card is there only when there's something to do or something new in it: Daily puzzle, Review goal, Mistakes fixed, the
play goal named for your online time (Rapid goal), Moments, Rating, the opening you're learning (once you know a line of it), Weakest phase. The row
orders itself as Home opens: a game just played, what ends today, goals (the nearest to done first), what you could
post, your numbers. Done today, a card fades to half and waits at the end. More than fit scroll sideways: the ends fade
(28px, 34px) and a 4px handle sits in the gap under the row while you point at it or move it. Pointed at, a card only
changes its fill; a goal and the rating also show a round pencil in the corner (hold the card on a phone), for a dialog:
a goal's number as − n + (lilac buttons, 1 to 10, shown on the card at once) or the speeds Rating can follow as 60px
rows (the current one outlined in lilac). Rings are 62px and 3.5px thin, with a dot at the head. The Daily puzzle's
mark: a calendar page shaped like a puzzle piece, today's date cut out of it.

**`tile`**: a small picture card: title and subtitle at the top left, art rising from the foot. 176px tall.

**`game-row`**: a game in a plain list: the result mark, the opponent with their rating in brackets, and under it
an icon for how fast it was (a bullet, a bolt, a rabbit, a turtle, a paper plane, infinity: the clock in its
tooltip), when, and your accuracy once reviewed. Hairlines between rows start at the name. Pointed at, a row dims to
70%: no fill, no movement. The same rows on phones (Home, your profile, All games), 70px tall, the words a size up.

**Coach sessions** (the profile, under Recent games; /profile/coach has them all): games with the coach, kept out of My
games and off your public profile. My games' rows, with a 22px disc of the side you played where the result was (she
plays at full strength, so it would always be a loss), the opening as the name, the mode, when and your accuracy, and at
the end how often she stopped you (No stops in the goal green; nothing in Hardcore). No card without a session.

**My games** (/profile/games): the title and a round + (Add game), then one outlined bar 52px tall: the search, and the
filters behind the sliders. Filters on are pills in `--here` under it, each taking itself off. The same bar goes wherever a list is
searched (SearchBar.tsx): never a new one. **Add game** is a 480px window in
two steps: Make moves (a real board, 45px squares at most) or Paste PGN, then the details, filled in from the game. A game you
added shows its clock where others show the hour, and has a dots menu.

**Player badges** (BadgeMark.tsx): a metal shield, gold for a founding member, silver for a tester, bronze for a bug hunter,
its right half a shade darker, with a light edge in dark and a dark one in light. On a profile they're 84px (60px on a phone,
in a row over the buttons) with a ribbon in the edge's colour across them: "#23", TESTER, HUNTER. Beside a name they're
20px, with no ribbon and a plainer picture. No glow, and nothing moves. Crew, for bringing three friends, is sea green: a pawn, a
queen and a knight in one yellow boat (small, only the queen). Analyst, for explaining ten moves, is purple with a !! in a speech bubble.
Designer, an idea we used, is sky blue: a pencil drawing Cassie (small, only the pencil). Never two badges with the same piece alone on a shield. Three more are given by hand: the club's, the Castle,
is Cassie as a shield, white with battlements and eyes, edged in the board's blue; a supporter's is pink with a white heart;
the first five supporters' is a pink heart edged in gold with the rook in it, numbered #1 to #5. Those two hearts beat once
when pointed at. Nobody gets one for signing up: founding member is
claimed after 3 days here, tester comes after 14 days with the app, bug hunter is given by hand. The bell says when one is
ready to claim or has come.

**Openings** (/openings, pages/Openings.tsx, openings.css, lib/courses.ts), in Study's menu and on a phone's More. No banner and no pictures: boards.
Choosing one: the coach's line, then outlined cards, two in a row (one on a phone): a 1px line, nothing behind it, brighter when pointed at. In each
the whole board (168px, 124px on a phone) from your side with the opening's moves on it, the last one lit, playing them once when pointed at; beside it
its name, one line about it and how many lines. A to Z unless you change the order, a letter (display 750, 24px) over the first card of each; by rating or as we suggest, no letters.
Once you've started one, its card says 3/15 lines over one plain 5px
bar; nothing else is said about it on the list. At the top, My games' search bar with the filters behind its sliders:
Studying (those you're part way through, there once you have one), your side, the order. Opened, a card grows into its page on any screen (0.32s, only what's in view drawn until it's there)
(:root[data-zoom], as Play's cards on a phone), and Back shrinks the page into it, the list as you left it. An opening's page: Home's 1128px; at
the left the coach's word over a 512px board that keeps playing the moves, at the right its name (display 750, 60px), chips, the ratings as a bar on a
scale of 400 to 2600, three facts and Start learning; under them a row of the page's parts that sticks to the top. Playing a line is the Rated page's board: an arrow and a word from the coach
first, then from memory; a tick or a cross on the square (28px), your moves as a bar of green and red, the lines by chapter in the card (a phone: in
a menu at the top right). A line done, Play with Cassie comes where Hint was, beside what's next (a phone: her face and Play). Analyse (a phone: at the top) opens the line on the Analysis board. The coach's words: short, no notation, no promise of what comes next.

**Home's banners** (HomeBanners.tsx, banners.css, lib/banners.ts): one place under the greeting, 96px, 16px corners, dark blue in both
themes, with one to three banners side by side in it. One is in view; after 8 seconds the next slides in (never while it's pointed at,
nor in reduced motion; 16 seconds after you've moved it yourself), or swipe, or the 6px dots at its foot. ✕ closes the one in view for good.
Words at the left (display 700, 22px; 19px in two lines on a phone) with one quiet line under them; the picture at the right; the whole
banner is the button. Who sees what: on an Android phone without the app, the app first ("Get the Rookahead app"), then the founder
badge, then the year's rewind; on a computer the app is last ("Try our Android app"); never on an iPhone, nor for whoever has it. The
founder's says "You're a valuable member to us", claims at a tap, says "You're Founder #6" for 3 seconds and goes; it goes out ten
numbers at a time, then rests for 3 days. Say what they get, never that we need help. While Home is open nothing joins in front.

**Rookahead is getting an app** (AppNews.tsx, lib/appNews.ts): on an Android phone without the app, Home tells it once, 1.2 seconds after your
games are in and never over another window. The sheet from the screen's foot: the picture edge to edge (204px), the title (display 700,
24px), two short paragraphs, Get the app (which opens the three steps) and Not now. A guest isn't told their games come along: they
don't. Never on an iPhone or a computer. The banner stays on Home after it.

**Become a contributor** (/help): on the blog's board, its knight in the room around the cards. Home's columns: on the left six
jobs, three rows of two, all on one screen (168px cards, 16px apart): Analyst, Tester, Bug hunter, Designer, Crew, Supporter. Never call
one Coach: that word is for real coaches. A card has
its name, what to do in a few words, its badge at 116px on the right and Join (a hollow button) at the foot. Joined, the words become
the count ("3 of 10 moves") over a bar and a blue button that does some of it; earned, a tick and Badge earned. Supporter's button is
Donate, and it isn't in the app. Joining takes one press and nothing opens; a guest makes an account first and comes back joined. Whoever has
done some of it already has joined. On the right the Castle (its badge at 96px, its perks ticked), then Contributors, everyone with a badge for
helping, and They stood beside us first; both lists are hidden while empty. The title says You’re a contributor once you've joined one. On a phone
the jobs are still two across (206px, the badge in the middle), then the rest. Explaining shows one move at a time in a 948px window (a
sheet on a phone), its whole game on the board with the eval bar: the arrows under it step through, and the button between them goes back
to the move, which has its own arrow. Beside it, what was said, the engine's lines (each move goes on the board, with an arrow), then what we
want from you and what it's for, over the answer. The way in is More in the sidebar; on a phone, the More tab.

**Bring your friends** (InviteWindow.tsx, pages/Join.tsx): its pictures have the king as a sticker (white, a white cut-out edge, a dark blue
line, the coach's eyes; Stickers.tsx) beside a dashed place with a ?. The window
is 800px, a sheet on a phone: on the left the link as a chat shows it (the picture on the logo's pale #dbe5ff over a turned board, the words on
the main blue) and the ways to send it; on the right the badge, when a friend counts, and your friends, three dots each for their days. The invite's
own page has the window to itself: the Get started page's bar, and a 520px card with the same picture on the blog's board; once you're friends the ? is a
knight. The picture in chats is public/join.png. A game's own link (/game/<code>, pages/Game.tsx) opens the same card: who wants to play, the time
and your side, Play, and Log in first in outline.

**The feed** (/feed, first in Community's menu; feed.css): what people chose to share, never posted for them. A post is one card: its
board (348px) at the left, and beside it the face, name and when, a 22px headline after its mark (the move's badge, the rook cup,
or Cassie with X eyes, her head tipped), the poster's line, up to three facts as grey tiles (18px over 13px), then one outlined button
and a heart in the pink. A Brilliant move waits to be shown, then plays with its badge; a game plays by itself while it's on
screen, a clip at a move a second and a whole game quicker, slowing at a verdict, with a bar under the board to press along; it stops
at the end, and stays still with reduced motion. No arrows on the feed, only verdicts. Under 660px the
board and words are half each; under 520px the board goes between the headline and the tiles. Friends | Global (pill tabs) and Post in
the head. Beside it, this week's first three. A badge marks each move that has something to say; any other move
alone is played over and over. A milestone (a rating's round hundred, a place in the week's first three for XP, days in a row, games won,
Brilliant moves found) has its coin on a tilted board in #1b4ef5 where a game has its own. A card of someone's year (kind `rewind`) has the
card there, cut to a square with its colour to the edges, the logo, "2026 rewind" and rookahead.com/2026 along its foot, and Cassie's line in the tiles' place: grey like them, her head 38px, 16px in Elms
Sans; its button is See your rewind. Its description comes written, "Get yours at rookahead.com/2026"; in any post an address of ours is a link. Home has a row of the feed under Brilliant
moves, in the same cards: each plays what was picked, over and over with 2.6s at the end, while most of it is in view, with nothing to
press but its heart; the rest of the card opens the post. On a phone
the Community tab holds Feed, Leaderboard and Blog as tabs, and Post is a round + in the bar.

**Posting** (PostWindow.tsx): an 880px window, a tall sheet on a phone. One step fades into the next: only opacity and transform move. At the left how much goes up, Clip, One move or Full
game (pill tabs), what's picked in words, the board playing it as the feed will, and the game's graph under it. A clip has a bar at
each end to drag, and slides whole from its middle; eight moves at most, each side's counted ("7/8" over the board), and the
arrows move the end last touched, its bar in the link blue. It opens around the Brilliant move, or the game's loudest. At the right a title, already written, a description,
the facts, and Post, the window's one blue button. It opens from Post to feed (outlined), beside Start review on a game's report and
in the card a game of yours ends with, which then says View post; from the feed's own Post, through a list; and from Home's Share your
moments, through Cassie: a line from her, typed, and your latest Brilliant move and milestone, each with its Post. Once one is up, the
one before it takes its place. Home's card is those two as 49px squares side by side, the newer just over the other, and no name.

**The coin** (Coin.tsx, CoinMoment.tsx): a rook seen from above, eight battlements round the rim in #a5c2ff, and in the middle a tilted
board in #1b4ef5 with a small white picture (the rook cup, a speed's icon, the flame, !!) over the number in Elms Sans 800. A milestone
just reached has the whole page, once, on Home: the coin turns in (1.25s), squares of the board's blues fly out, a light passes over it,
and it leans toward the pointer. Under it what you did, a line from Cassie, Post to feed (blue) and Close (outlined). One at a time, and
never over a new level or a window.

**Leaderboard** (/leaderboard, in Community's menu; a phone's second tab in Community): ranked by XP, This week or This month (pill tabs, level with the title).
The first three stand on rook towers with the logo's battlements, second, first, third: 132, 100 and 76px of wall in #1b4ef5,
#3c6bd7 and #4f76cc, the place and the XP on it, the face (68px for the first, 56px) and name above; a grey tower with a ?
where nobody has earned any yet. Everyone else is a 68px row in one card (66px on a phone): place, face, name and badges, level and
whether they were here today or this week (a friend: when), XP, Add friend in a blue outline or where that stands in grey, and
the swords (not on a phone: a tap opens the profile). Those with none in the span come last with a dash for a place. Your
own row has a wash of the link blue, to the card's edge. Beside it, Your XP (the shield at 62px, Level N, a 12px goal-green bar and how far it is to the next; your place, and
how far behind the next) and How to earn XP. XP only grows and gives the level; the rankings start again on Monday and on the 1st.

**Your XP** (/xp, from Home's pill): the same level bar in a card, then a card a day for the last 30 (seven, then Show more), its XP at the
right of its name: a row for each thing done, how many in grey, what it gave in the goal green, the sidebar's icons in grey. Beside it, How to earn XP.

**New level** (LevelUp.tsx): over the board it was reached on, dimmed: the shield (170px) fills from the foot, the number turns over, small
squares fly out, New level under it; 2.9s, a click ends it. After a puzzle or a game; a Sprint's waits for the run's end, a review's for Home,
where it covers the page. Nothing else marks a level.

**Flip board** is one icon everywhere: two arrows chasing each other round a square, the same drawing either way up.
**An icon in its own circle** (the Friends window, the friend cards, Add game) is one picture, circle and all (`Ringed`,
PeopleIcons.tsx): a border and an icon apart can round to different screen pixels when the browser is zoomed.
**Every round button**, its ring drawn or a border, fills grey when pointed at (`--round-hover`, a see-through layer, so it
shows as much over a card as Analysis's do over the page); its ring stays as it was. In the Messages chat head: Challenge or Watch, the dots and the ✕, three 40px circles.

**`step-slider`**: a choice in steps (Coach strength, Play Cassie's level), its name and rating at the heading's right
end ("5 (1600)"). A grey 8px track with a 4px dot at every step, both ends too, and a 26px handle: the
main blue with a white middle. The track is blue up to it, its dots there white. It only rests on a dot, gliding between them (0.18s). A native range input does the work.

**`result-mark`**: a game's result as a 22px icon (40px on Play's result card): the rook cup in the primary blue, the
coach knocked out in red, or a handshake in grey.

**`badge`**: a count of grades in a game, like "!! 2", in mono on a 22% tint of the grade's colour.

**Brilliant moves strip** (Home, under My games): a heading with All ›, then cards 296px wide in a row you swipe,
or step through with round arrows on its edges; an edge with more beyond it fades out. A card: the opponent's face,
name (rating), when · the result, the !! badge; the move; its board. The board shows the move made; it plays it again
(the piece slides in over what it took, then the arrow and the badge pop) when you point at it or bring it into view.

**Time choices**: segmented rectangles (30px tall, radius 9px), the picked one filled with the card's text colour.

**Sidebar**: at the top the logo (the rook alone in the text's colour, no tile, 28px tall, its middle on the icons') and beside it the name in two lines: ROOK (R and K
dimmed, the O's solid eyes with pupils looking ahead) over AHEAD in white, set 9px to the right; 12px capitals, the two lines (28px) as tall as the rook. Then Home, Play, Puzzles, Study (our rook in a graduation cap; a menu: Analysis
board, and Bootcamp with its tent), Community (three pawns; a menu: Feed, Leaderboard with three rook towers, and Blog), Game review (the game you were just on, or Load a game; a soft wash of the board's light square, its word and icon
in that blue, and a pill of it at the row's end counting this week's games not reviewed yet, up to 99+; in light, the
Play online card's pale blue under navy words, with a navy count). At the foot, Help us get better (an 88px
navy card, pawns carrying the rook; a 40px button with a pawn in a window under 676px tall and on the rail), the pink
Support button, Search, a row of four icons, each drawn as tall as the others (Friends, Messages, the bell, Settings), and your card, which goes to your profile. Settings opens a menu over the row: All settings, the theme, Collapse and Log out. Home has no
Game review card, and no link to review several games at once (the sidebar's Game review counts them).

**The bell, Friends and Messages** open a panel out of the sidebar (SideWindow.tsx): 400px wide, as tall as the window, on
`--bg` with its right corners rounded, over the page, which stays put. Its name and foot stay while the list scrolls. It slides
out in 0.26s and back, speeding up, in 0.22s, melting away at the sidebar's edge; another of the three takes its place at once. Its ✕ is in a circle, as the button beside it.

**Unread** (UnreadIcon.tsx): the three have a red count on their corner, Game review's but 16px (17px on a phone), 9+ past
nine. Messages and the bell also shake: 1.1s, swinging 16° each way and a third bigger, back to where they were. Once as you
open Rookahead with something unread, once when something new comes in (a minute apart at least), and for the same unread
things not again for 4 hours; opening it counts as having shaken. One at a time, never beside a board, never for a guest's
bell, and not with reduced motion.

**Sidebar item**: Cabin 600, 16px, 34px tall with 8px between, radius 8px, a solid 20px icon (the same on its page and off it). The
words and icons are white, on every row; the current page is filled with the board's light square, muted and darkened
(#56689c), under the same white word and icon (in light, a white pill under the same dark word), and a grey background
marks the row under the pointer. The words never change colour; only the highlight does. Game review and Support keep
their own colours (the board's blue, pink). Sign up is the board's light square muted (#8396c6, navy words) in dark and the light page's button blue in light. It switches at once, with
no fades.

**Rated puzzles page** (`.rated-page`, the themes too): Home's coach over the board, its line alone in 15px, with the clock at the row's end
while you solve, 20px over the board. She says nothing about what the puzzle is until it's over, then the idea: with a joke after a clean solve, plainly after a miss or a hint (lib/puzzleTalk.ts). No Solved or Missed over it, and no colour: the rating's change tells. On a computer the board is about as big as Analysis's; Daily's and Sprint's are the same size in the same place. At the foot of the column beside it, over the arrows, your last sixteen in two rows of
eight pills (32px high, 7px corners) that never move (both rows have their room from the first pill): the rating change, white on the board's blue for a solve
and red for a miss (a tick or a cross when Rated is off). The puzzle on the board waits as an empty lilac
pill. A pill opens its puzzle again on the board, played without counting (Jump to next puzzle waits), and is ringed inside its edge while
it's there; an unfinished puzzle waits, and its lilac pill, or Resume in Next's place, goes back to it. No panel beside the board: the
settings button level with the coach, as on Play, with two sliders on it in place of the nut; their knobs slide across as it opens. It opens a window that grows out of it, as Sprint's (a 1px line under its title, 18px to what's in it): Difficulty, all five on show as buttons, then a switch each for
Rated, Jump to next puzzle and Piece animations. A theme's page is the same page, with no name over it. Level with
the board's top, buttons as big as their words: 44px high, 8px corners (the page's boxes and chips too, the last results 7px), 16px words (Next puzzle, alone on its blue, 17px), filled, no ring: --surface-3 in dark; in light the main blue at 8% in white, under words in the main blue 16% into black, and the round keys at 11% in white pills.
Hint is at the left, whose move it is at the right end (a 12px square of their colour, with a 1px line only where it's close to the page's:
black in dark, white in light). Once it's over Hint slides
to the right end and becomes Next puzzle in the main blue (#1b4ef5, in both themes), Try again (it counts for nothing) comes after a miss: on a computer at the foot, beside Play it out and round like it.
Its glow here (.rp-glow) is alive: two blurred shapes of the blue behind it drift round it opposite ways (5s), so it leans and wobbles, while the whole swells and fades (1s each way); still with animations off. On a computer no button sits beside it, as the glow would tint the gap between them. On a phone the glow is small (6px) and it pulses instead (rp-pulse): a copy behind swells 5.5% as it brightens and sinks back, 1.3s each way; the row's buttons are 12px apart.
Analyse (the Analysis board's icon: a chessboard under a magnifying glass, ANALYSE in lib/nav.ts) springs in where Hint was. At the foot, across from the move arrows, Play it out is round like one of them (Cassie's face, .rp-cassie) and opens to "Play against computer" as you point at it; it's only there when there's something to play out. Skip waits there after a miss. A little under the top row, straight on the
page, Rating over your rating (30px) with its change in a 28px chip (all the page's numbers are Saira 600, --font-score, from a 2 KB cut in src/fonts with only the digits and signs, the last results and the difficulty and time too; words stay Cabin), and at the row's end your XP and the run in the goal green, a filled 44px chip each (8px corners): the shield and your level over a 4px bar
along the chip's foot, and the flame and its number. When the points land, "+10 XP" slides from beside the chip into the shield, which
beats as the bar grows, and the run's number rolls like a combination lock's wheels (back down to 0 on a miss); once
it's over, the theme, difficulty and time in three thin 12px boxes with their icons, 16px under it. The move arrows at the right, their foot at the
board's (Daily's are 12px under it): filled 40px rounds in a pill of the card's colour, 56px high, with 8px round them and between them. No flip button anywhere (F flips).
**Daily** has no coach, clock, gear or points: a header that never changes (48px round picture, "Presented by", the task in 29px, then its number
and day, a thin line between them, with a small down arrow, a button to the calendar, then the picture to share and the paper plane), one plain line with no box (a clock and the time left on today's; two pawns and how many solved it, 1.7K past a thousand; the comments' bubble with their number, or a lock till you finish; 16px, a thin rule between them, in the middle: on a phone it's under the board), and one filled card with 12px corners: a note before it's
solved, another after, and a Comments button, locked till you finish. Solved, the note is headed by a gold rook cup and "Congrats, you solved it!", and 1.7 s later (the king has
fallen) a 430px window says "Well done!" and offers Share: the day's page, blue with a white date, drops onto a blue board, its green tick lands, and the
board breaks up: its squares and some pieces fly up and tumble past the window (none of it with motion turned off). On a phone its card is lighter than the page (#26272b), with a brighter board. Nothing on it is bolder than 600, and the notes are 16px at 400. A wrong move says so in the soft red: beside Hint, or as the note's heading on a phone. Its windows' buttons are the puzzles' own: 44px, 8px
corners, the main one blue, the rest filled, none outlined. The comments' bubble has two lines cut out of it. The paper plane (and Well done's Share) opens a window with your friends, each with Send, and Copy link under them; in the chat it's a card like a
sent game's: the board, its number, the task, Solve. The picture is 9:16 on the dark blue: two short lines (23px, white and
light blue) and the white rook over the board, the task under it, and at the foot the logo in a round, the number and the link, with room round all of
it. Behind, big and quiet, one of three by the day: our name, chess pieces, the day's page. Its window is as tall as the screen lets it be: the picture (up to 285px wide; six tenths of a phone's width) at the left, its name, the task and the buttons, one over
the other, at the right. The day's button opens the calendar, a 420px window on every screen: a month as a chessboard, Sunday first, two quiet greys with
the day small in each square's corner and how it went in its middle: a green flame at the first try (no wrong move, no hint), a blue tick for any
other you solved, nothing for one you haven't. Today's square is the main blue, the open day has a thin ring. The comments cover the whole column; on a
phone they're a sheet that slides up from under the screen to 62% of it, goes back down the same way (a finger drags it from anywhere on it, its list too once that's at its top), and goes on up to the top as you pull it, read down it or write. A famous game's note ends, once solved,
with Play through the game, a button with who played, how it ended and an arrow, and the look of a played game's Review (the blue line, the cup), over the comments' grey one: the whole of it in Game review. On a phone the bar has only the page's name over its number and
day, and three dots for Share, Share image and Puzzle calendar (22px icons, 16px words at 500, a thin line between two); the task is the note's heading until it's over; the board is straight under it, then the two boxes and the comments' count as a button with the same thin line and dark words (the bubble, with a lock on its corner till you finish), then the note in what's left of the screen, with who
presents it and More (a thin line, no fill) at its foot. More lifts the note out of its place, its foot staying, over the page out of focus, whole (a very long one scrolls between its heading and its buttons), with Play through the game under them, 76px. The foot has only Hint, and Solution once a hint was used; then Analyse and the arrows in their round pills.
Fix mistakes and the openings keep the round pill with a thick ring (8px, --pill-ring), the round buttons with no words, the
arrows as filled rounds in a pill of the card's colour, and the XP as a 12px bar.
Phones: a bare back arrow and the settings at the top, no logo (.cassie-top.plain); under the board Rating over your rating, with your XP and
the run at the row's right edge, and whose move it is under it, where the puzzle's numbers come once it's over. The last twenty pills,
52x36px in one row, are straight under the board, over the rating (the row scrolls sideways, fading where there's more, the newest in view). The foot: Hint
at the left, sliding to the right end as Next, with Try again (after a miss) beside it; Analyse with its word and Play it out as a 48px icon at the left; Skip where
Next will land. The arrows are one 56px round button floating over the page (over Next at first): drag it anywhere and it stays there, also next
time (rookahead.arrows.v1); a tap opens it into both arrows, towards the middle of the screen, and a press anywhere else shuts it (FloatingArrows). While you solve, every puzzle page's board on a phone stops at the page's 16px margins
(.puzzles-page.solving), other boards go edge to edge. Every board you move on is square there; on a computer it has 8px corners. Under 860px high it closes up a little;
under 720px Rating goes beside its number.

**Rated alone** (`.rated-board`; Daily keeps the sizes above; Sprint shares it, its results in sight while you solve; Second chance has its colours, its buttons and on phones its board, and the coach reacts as here): the board leads and the column beside it
steps back. The column is 360px, the coach 64px in a 60px row (48px on a phone under 860px tall). While you solve on a computer
the last results are out of sight, their room kept; a past puzzle on the board brings them back. In dark the buttons are #333333
under #ebedff words, a step lighter than the boxes. Names are small (Rating 12.5px, the boxes' 11.5px; 13px and 12.5px on a phone) in the text colour at 80%, what they
name pure white (black in light). A gain is the brand blue, in its chip (25px) and on its way there from the board; the XP and run
chips are 30px (31px on a phone) in the boxes' grey. The boxes are filled with --card, 12px corners and no line: Theme takes the spare room, Difficulty and Time
are as wide as what they say. Their icons (FactIcon: a fork, a gauge, a clock) are solid and the same height, 13px (14px on a phone).
On a phone the board goes to about 5px from the sides where the height allows, its squares whole screen pixels, with about 25px clear over and under the floating arrows.

**Puzzle Sprint page**: Rated's look (`.rated-board`), its layout, buttons and boxes, without the coach and without hints. Over the board is
one row on every screen with only whose move it is, never how it went (a 12px square of their colour, 16px words in Saira's bold italic),
and the time left at the board's right edge, an icon and a 17px number with no box, red under 20 seconds;
in Survival, with no clock, the words are at that edge. Before a run the row is empty, so the board stays where it is as one starts.
The three modes are one card, as Play's choices: Mode and, at its right, the picked one's best ("Best 14", "No score") over three plain 44px
buttons; the picked one is filled as every picked box.
During a run: End run, then only how many you've solved, with the hearts at the right (three, 32px, nothing round them; a miss costs one).
Each puzzle of the run is a pill as on Rated. Two rows of eight show beside the board; in a longer run the first pill is a count
("+676") that opens This run, a window with every one (All / Missed). On a phone they're one row that scrolls through the whole run.
A pill opens its puzzle on the board during the run too: it counts for nothing, the clock runs on, the boxes say how it went, and Resume in
the main blue (or the lilac pill) goes back to the puzzle you were on, from its first move. No links to other sites.
The settings button opens a window, not a menu: Puzzle types (a second page, with Back), Each run (only with two or
more types picked) and Start at, every choice a button as Play's times. No settings button during a run, and no Focus here at all. Play against computer is across from the arrows on a finished run's puzzle.
Every number is Saira (--font-score), the settings window's too; the move text and New best are Saira's bold italic (--font-lean, a 9 KB cut
in src/fonts); other words, window titles too, are Cabin. A new best has a tag in the main blue (28px, slanted 12°, white words) beside the score, and your XP is a 30px chip at its right; on a phone it's level with the back arrow, at the page's right edge, as on Second chance.
Once it's over the page is only how the run went, with no modes and no settings: Play again, which goes to the start page with the same mode picked (as from page to page: turnPage, router.ts), and six boxes
(attempted, accuracy, longest streak, total time, avg time, hardest solved; with a clock the fastest solve in place of the total), each with a solid icon in a 14px room (15px on a phone), so the words line up; they're the same size to the eye, so the full shapes are 84 to 90% of it and the thin ones 102 to 112%. The run's puzzles take
the big board's place: "Puzzles played" with All / Missed at the right, then small boards four across, scrolling in the board's height
and drawn 48 at a time, each with its rating as a pill and your time. One opens on the big board to try again, with Analyse
(solution included) and Results; Play against computer comes once it's solved. Coming back finds the results as they were.
Phones: the puzzles come after the boxes, three across.

**Second chance page** (/puzzles/mistakes): puzzles from your own games: the mates and tactics you missed and the endgames
you let slip, nothing positional. The coach and what it explains matter most, so the board is small (68vh, 640px at most).
Over it, exactly as wide and as square, a chip in two lines: the name and the puzzle's own ID in bold italic (#MLORD12: five
letters that are the player's, then their count from 1), under it who played whom and their ratings, with both
players' pictures at the left and the arrow at the right, both level with the chip's middle. It opens Your puzzles, how many
wait by type. The time control is a pill of its own beside it, the speed's mark over the time. Phones: the name over the ID in
the middle of the header, as Daily's (it opens Your puzzles), and over the board the two players with nothing behind them,
the pictures at the outer edges (a piece is dark on white for White, white on black for Black), hollow crossed swords over the time between them in the names' grey (no colour of its own). In the box, whose move it is at the headline's end while you look. The coach's face has Game review's Beta tag.
Beside the board: your XP alone at the top right, the coach's face, and its box, dark in both
themes (navy while you look, green when you find it, red for a wrong try) with a bold italic headline, a short explanation,
a step per move, and once it's over what you got out of it, in bold italics. What the coach says is read from the position
(lib/mistakeWords.ts), so two puzzles rarely sound alike. Hint is at the box's foot: the piece first, then Show the move, sliding right into Next puzzle. Under the box
Skip (only after a hint or a try that didn't do, as Rated), then once it's over Analyse (always in words) and Play against computer (words on hover), and the arrows at the right.
Back from either lands on the puzzle as you left it. Phones: the same in one column, the buttons at the foot, the arrows
floating.

**Puzzle themes page**: no title bar: the coach's face and one typed line at the top ("Pick a kind of puzzle. I'll find
ones near your rating."), as on the Puzzles front; on phones the face stays on the left and the line wraps. Then Your
themes: the tactics, mates and deeper ideas you've met in rated puzzles (three or more), weakest first, up to ten, each
card with "5 of 12 solved · 42%" and a bar in the goal green; the weakest's bar is red and it says Practise this. It
shows only once there's something to show. Then every theme in its group, as before.

**Analysis page** (desktop): no panel and no title bar. Level with the player above the board: Analysis, Games and Openings
as plain words (18px, the open one in the text colour, the others muted), then Share, New board, Board editor, Load game
and the settings nut as round ringed buttons (44px; 40px on narrow windows). Only when they don't all fit (with three
words, they don't), the others go behind the nut: pointing at it or clicking it fans them out to its left together (0.34s, the nut turning 60°) while the tabs
fade, and the nut is then Settings. With a round Back before the words when there's somewhere
to go back to. Level with the board, flat cards. Analysis has two: the move's verdict with room for a second line
(what was best, and how it goes on) whether or not there is one, a tiny switch (24 × 14px; L does the same), "Stockfish 19"
and the depth as one small line, then the engine's lines; under it the opening's name over the moves. The first card
keeps its height with its lines in, loading, off or at mate; a line still loading is a still bar. Openings is one card
as tall as the board: the opening's name, Masters or Lichess, then the moves. Level with the player below the board:
Play it out (Cassie's face) and Flip, then the five move buttons in a pill, as in puzzles. The icons are solid (Share is a forward arrow)
and all look the same size, not the same width: shape, reach and ink together come to 16, and none is over 18.5px on its longer side, so an arrow
into the corners is 15px and the handshake 18.5px (NavIcons.tsx; the same on Game review and Play). The chevrons and Back are heavy lines. No stripes or hairlines.

**Coach** (/play/coach): Play's frame with no title. Before a game the board shows what she does: an example from a real
game goes round on it (a Mistake, what it lets her do as a slate arrow, taken back, then Best), her words over it in one
line. Start game level with the board's top, then one card: Stop me for (a dropdown, shut to start; each choice shows
the verdict badges it names, on a plate 90px wide for any number of them, so the words line up; the list unrolls in
0.22s and rolls up in 0.14s), Coach strength (the step slider, five from Very easy (700) to Master (2600), "Medium (1600)" in the
heading to start; she coaches at full strength at any of them) and You play. There's no clock. In the game her moving head is in a card
of its own over the moves (170px, always); over the board she's a C on a white circle, with "Cassie" and
her rating. Her words get a bold title and three lines; only they scroll, with a fade. Under them, always in one place: Hint
(Which piece?, then Show the move: the button says what comes next), or Why?, Continue and Take back (main blue)
when she stops you. She talks as your opponent ("my knight", "your queen") and never gives your next move away: a stop says
what your move lets her do, and praise what it did. Why? plays her best reply and says what it forks, threatens or wins ("My knight and bishop both aim at your f7 pawn."),
with a slate arrow from each piece and what they're after filled in soft red; a white arrow shows your best move, you try moves
and she answers (a side line under the stopped move); Back to the game or Take back leaves. The moved piece has its badge for a
stop, a slip, Clutch, Brilliant or Legendary, and nothing for the rest. No Takeback button: she offers one when it matters. Phones have the
same card under the board, then the moves.

**Analysis and Game review on phones** (index.css, .phone-board): desktop's parts in one column, on one screen; only a
list, or Cassie's longest words, scrolls. Their sizes follow the phone's width, as many are set to show more (480px wide, not
360): the page's words 15 to 21px, its ringed buttons 36 to 48px, the top row 56 to 68px, the dock 52 to 62px, Cassie's words
14.5 to 18px. No players. The board is edge to edge under an 8px eval bar. A tap on the chip (drawn in lines, three pins a
side, the depth inside, faint and empty when off) opens Stockfish's settings, the engine's switch first; the nut has the rest.

**Analysis on phones**: Back, the tabs, the chip and the nut, which fans out the tools with Settings among them (Share, Flip,
New board, Board editor, Load game) over the tabs and the chip (6px apart, 2px under 350px, so they're clear of Back), and is an X meanwhile. Where they all fit (tablets)
they're always out. Then the engine's lines (one unless changed, their room always kept) and the board, in the same place on
every tab. Then the move's verdict with the best move at the row's other end, and a card that ends 12px above the bottom of
the screen: the opening (not on short phones) over the moves, the games, or the openings. Games' Rename and Remove are on the
one on the board. Adding a game has its board, if any, at the top and its action at the bottom right (making moves, it's wide, on
the left, with the arrows in their place on the right and no Flip); its other pages have the whole screen.

**Game review on phones**: Back, the title and, while stepping, desktop's Analyse, Play it out and the nut (no Flip: the board's
already from your side); before a
review the chip (the review's depth in it), the X and the nut; on the report the X and the nut. Cassie is over the board, on
the page itself: her head, the verdict and the score on one line, her words under them the page's width. Explain takes her
room, so the board never moves. Under the board, the moves in one row you swipe, then their graph, as tall as the room left
(none under 44px). With nothing loaded the board is still and dimmed; a game that's ready has a card with its players,
ratings, score, length and opening. The report has the page: it and the phases scroll over the graph, each side's name at its
edge. A shared review's note has a row of its own under the header. A reviewed game just picked from your games
runs through first: Cassie's "Let's see how it went", the moves run up on the board (50ms each, 1.5 to 3s in
all), each piece gliding on its own (0.26s), so one can start before the last arrives, and no last-move squares; the graph
draws to a scan line, its badges as it reaches them. A beat (0.45s) later it fades into the report. A
tap skips it, Start review works during it, and it's never on a reload, a game opened at a move, or with reduced motion.

**Tab bar** (phones, TabBar.tsx): Home, Puzzles, Play, Feed and More in one pill floating 8px over the foot of the page and
in its middle, 360px wide (16px in from the sides on small phones) and 60px tall: a card's grey, solid, with a hairline round
it. The tabs share its width evenly. Each is its solid icon over its name (11.5px), the icons cut to their drawings and all
23px tall, More's three bars 17.7px, as they look bigger. The tab you're on is lit by a pill in the colour of the page you're
on, fading up at the touch (0.12s). The page itself changes at once, nothing sliding or fading. Play, in the middle, is a
tile in the main blue, lighter towards its foot (60x54px, radius 18px): its clock over PLAY in the initials' slanted
lettering (14px), on the lines of the other icons and names. It's the same on every page and never lit. Behind the bar the
page darkens into its own colour (to 75%, from 45px above it), the width of the screen. The tabs' top bar and the app's
status bar are the page's own colour. Nothing on the site is blurred, neither what's under a bar nor a board under a message
(it goes darker): blur makes phones stutter.

**More** (phones, More.tsx): the pages the bar has no tab for, none of them hidden behind a menu. You first, in a card: your
picture, your name over the bar to your next level, and your streak. Then Study, Community and Rookahead, each a heading over
cards two across (56px, radius 16px): a solid icon and a name, nothing under it. It fits one screen. A page opened from it slides in,
with Back; Load a game is a window over it.

**You on a phone** (YouFace.tsx): your picture as beside a board (38px), your level in a round green chip over the corner
(20px), a ring of what's behind it between them. It's at the left of Home's bar, the way to your profile, with your streak's flame beside it:
two buttons in one see-through ring (48px tall, the round buttons' outline), the chip inside it.

**Play on a phone** (App.tsx, .play-sheet): the one page that moves in from the bar. It comes up from the bottom over the page and the
bar in 0.24s, its name in the middle (20px) and a ✕ at the right, and goes back down off them (✕ or a back swipe), the
page under it where you left it. The real pages move, not pictures of them, so it starts at the tap.

**Cassie's eight levels** (CassieStage.tsx): the same rook and eyes growing up, nothing stuck on. Level 1 is a small
soft block with bumps for battlements and big shining eyes, white (pale pink in light); she grows taller, the
battlements sharpen and her colour deepens to the main blue (#1b4ef5 at level 8), and her face grows serious: plain
eyes at 4, flat brows at 5, arched at 6, brows tipped in over lowered lids at 7 and 8 (white eyes from 7). She's on
the player bars at her level. Her setup has no board: on desktop she's big where it would be, on a phone over the
card of choices (and no bar at the top). She floats over her shadow (3.4s, a little squashed as she lands), blinks,
reshapes into the level picked (0.32s), and talks in a bubble beside her head, rising and falling with her
(pages/play/cassieLines.ts): a line for her level, a word on the colour or time you pick, another line (and a happy
face) when she's tapped. The bubble is at her right, level with her head. A phone's times slide open under Time (desktop's grid) and stay open on a pick. Picks (You play, the times) are filled: the main colour, a lighter
2px edge, white words.

**Playing Cassie on a phone** (Play.tsx GameView, pages/play/cassieTalk.ts): at the top round Back and Board
settings, as on Analysis, and a small logo (30px) between them; Flip and Share are at the top of Board settings. The
board sits low, edge to edge, and the free room is over Cassie. Over the board: her face at her level (84px) and a
bubble beside it (room for two lines; a third grows it upward, never the board; its corner by her face is the tail),
then her pieces and her clock, which is as far over the board (20px) as yours is under it. Untimed, and before she's
taken anything, she sits right over the board. She has a word on her captures and yours, on checks, on a takeback or
a hint, every few quiet moves of hers, and at the end, in her voice for her level (keen at 1 to 3, cheeky at 4 to 6,
cool at 7 and 8); her answer to a draw offer shows there too. Under the board your bar: a 48px picture (without a
photo, your initial in #17171c on the light accent, the main blue 40% into white), the name beside it. Then the
moves in one line, and at the foot Takeback, Hint, Draw and Abort as big as Analysis's dock, and back and forward
only. No moves card. A new game opens on the board itself: blurred and darkened as while looking for an opponent online, the search's
piece working its way up and "Get ready…", then it clears (1.9s). The moves' line keeps its room before the first
move, so the board never moves. Once it's over the end marks show on the kings first; then the board dims (black
45%; white 40% on light) and a card rises onto it (0.5s from 28px lower and 86% size, with a little overshoot; 340px
at most, radius 22) with the result's mark (72px), how it ended, Review game in the main blue across it, and New
game and Rematch under it;
it shows once (when the game has just ended, or when you come back to a finished one): its ✕ (top right), a tap
off it, or going back through the moves shuts it for good. On the card the blue button has no glow; the outlined ones keep their line. Under it the page is set for what's next: the
Analyse at the top beside Board settings; the board higher; Cassie and you in small rows (40px face and 38px
picture, her last line in quotes under her name, small clocks, no captured pieces: your name alone, centred); the moves; a card to review the game (the result's
mark, "Review the game", how it ended, a ›; outlined in the main blue, with a wash
of the blue from the mark's side and a soft light of it behind the card, not round its edge); and at the foot Rematch outlined, New game in the main blue, and the arrows. When the game ends while you're on it the change
moves: the board, your row and the moves slide up to their places (0.45s, easing out), Cassie's small row fades in,
then the review card (from 0.2s) and the two buttons (0.3s and 0.36s) rise 18px into place; a game already over
when the page opens shows its last frame at once. The foot then has the
Analyse and the arrows. On a light page a waiting clock is the text colour 9% into the page, so it shows.

**Puzzles front** (desktop, puzzles/Start.tsx, Dashboard.tsx): no coloured card. Right: the four modes in Home's right
column's pattern (174px, 24px corners, words at the top left, one 52px subject, the faint glow), their subjects still: Home's
mate on a corner of your board, the calendar, the bolt, the fixed Blunder mark. Under them Practise next, as tall: its words
at the top left, its puzzle's board (142px) at the right. Middle: five `widget` tiles, then the
rating card, the column's width: the rating (32px) under its name, the stretch of time at the right, the line, and under a
hairline your numbers (17px over 12px) in four groups, each behind its own 28px mark: the piece, the bolt, the flame, the Blunder mark. It ends inside a 696px window: the line gives way, 120 to 240px tall.
Then the web of your themes beside two tables of three rows, together as tall as it.

**Puzzles front on phones** (puzzles/Start.tsx): the desktop front's parts in one column, with no bar at the top (Play's
front on phones has none either, and its cards grow to fill the screen (it covers the tab bar), Play online's controls
kept at its foot; their setups and games keep Back and the name). Tapping Coach, Cassie or Play a friend grows that
card into its page (0.45s, like an app opening from its icon, the front still behind it); Back shrinks the page into
the card again (router.ts, :root[data-zoom]). First the coach's line
(Elms Sans 700, 17px to 22px with the width, two lines kept so nothing moves) with its face (66px) at the right, as on
Home; the tabs, Play first: the four mode tiles two by two (12px apart), square with the same words as Play's four, and Practise next. 16px from the screen's
edges, 16px between, 20px above. The Dashboard's five tiles are 112px wide and scroll sideways.

**Dock** (phones, Dock.tsx): two groups of buttons over the foot of the page, the same on both. The right is always the
arrows': back and forward in a pill, each in a circle (--dock-ring, plainly off the pill in both themes). Adding a game's
foot has the same pill and sizes. On Analysis, Cassie (Play it out) is alone on the left in a pill like theirs, and never
shuts. On the left, while stepping: Explain and the better move (its badge and the
move), or Share for a Clutch, Brilliant or Legendary move, ringed. Off the game (Explain's moves or line, the better move, moves of your
own) Back to game, ringed in --link, has the better move's place ("Back" under 350px). Otherwise the
left has the one thing to do next, as a wide main-blue button (Load game, Review
game, Start review, Games' Add game; Cancel is outlined). The right one shuts to a circle, two plain arrows slid together
(0.34s): until there are moves, on the report (a tap on it starts the review), and on Analysis, where it floats on the card's
corner, while the list is scrolled down. A tap anywhere on a shut one opens it; scrolling back up, or a new move, opens it as
it was. In Games only one of the two is open (shut, Add game is a +). The list keeps the move on the board clear of it.

**Slides on phones** (across.ts): between Analysis' tabs only what's under the board slides, the board and the dock staying;
Add game comes up over the page from the bottom, where its button is, and goes back down; its own pages, and the board
editor, slide across as whole pages, with their buttons. 0.28s, as on desktop.

**Game review** (desktop): Analysis's frame. Until you step through it there's only the settings nut, and an X beside it
that clears the game (Load game is the pill again; not while it reviews), with the one thing
to do level with the board's top at the right, the puzzle pages' main-blue pill with its glow (Review game, Start review
or Load game; Cancel is outlined). Every main-blue button has the same glow (--go-glow: its blue 40% in 12px, and
25% in 6px, 2px down: close round it, not a haze), and only where it sits right on the page: on a card it has none. Cassie's head floats, glowing, beside her words: a bold first line and the rest under
it. While it reviews she says about how long is left. The report is a card: her words, then each side's name, accuracy
(66px tiles), its medals in a slim strip (24px) and the ten verdicts (34px rows, taller on a tall window), every number
under its player. Under it, once a game reaches two phases, a card has each side's accuracy in the opening, middlegame and
endgame, in the same tiles at 34px. The two scroll together, with a fade where the report goes on and a handle in the right
margin; the graph (124px) stays under them. In the bottom right corner of what's in view of the scores, a quiet button (two
chevrons, up and down, the way it grows) opens the scores and verdicts over all of it, all ten rows in view for a screenshot (not the phases): the sheet is
uncovered from where it was to the whole column and each row slides to its place (0.38s), lined up by its middle, where its text is; the button or Escape closes it
back where it was scrolled to, the same way. Stepping: Back and the title, then Analyse,
Play it out, Flip and the nut; a card with Cassie, the verdict and room for four lines of her words, then
Explain and the better move (or Share, or Back to game while Explain's moves, its line or the better move are on the board;
it goes back to the move, with Explain open again if it came from there) as pills, with Next in the main blue always at the right end; the moves over the
graph (84px), or Explain in their place; Share and the five move buttons level with the player below the board. Its Settings have Load game and
New board over the tabs.

**Bootcamp** (desktop): the analysis page's layout. Before one, a board at rest, Start (or Join) as the main-blue pill
level with its top, under an empty header, and a card headed by its name (the display face, 26px) with your name and
three lines on how it works. Starting one takes an account (signed out, the pill is Sign up, with Log in as words in the
card); joining doesn't. Its invite is a main-blue pill-shaped field with Copy inside it, closed with the X. In one, the
host has Back, the Analysis, Games and Openings tabs and the nut, with Share, New board, Set up position and Load
game behind it (there's no room for them). Load game goes straight onto everyone's board. Over the other cards, on every tab, the seats: eight 36px circles in a row with an
initial (the display italic) and a name, whoever has the board ringed in the main blue, empty ones outlined, and a
main-blue + for Invite in the first (host only). Under them, who has the board and one quiet pill (Take it back, Give it
back). A guest's seat opens a small menu for the host: pass them the board, or remove them. A guest has the host's name
for a title, the seats and their own engine, off at first: until it's on, no eval bar (its room stays), arrows or
verdicts. Arrows drawn by whoever has the board show for everyone. Titles in the header are set as the tabs are.

**Games and Add game** (desktop; Bootcamp and the Analysis board): a numbered list ("On the board" in the link blue;
Rename and Remove as words on the row you point at) over one wide Add game button, a main-blue pill: the only way to add. A click puts a game on the board as
it was left. In a bootcamp, added games wait in the list; alone, a game opens as it's added. Add game stays beside the
board, with Back and its name in the header: four rows (Make moves, Set up position, Your games, PGN or FEN), each with a
page whose one action is the blue pill level with the board's top. Make moves and Set up position bring a board of their
own, in the same place. PGN and FEN are two labelled boxes and no other words; once one's added, Add turns into Done, with
Add another beside it (it adds what's in the boxes, and stays) and "1 game added" as plain text at the left. A game
that's in the list isn't added again. Your games has pill tabs (Rookahead, with Cassie and online together, Chess.com,
Lichess) over one card, each row starting with the result's own mark (the cup, the knocked-out rook, the handshake). Set up position: the pieces in two rows of seven on
mid-grey tiles (so both colours show), Move and Erase at their ends, the picked one ringed in the main blue; then who's to
move, castling, en passant (only squares where it can happen), an opening from a searchable list, and the FEN with Copy.
The board editor at /editor is the same page.

**Switch** (`.switch`): every on/off setting. A short 40 × 28px track with a big white 20px knob, 4px in from its edge, on a
soft blue shadow; grey off, the main blue on. Pressed, the knob stretches the way it's about to go. The engine's over its
lines is the same at 24 × 14px.

**Boxes of choices** (`.play-pick`, Home's times, Sprint's modes): grey boxes side by side. Only the picked one changes: filled
deep navy (`--pick`, #00289e), with a 2px edge and words in a pale blue (`--pick-ink`), the same on dark and light. Never the
main blue, which is the Start button's.

**Pill tabs** (PillTabs.tsx): every row of choices on the site. A 36px outlined pill (44px large), its choice filled in
--here and sliding to the next (0.28s). --here is the colour of the page you're on in the sidebar, the navy #2e3b5c with
white words; in light, the main accent at 16% on the card with dark words. Not the main accent itself (#1b4ef5), which is
for buttons: a choice that's made isn't the next thing to do. Pages beside the board all end where the board does.

**Verdicts**: twelve, each with its badge: an even white layer (corners 24% of the badge) with the colour flat on it (corners 17.8%),
no shadow. The white is 6.5% of the badge each side, in whole screen pixels; on a light card it has a faint line round it. The mark is half
its height (15% bigger under 24px), centred by its own pixels. Legendary `!!!` (#6a35e0), Brilliant `!!` (#00a9a9), Clutch `!` (#1b44c6), Best
a star and Strong a thumbs-up (#4f9a3c), Solid a tick (#7a9a68), Theory an open book (#a98a62) and Forced an
arrow (#5b5f68) in white; Slip `?!` (#f5ac1d), Mistake `?` (#f48b7c), Miss `X` (#e4574a) and Blunder `??` (#cb3026) in
black (#140c0a). `!`, `?` and `X` are Saira Extra Condensed Black's, leaning 10°; the pictures are cut as sharply. Words
take the verdict's own colour for the theme (--verdict-*), as the badge's can be too light or too dark to read. On the
board a badge is half a square, 45% of it past the square's corner (inside it on the top rank and right-hand file), for
every verdict, popping in as the piece lands. A move's squares keep
the last move's colour, but for Legendary's, which turn its purple as it lands. Where a verdict is said in full (Fix your
mistakes, Bootcamp) and at a game's end, its badge is stamped on (it drops from 2.4 times its size, turned 14°, in 0.19s)
and its word slides out of the badge on a strip of its colour and back, as Legendary's and Brilliant's
names do, in capitals, Saira's heavy italic, no "!": to the right when it fits, off the piece. At the end the loser's king gets the knocked-out coach on red, the
winner's the rook cup on the main blue, and a draw a handshake on grey; the kings' squares take no
colour (a mated one is red because it's in check). The summary has all but Forced; the move list (and phones' strip) and the graph only Legendary, Brilliant, Clutch, Slip,
Mistake, Miss and Blunder, which also colour the move in the list.

**Eval graph**: straight lines from move to move, {colors.link} while White is ahead and grey while Black is, shaded to a
dashed middle. Verdict badges sit on it at 16px (1.5 times that on the open move), edged in the card's colour; where
they overlap, Legendary is on top, then Blunder, Brilliant, Miss, Mistake, Slip and Clutch. The open move has an 8px handle behind them.

**Big italic numbers**: the daily goal dialog's stepper ("**5** reviews a day") sets its number in
the display font's italic, 800, with its words in the same italic, 700. That italic is used only there and for
players' initials; Sprint's is Saira's.

**Play** (desktop): Analysis's frame. A game online has Moves, Chat (new lines counted in red) and Info as its words, then
the way to Lichess, Focus, Flip and the nut; against Cassie the title, then Share, Focus, Flip and the nut. One card:
the opening over the moves, the chat, or the game's facts (time, type, start, players). Level with the player below the
board: Takeback and Hint (Cassie; a count on their corner), Draw (a handshake), then Resign (a tilted flag), or Abort (a
raised hand) until both have moved, then the four move buttons. A draw offer, a rematch, an opponent who left or a lost
connection is said, and answered, at the foot of whichever page is open, so the moves stay put. Once it's over: Back,
Share in the place of the way to Lichess, then level with the board's top New and Rematch (outlined) and Review game in the main-blue
pill (New, after a game called off), a card with the result's mark (40px), how it ended and the new rating with its
change, and at the foot Analyse, which opens the Analysis board. A finished online game stays on Play while you're
there, so a rematch still stands; one that starts brings you back. **Focus** (four arrows out, in while it's on):
no sidebar, the players and clocks in a column beside a taller board, a player's card over the board; the ✕ in the corner or Esc leaves it.

**A player's row**: the name in bold (15px Cabin) with the rating beside it, as big but regular and muted, no brackets; once a rated
online game is over yours has its change after it, 1816 (+5). A name that opens a card isn't underlined: it fades a little. Under it the pieces taken: our own shapes
flat in one colour, 20px tall, their lines cut out so the page shows through, whatever board and piece set is picked. Black's are a grey with a
hint of blue (#8d94a3; #454c5b on a light page), White's #f5f5f5 (white with a #82868e edge on a light page). Identical ones stand together, 5px between kinds,
then the lead (+7) as the rating is. The clock is Barlow Condensed 600, 30px in a 40px box (31px on a phone's Play, 46px in Focus).

**Cassie on Play**: her head alone, as on the puzzle pages (48px with its glow, 64px in Focus, 38px on a phone, no circle), in her
player bar, in the face-off that opens a game, and when you review or analyse a game with her. A player bar has no
words of hers, only the name, the rating, the pieces taken and the clock. Her answer to a draw offer is said at the
foot of the moves for a moment, as an online game's news is.

**Play's setups** (desktop): Back, the title and the nut; the main-blue pill level with the board's top (Start game, Find a
game, Challenge, Connect Lichess); one card of choices, which scrolls with a fade and a handle on a short window. A
picked choice is filled deep navy with a pale edge. Cassie's times are always in view, a row a speed, after that speed's icon. Online the picked
time is a 68px block that opens the same rows under it (shut at first; picking one shuts them), with Rated (a trophy) or
Casual (a cup) beside it, and pressing that changes it. No list that can be shut starts open. A friend can be
challenged at blitz too; Lichess lets no app play bullet. For a friend, Opponent comes first: one 68px block like the time's, with their face, name
and whether they're around (or Invite by link), which opens Home's Play a friend window to change it; Rated is there only when both can play it on Lichess, everything else is played here. A link that's waiting: Cancel and Copy link
(Send link on touch), with the address in the card. On a phone Who is a row that opens a sheet, and under 845px of height the rows are 48px. Looking for someone (or waiting for a friend): Cancel,
outlined, a card with the time and how long it's been, and the board softly blurred (2.5px, with filter: Firefox can leave
backdrop-filter undrawn) and darkened, with the search's piece (see Motion) and a line of words on it.

**Player pictures**: circles, beside the board and in the sidebar. Without a photo, the
name's initial in the display font's italic, 800, half the circle's width: white on black for Black, black on white
for White.

### Get started

What a guest gets at `/` until they go in (src/lib/getStarted.ts): no sidebar or tab bar, only the brand, Log in and Sign up. One thing a
screen, each with one blue button: a board playing a real game with Cassie at its right corner and a soft glow (the only glow that isn't a
button's), the review with its coach, the eleven verdicts, a puzzle to try, Cassie's eight levels, play online, Bootcamp, the Android app, then
the footer. Get started turns into the username box where it stands. A phone has the same screens in one column, the words first. Boards: only
Brilliant and Legendary show their names; at mate both kings get a badge, in and out together.

**The blog** (scripts/build-blog.mjs, public/blog.css; a phone's is a tab of Community, pages/Blog.tsx): the newest post and the room over it
fill the window, its words on the dark blue (--navy) and its picture coming out of it on the right, under them on a phone; the
rest are two to a row, the picture over the words (beside them in the app). Every post has a picture of its own (blog/covers): a 3D
scene of our own pieces, logo, badges or screens on the board's blues, saying what the post is about. No stock photos. Behind it all a
faint board to the window's edges with a white knight (boardKnight.ts, boardKnight.css): it hops (0.3s) by real knight moves to where you
point or tap, its last squares fading behind it, takes the pawns it lands on, and hunts them when left alone; it never stands under a
card or a word. With reduced motion it only moves, at once, when you click. The posts themselves have no knight.

**Arrows** (src/lib/boardArrows.ts, the same on every board, the small ones and the blog's too): slim, see-through and instant, starting beside the piece and stopping short
of the one they point at; a knight's bends like its move unless a piece stands on the bend. White with Best's star is the move to play
(the engine's other lines thin and faint), slate what a piece is after (a pin when it's held to a better one, the tipped king when it's
mate), and a mistake you played its verdict's colour and mark. On an arrow of a square or so the mark is smaller and at its tail. On pale
boards a white one has a thin dark edge. In Game review the white one is the best move from the position shown, whoever's turn it is, and
slate what the move just played is after (lib/ideas.ts's threatsOf), two at most. Drawn by hand they're plain and softer (82%), in the
--draw-* colours: peach, with Shift coral, with Alt green, with both pink.

**A marked square** is filled whole (squaresSvg, .board-squares), 70% strong, over the last move's colour and under the letters and pieces: by hand in the
--draw-* colours, green for a hint, the coral for what a piece is after.

**A Brilliant or Legendary move** (src/lib/legendaryFlight.ts, the same in Game review, Bootcamp, a shared game on another site and here): the board darkens but for the way, the piece
jumps, hangs and drops in one motion, in step with its sound (a giant wooden piece slammed on its board at 0.56s: a one-square
move leaves slowly, a long one shoots off to make the same beat), and as it lands its badge is stamped on and a wave, purple for Legendary
and teal for Brilliant, brings the light back. Nothing leaves the board: on the top row the piece only comes nearer. A queen turns on the way on this page only.

## Motion

Nothing moves when a page arrives: the first frame is the final frame. Everything answers the pointer:

- A pressed button fades (opacity 0.7) and never moves or changes size; an icon button keeps its circle and only its
  icon fades (0.55).
- Cards themselves never move: no lift, no press. The art inside a card may move while it is pointed at.
- Card art moves with a spring (cubic-bezier(.34,1.56,.64,1), about 500ms): a piece makes its move, a board tips,
  the coach stands up straight.
- Numbers and bars may grow into place on hover, never on load.
- Solving a Rated or Daily puzzle moves one piece: it rocks on its foot, growing 8% as it leans (1.5s). On mate the
  king falls instead, away from the mating piece: knocked back 5°, it tips over its foot, lands flat in the middle of its
  square and its head bounces twice (0.8s). The squares it can't go to turn one flat red (#ff3907, #ee380a on
  a dark square) whose light falls on what's within half a square of them, a fifth as strong. Never in Sprint or
  when the next puzzle comes by itself; Piece animations in the puzzle settings turns it off.
- A Rated solve's points come with it: a square of the main blue (#5b8cff to #1f55fb to #1239d6, flat: no edge, no
  glow) grows out of the middle of the one the piece left until it fills it (0.36s), with "+30" on it in Saira, then flies to the
  rating itself, which counts up as it lands. The coach's Solved is the goal green, like the XP bar.
- A wrong puzzle move gets a round ✗, half a square wide and centred on the square's corner: white on #d81f2a, flat, its lines as thick as its thin white border. A right one gets no mark.
- A move's verdict badge pops in on its square; nothing spreads out around the piece, and the move's squares keep the
  last move's colour (the badge alone says the verdict), in shared pictures and GIFs too. Only a Legendary move's squares
  turn its purple, on the board.
- On Play on a wide screen, the card for a way to play grows into its setup's card, and Back shrinks it into that card
  again (0.4s, a gentle start); the coach's setup card becomes Cassie's in the game the same way. It keeps its colour and
  corners; what's on it fades out (0.1s) before what's next fades in (0.2s), as do the rest of the panel and, when the
  position changes, the pieces. The squares never move.
- Beside the board on Analysis and in a bootcamp, what changes slides across (0.28s; in from the
  right going forward, back out to it going back): under the tabs, just the cards; into Add game and its pages, all of
  it but the buttons below, which fade. The board doesn't move, and stays live.
- Looking for an opponent: over the board a pawn works its way up to a king, then round again (knight, bishop, rook and
  queen between), 1.46s each. The body crouches on its foot, stretches up as its outline flows into the next piece's,
  then lands and settles, its foot still. Plain white, no lines or edge, in one square of the board; it never folds over itself.
  Still, a pawn, with reduced motion.
- With reduced motion, all of it is instant.

## Do's and Don'ts

### Do

- Keep the page and cards neutral; let colour mean something.
- Use the white card for the one next thing to do, and the blue card for the other big way in.
- Make progress green, always.
- Keep every button a rounded rectangle (radius 12px; 10px in rows).
- Check the right column at 1536 × 696 before shipping.

### Don't

- Don't make pill buttons or round buttons (avatars and dots excepted, and Rated puzzles' Hint / Next puzzle pill and its round icon buttons, outlined in line-strong, as on Analysis, Game review and Play).
- Don't tint the page or cards with the accent.
- Don't put two blue cards or two white cards on one screen.
- Don't use primary blue as text on charcoal; use the link blue.
- Don't animate on load, and don't slide cards in. The one exception: the greeting's line types itself out from
  the left (24ms a letter) as the page opens, as if the coach were writing it.
- Don't use gradients on cards.

## Responsive behavior

### Breakpoints

- Desktop: 920px of page width and up, two columns.
- Phone: one column in the desktop's order, the same parts; no phone-only designs.
- A phone page you go into has one bar (`--bar-h`, 56–68px): Back in a circle at the left (`--bar-round`, 36–48px), the page's name in the middle (19px, the display face, a line under it if needed), its own button at the right in the same circle. No line under the bar. The board pages' bars use the same sizes.

### Touch targets

44px at least on phones.

### Collapsing strategy

Home on phones is the middle column under its own bar: your level and visit streak at the left in one pill, as at the greeting's end on a computer, and three icons at the right, no backgrounds (26px, as tall as the flame and on its line; both ends 18px from the screen's
edges): Search players
(a magnifier with a glint; a box near the top, clear of the keyboard), Messages (a speech bubble with the battlements on top) and the bell (the battlements
for its top), the last two with a red count of what's unread, and a shake now and then (below). No logo there. Then the greeting (22px, "Good evening!!", no
name) with the coach at its right (her glow as on desktop)
and her line under it, two lines kept for it; then the widgets, My games and the Brilliant moves, with Play over the
tabs. Desktop's sizes: widgets 120 x 128px (three and a bit in view), game rows 70px, the coach 66px. The tabs' pages have the sidebar's logo at the top left.

## Iteration guide

Change a token here first, then in src/index.css. A new colour must have a job in the Semantic list, or it isn't
added.

## Known gaps

- The palette is the first of our own; other colour themes come back only after testing.
- Phones' Play setups aren't redesigned yet.
- **Watch** (pages/Watch.tsx): a friend's game in the online game's page, its name where the tabs are, the moves to look back through, Flip and the arrows at the foot; once it's over, how it ended and Review game.
- **Your 2026 rewind** (/2026; pages/Year.tsx, components/YearCards.tsx): has the window to itself, always on its own colours. The start is on the dark blue (--navy) board pattern: Cassie, the name, the two sites, a username and a yellow (#ffcf4d) button. ‹ Home is at the top left, on a phone without its box. Seven 9:16 cards, one flat colour each (#0d2a85, #2458d3, #a5b9e8, #14152b, #0f5a43, #b9281f, #5b2fd0) under faint tilted squares: a few big words in Elms Sans, one picture, Cassie's line, the address and the username. A card with too few games behind it is left out. They move on by themselves and wait while you hold or point at them. A phone's card fills the screen in its colour. Every card is one SVG, so the picture shared is the card on screen; only movement is in year.css. Under a card Copy or Share (blue), Post to feed and Save picture (#262629; on a phone Share is white, the others see-through, Save only its icon). Post to feed is there for your own year alone, opens the feed's window, and then says See it on the feed. The ways in, until 15 January (lib/yearCard.ts): a 96px banner under Home's greeting on the same blue pattern (YearBanner.tsx), three of the cards fanned at its right with a white edge, an ✕ in the corner; it goes before a phone's other banners, one at a time. On the front page, a 44px button in the same blue over the headline, Cassie at its start.
