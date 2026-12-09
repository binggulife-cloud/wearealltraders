---
version: alpha
name: We Are All Traders — Chart Studio
description: >-
  Public-commons chart studio. Ink-black Swiss grid, bone type, one amber signal.
  Digital Anarchist × Public Commons & Love — 우리는 모두 트레이더다.
  SERVER LOGS: 0 · OWN YOUR DRIVE · NO GATEKEEPERS · objective = love.
  Default theme is pirate-night (잉크 블랙); the light theme paper-classic
  (오닐 인쇄 도판) lives under colors.paper. All values mirror app/css/app.css.
colors:
  # ── pirate-night (default dark · 잉크 블랙) ── html[data-mode="ink"]
  primary: "#FFB224"
  on-primary: "#0A0A0B"
  background: "#090B0E"
  surface: "#0C0E12"
  surface-raised: "#14171C"
  outline: "#20242A"
  outline-strong: "#343840"
  on-surface: "#ECE7DB"
  on-surface-variant: "#B6B1A5"
  muted: "#807C73"
  faint: "#4B4944"
  positive: "#5BD6A0"
  negative: "#F0503C"
  plot: "#090B0E"
  axis: "#8A867C"
  axis-strong: "#DAD5C9"
  candle-up: "#E8E3D7"
  candle-down: "#F0503C"
  volume-ma: "#B8823A"
  ma-fast: "#FF8A5C"
  ma-slow: "#96928A"
  relative-strength: "#6EA8FF"
  benchmark: "#6F6B63"
  tier-author: "#2DD4BF"
  tier-user: "#93C5FD"
  tier-ai: "#C084FC"
  trade-buy: "#34D399"
  trade-sell: "#FDA4AF"
  tag-background: "#ECE7DB"
  tag-text: "#0A0A0B"
  frame: "#4A4843"
  amber: "#FFB224"
  grid: "rgba(236, 231, 219, 0.07)"
  grid-major: "rgba(236, 231, 219, 0.115)"
  veil: "rgba(9, 11, 14, 0.88)"
  # ── paper-classic (light · 오닐 인쇄 도판) ── html[data-mode="paper"]
  paper:
    primary-text: "#92681C"
    background: "#E9E3D4"
    surface: "#F2EDE0"
    surface-raised: "#FAF7EE"
    outline: "#D3CBB8"
    outline-strong: "#B4AA93"
    on-surface: "#1B1714"
    on-surface-variant: "#4B4239"
    muted: "#655C50"
    faint: "#A99F8C"
    positive: "#047857"
    negative: "#B91C1C"
    plot: "#FAF7EE"
    axis: "#6B6156"
    axis-strong: "#261A14"
    candle-up: "#181512"
    candle-down: "#C42B2B"
    volume-ma: "#8A5A2B"
    ma-fast: "#C2611A"
    ma-slow: "#2A2420"
    relative-strength: "#1D4ED8"
    benchmark: "#8A8174"
    tier-author: "#106C5D"
    tier-user: "#1E40AF"
    tier-ai: "#6D28D9"
    trade-buy: "#047857"
    trade-sell: "#B91C1C"
    tag-background: "#1B1714"
    tag-text: "#FAF7EE"
    frame: "#3B1C12"
    amber: "#B4730A"
    grid: "rgba(59, 28, 18, 0.1)"
    grid-major: "rgba(59, 28, 18, 0.26)"
    veil: "rgba(233, 227, 212, 0.9)"
typography:
  body-md:
    fontFamily: '"Helvetica Neue", Helvetica, "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Arial, sans-serif'
    fontSize: 13px
    fontWeight: "400"
    lineHeight: 1.45
  body-chat:
    fontFamily: '"Helvetica Neue", Helvetica, "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Arial, sans-serif'
    fontSize: 12.5px
    fontWeight: "400"
    lineHeight: 1.62
  title-symbol:
    fontFamily: '"Helvetica Neue", Helvetica, "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Arial, sans-serif'
    fontSize: 15px
    fontWeight: "700"
    lineHeight: 30px
    letterSpacing: -0.01em
  label-button:
    fontFamily: '"Helvetica Neue", Helvetica, "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Arial, sans-serif'
    fontSize: 12px
    fontWeight: "600"
  label-mini:
    fontFamily: '"Helvetica Neue", Helvetica, "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Arial, sans-serif'
    fontSize: 11.5px
    fontWeight: "500"
  label-brand:
    fontFamily: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace'
    fontSize: 11px
    fontWeight: "600"
    lineHeight: 1
    letterSpacing: 0.06em
  label-segment:
    fontFamily: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace'
    fontSize: 11px
    fontWeight: "600"
    lineHeight: 1
    letterSpacing: 0.03em
  label-status:
    fontFamily: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace'
    fontSize: 10px
    fontWeight: "500"
    lineHeight: 1
    letterSpacing: 0.07em
    fontFeature: '"tnum" 1'
  mono-prompt:
    fontFamily: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace'
    fontSize: 12.5px
    fontWeight: "500"
    lineHeight: 1
  numeric-legend:
    fontFamily: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace'
    fontSize: 11.5px
    fontWeight: "500"
    lineHeight: 1.5
    fontFeature: '"tnum" 1'
  numeric-quote:
    fontFamily: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace'
    fontSize: 28px
    fontWeight: "700"
    lineHeight: 1.1
    letterSpacing: -0.03em
    fontFeature: '"tnum" 1'
  plate-headline:
    fontFamily: 'ui-serif, "New York", "Iowan Old Style", "Palatino Linotype", Palatino, AppleMyungjo, "Nanum Myeongjo", "Noto Serif KR", Georgia, serif'
    fontSize: 25px
    fontWeight: "700"
    lineHeight: 1.22
    letterSpacing: -0.02em
  plate-lede:
    fontFamily: 'ui-serif, "New York", "Iowan Old Style", "Palatino Linotype", Palatino, AppleMyungjo, "Nanum Myeongjo", "Noto Serif KR", Georgia, serif'
    fontSize: 14px
    fontWeight: "400"
    lineHeight: 1.72
  plate-kicker:
    fontFamily: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace'
    fontSize: 10px
    fontWeight: "600"
    lineHeight: 1
    letterSpacing: 0.16em
rounded:
  none: 0px
  kbd: 3px
  scrollbar: 9px
spacing:
  header-height: 44px
  chatbar-height: 40px
  status-height: 22px
  rail-width: 44px
  rail-button: 34px
  control-lg: 30px
  control-md: 28px
  segment: 26px
  control-sm: 24px
  chat-panel: 348px
  workbench: 372px
  plate-note: 336px
  watchlist: 224px
  timeline: 228px
  gap-xs: 5px
  gap-sm: 6px
  gap-md: 8px
  gap-lg: 10px
  gap-xl: 18px
components:
  app-shell:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
  header:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface-variant}"
    height: "{spacing.header-height}"
  header-symbol:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    typography: "{typography.title-symbol}"
    height: "{spacing.control-lg}"
  brand-wordmark:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface-variant}"
    typography: "{typography.label-brand}"
  layer-toggle-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    height: "{spacing.control-lg}"
    rounded: "{rounded.none}"
  segment:
    backgroundColor: "{colors.background}"
    textColor: "{colors.muted}"
    typography: "{typography.label-segment}"
    height: "{spacing.segment}"
    rounded: "{rounded.none}"
  segment-pressed:
    backgroundColor: "{colors.on-surface}"
    textColor: "{colors.background}"
  drawing-rail:
    backgroundColor: "{colors.background}"
    textColor: "{colors.muted}"
    width: "{spacing.rail-width}"
  rail-button-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    size: "{spacing.rail-button}"
    rounded: "{rounded.none}"
  chart-plot:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.axis}"
  chart-axis-strong:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.axis-strong}"
  chart-legend:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.on-surface-variant}"
    typography: "{typography.numeric-legend}"
  chart-grid:
    backgroundColor: "{colors.grid}"
  chart-grid-major:
    backgroundColor: "{colors.grid-major}"
  chart-future-veil:
    backgroundColor: "{colors.veil}"
  chart-frame:
    backgroundColor: "{colors.frame}"
  chart-candle-up-stroke:
    backgroundColor: "{colors.candle-up}"
  chart-candle-down-stroke:
    backgroundColor: "{colors.candle-down}"
  chart-volume-ma-stroke:
    backgroundColor: "{colors.volume-ma}"
  chart-ma-fast-stroke:
    backgroundColor: "{colors.ma-fast}"
  chart-ma-slow-stroke:
    backgroundColor: "{colors.ma-slow}"
  chart-relative-strength-stroke:
    backgroundColor: "{colors.relative-strength}"
  chart-benchmark-line:
    backgroundColor: "{colors.benchmark}"
  chart-tooltip:
    backgroundColor: "{colors.tag-background}"
    textColor: "{colors.tag-text}"
  annotation-author:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.tier-author}"
  annotation-user:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.tier-user}"
  annotation-ai:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.tier-ai}"
  trade-marker-buy:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.trade-buy}"
  trade-marker-sell:
    backgroundColor: "{colors.plot}"
    textColor: "{colors.trade-sell}"
  price-up:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.positive}"
  price-down:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.negative}"
  status-bar:
    backgroundColor: "{colors.background}"
    textColor: "{colors.muted}"
    typography: "{typography.label-status}"
    height: "{spacing.status-height}"
  status-creed-marker:
    backgroundColor: "{colors.amber}"
  divider:
    backgroundColor: "{colors.outline}"
  divider-strong:
    backgroundColor: "{colors.outline-strong}"
  disabled-glyph:
    backgroundColor: "{colors.faint}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.none}"
  panel-hover:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.on-surface}"
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-button}"
    height: "{spacing.control-md}"
    padding: 11px
    rounded: "{rounded.none}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-button}"
    height: "{spacing.control-md}"
    padding: 11px
    rounded: "{rounded.none}"
  chatbar:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    height: "{spacing.chatbar-height}"
  chatbar-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.mono-prompt}"
    height: "{spacing.control-md}"
    rounded: "{rounded.none}"
  chat-message-user:
    backgroundColor: "{colors.on-surface}"
    textColor: "{colors.background}"
    typography: "{typography.mono-prompt}"
  chat-message-bot:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-chat}"
  chat-mini-button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface-variant}"
    typography: "{typography.label-mini}"
    height: "{spacing.control-sm}"
    padding: 8px
    rounded: "{rounded.none}"
  chat-mini-button-pressed:
    backgroundColor: "{colors.on-surface}"
    textColor: "{colors.background}"
  chat-mini-undo:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    typography: "{typography.label-mini}"
    height: "{spacing.control-sm}"
  chat-mini-ai:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.tier-ai}"
    typography: "{typography.label-mini}"
    height: "{spacing.control-sm}"
  kbd:
    backgroundColor: "{colors.background}"
    textColor: "{colors.muted}"
    rounded: "{rounded.kbd}"
  workbench:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    width: "{spacing.workbench}"
  pad-quote:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.numeric-quote}"
  # ── paper-classic counterparts (O'Neil printed plate · 오닐 인쇄 도판) ──
  paper-app-shell:
    backgroundColor: "{colors.paper.background}"
    textColor: "{colors.paper.on-surface}"
    typography: "{typography.body-md}"
  paper-panel:
    backgroundColor: "{colors.paper.surface}"
    textColor: "{colors.paper.on-surface-variant}"
  paper-plate-note:
    backgroundColor: "{colors.paper.surface-raised}"
    textColor: "{colors.paper.on-surface}"
    typography: "{typography.plate-headline}"
    width: "{spacing.plate-note}"
  paper-plate-lede:
    backgroundColor: "{colors.paper.surface-raised}"
    textColor: "{colors.paper.on-surface-variant}"
    typography: "{typography.plate-lede}"
  paper-plate-kicker:
    backgroundColor: "{colors.paper.surface-raised}"
    textColor: "{colors.paper.primary-text}"
    typography: "{typography.plate-kicker}"
  paper-status-bar:
    backgroundColor: "{colors.paper.background}"
    textColor: "{colors.paper.muted}"
    typography: "{typography.label-status}"
  paper-status-creed-marker:
    backgroundColor: "{colors.paper.amber}"
  paper-chart-plot:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.axis}"
  paper-chart-axis-strong:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.axis-strong}"
  paper-chart-frame:
    backgroundColor: "{colors.paper.frame}"
  paper-chart-grid:
    backgroundColor: "{colors.paper.grid}"
  paper-chart-grid-major:
    backgroundColor: "{colors.paper.grid-major}"
  paper-chart-future-veil:
    backgroundColor: "{colors.paper.veil}"
  paper-chart-candle-up-stroke:
    backgroundColor: "{colors.paper.candle-up}"
  paper-chart-candle-down-stroke:
    backgroundColor: "{colors.paper.candle-down}"
  paper-chart-volume-ma-stroke:
    backgroundColor: "{colors.paper.volume-ma}"
  paper-chart-ma-fast-stroke:
    backgroundColor: "{colors.paper.ma-fast}"
  paper-chart-ma-slow-stroke:
    backgroundColor: "{colors.paper.ma-slow}"
  paper-chart-relative-strength-stroke:
    backgroundColor: "{colors.paper.relative-strength}"
  paper-chart-benchmark-line:
    backgroundColor: "{colors.paper.benchmark}"
  paper-chart-tooltip:
    backgroundColor: "{colors.paper.tag-background}"
    textColor: "{colors.paper.tag-text}"
  paper-annotation-author:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.tier-author}"
  paper-annotation-user:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.tier-user}"
  paper-annotation-ai:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.tier-ai}"
  paper-trade-marker-buy:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.trade-buy}"
  paper-trade-marker-sell:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.trade-sell}"
  paper-price-up:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.positive}"
  paper-price-down:
    backgroundColor: "{colors.paper.plot}"
    textColor: "{colors.paper.negative}"
  paper-divider:
    backgroundColor: "{colors.paper.outline}"
  paper-divider-strong:
    backgroundColor: "{colors.paper.outline-strong}"
  paper-disabled-glyph:
    backgroundColor: "{colors.paper.faint}"
---

## Overview

**We Are All Traders (우리는 모두 트레이더다)** is a public-commons chart studio: a
static, local-first web app for studying historical charts, drawing on them,
rehearsing a decision with simulated fills, and walking that decision out as a
file. There is no account, no server log, and no lock.

The visual identity is **Digital Anarchist × Public Commons & Love**. It speaks
through four lines that sit in the status bar of every screen:

> `SERVER LOGS: 0 · OWN YOUR DRIVE · NO GATEKEEPERS · objective = love`

"Anarchist" here means *no gatekeepers*, not *noise*. The surface is
disciplined, quiet and trustworthy:

- **Swiss grid** — hairline 1px rules, zero radius, flush-left type, dense but
  calm information. Panels meet edge to edge; nothing floats in a bubble.
- **Printed plate (인쇄 도판)** — the light theme borrows from the editorial chart
  plates of classic growth-investing books: parchment stock, a dark-brown
  frame, serif commentary beside the chart.
- **TradingView muscle memory** — the chart sits where traders expect it, the
  drawing rail is on the left, timeframes are in the header, `Space` plays a
  replay and `Esc` always gets you out.

What is explicitly **not** the brand: cheesy neon, glitch/scanline effects,
"hacker green" terminals, glows, gradients on chrome, skull clip-art, or
crypto-casino urgency. Rebellion is carried by *what the product refuses to
do* (log you, lock you, sell you), not by decoration.

Every page that shows prices also carries the educational disclaimer:
historical data and simulated fills, not investment advice.

## Colors

Two themes share one token vocabulary. The default dark theme's tokens sit at
the top level of `colors`; the light theme mirrors them under `colors.paper.*`.
Runtime switches via `html[data-mode="ink" | "paper"]`; the scene file stores
the theme as `pirate-night` or `paper-classic`.

Two further **skins** — `x-lights-out` and `x-dim` — benchmark the X (x.com)
interface. They are dark (`data-mode="ink"`) and are scoped by
`html[data-wat-theme="x-lights-out" | "x-dim"]`, so they override tokens and
geometry without touching the two themes above. See *X benchmark skins* below.

### Dual Themes

**`pirate-night` — 잉크 블랙 (default, dark)**

- **Background (#090B0E):** ink black. Also the chart plot colour, so the chart
  is full-bleed with no visible card.
- **Surface (#0C0E12) / Surface-raised (#14171C):** panels and hover states —
  steps of barely 2–4% luminance, separated by 1px rules rather than shadows.
- **On-surface (#ECE7DB):** bone, not white. Warm paper-ink type on black.
- **On-surface-variant (#B6B1A5) / Muted (#807C73):** secondary labels, axis
  captions, idle controls. **Faint (#4B4944)** is for non-text glyphs only.
- **Primary — Amber (#FFB224):** the *one* signal colour: active layer, focus
  ring, active drawing tool, the creed marker, primary buttons, undo. Text on
  amber is always **#0A0A0B**.
- **Positive (#5BD6A0) / Negative (#F0503C):** P&L and price change in UI text.
  On the chart, up-bars are bone (#E8E3D7) and down-bars are red (#F0503C):
  colour carries the *loss* signal; the gain stays neutral, as in print.

**`paper-classic` — 오닐 인쇄 도판 (light)**

- **Background (#E9E3D4)**, **Surface (#F2EDE0)**, **Plot / raised (#FAF7EE):**
  three parchment stocks. The chart sits on the brightest sheet like a plate
  tipped into a book.
- **Frame (#3B1C12):** the dark-brown plate frame around the chart in the
  O'Neil Plate layout.
- **On-surface (#1B1714)**, **variant (#4B4239)**, **muted (#655C50)**.
- **Amber** is darkened for paper: text uses **#92681C**
  (`color-mix(in srgb, #FFB224 52%, #1B1714)`), marks use **#B4730A**.
- **Positive (#047857) / Negative (#B91C1C)**, bars **#181512 / #C42B2B**.

### X benchmark skins

**`x-lights-out` — X 블랙 (Lights Out)** and **`x-dim` — X 딤 (Dim)** are opt-in
skins: one click on the header swatches, a sentence in the `wat>` bar ("X 스킨",
"X 블랙", "X 딤", "트위터 테마", "lights out", "dim"), or a link
(`?theme=x-lights-out`, `#theme=x-dim`). Every switch is one Undo entry.

| Token | x-lights-out | x-dim |
|:--|:--|:--|
| Background / plot | `#000000` | `#15202B` |
| Surface (search, inputs, bubbles) | `#16181C` | `#1E2732` |
| Hairline (every rule, 1px) | `#2F3336` | `#38444D` |
| Text | `#E7E9EA` | `#F7F9F9` |
| Secondary text | `#8B98A5` | `#8B98A5` |
| Primary — X blue (selection, focus, CTA, RS line) | `#1D9BF0` | `#1D9BF0` |
| Up bar / positive — X emerald | `#00BA7C` | `#00BA7C` |
| Down bar — X crimson | `#F4212E` | `#F4212E` |
| Negative text (lifted for 4.5:1) | `#FF4D57` | `#FF5A64` |
| Pivot, author notes, slow average — X gold | `#FFAD1F` | `#FFAD1F` |
| Fast average (brightest neutral) | `#E7E9EA` | `#F7F9F9` |
| Benchmark line, dashed | `#536471` | `#6E7F8D` |
| Modal scrim | `rgba(91,112,131,.4)` | `rgba(91,112,131,.4)` |

- **Four chromatic signals only.** Blue is selection and relative strength,
  emerald is up, crimson is down, gold is the pivot and the slow key average.
  Everything else is a neutral, so the chart stays sharp without glare.
- **Secondary text is `#8B98A5`**, which holds 4.5:1 on every X surface (7.1 on
  `#000000`, 6.0 on `#16181C`, 5.6 on `#15202B`, 5.1 on `#1E2732`). X's own
  `#71767B` reaches 4.58 only on pure black, so it is used for the status line
  in `x-lights-out` and nowhere on a raised surface.
- **Selected states are a blue tint with blue text** (`--x-select`), which keeps
  small labels above 4.5:1. Solid blue with white text (3.0:1, as on x.com) is
  reserved for the primary button, the send button, the user's chat bubble and
  the toast.
- **Geometry.** Pills (`9999px`) for the ticker picker, segments, buttons, chips
  and the floating `wat>` command pill; circles for rail tools and icon buttons
  with a `rgba(231,233,234,.1)` hover halo; `16px` hairline cards, menus and
  modals with no drop shadow. Menus and floating strips use X's soft glow
  instead of a shadow. Tabs carry a 4px rounded blue indicator.
- **Type.** The platform UI face (`-apple-system, BlinkMacSystemFont,
  "Segoe UI", Roboto, "Apple SD Gothic Neo", sans-serif`) for chrome and canvas
  labels; figures stay on the mono stack with `tabular-nums`.
- **The accent follows the skin** (amber ↔ X blue) unless the user has picked
  their own accent, which is kept. A dark layout preset keeps the X skin on.

### Chart series

| Series | pirate-night | paper-classic |
|:--|:--|:--|
| Fast moving average | `#FF8A5C` | `#C2611A` |
| Slow moving average | `#96928A` | `#2A2420` |
| Relative strength line | `#6EA8FF` | `#1D4ED8` |
| Benchmark (index) line, dashed | `#6F6B63` | `#8A8174` |
| Volume moving average | `#B8823A` | `#8A5A2B` |
| Simulated buy / sell marker | `#34D399` / `#FDA4AF` | `#047857` / `#B91C1C` |
| Future veil (blind replay) | `rgba(9,11,14,.88)` | `rgba(233,227,212,.9)` |

Users may recolour series; their edits are mirrored into the `--c-*` custom
properties at runtime. The tokens above are the shipped defaults.

Series that are only ever drawn as strokes or bar fills appear in `components`
as `*-stroke` entries holding just the stroke colour. They are judged against
the WCAG 1.4.11 non-text threshold (3:1 against the plot), not the 4.5:1 text
threshold. Never set running text in a series colour.

### 3-Tier Visual Separation (저자 · 나 · AI)

Every annotation on a chart belongs to exactly one tier, and the tier must be
readable from the mark alone — even in a screenshot, even in greyscale.

| Tier | Colour (night / paper) | Stroke | Label |
|:--|:--|:--|:--|
| **Author / historical** (저자 주석) | Teal `#2DD4BF` / `#106C5D` | solid | numbered disc ① ② |
| **User drawings** (내 드로잉) | Blue `#93C5FD` / `#1E40AF` | solid | user's own label |
| **AI overlays** (AI 주석) | Violet `#C084FC` / `#6D28D9` | dash-dot `[6, 3, 2, 3]` | always prefixed `[AI]` |

Rules: AI output is never drawn solid and never drawn without the `[AI]`
badge. Each tier can be hidden independently. Teal is reserved for authored
history; do not use it for UI chrome except the "panel open" state.

## Typography

### Zero-CDN rule

The app makes **zero external requests** for fonts (or anything else) on load.
No Google Fonts, no Typekit, no `@font-face` URLs. Three system stacks only:

- **Grotesk (UI default):** `"Helvetica Neue", Helvetica, "Pretendard Variable",
  Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Arial,
  sans-serif` — Pretendard is used only if already installed locally.
- **Mono (numbers, prompts, labels):** `ui-monospace, "SF Mono", Menlo,
  "Cascadia Mono", Consolas, "D2Coding", …, monospace`.
- **Serif (plate commentary):** `ui-serif, "New York", "Iowan Old Style",
  Palatino, AppleMyungjo, "Nanum Myeongjo", "Noto Serif KR", Georgia, serif`.

Korean is first-class: body text uses `word-break: keep-all` so Hangul words
are not split mid-syllable cluster.

### Financial numerals

Every price, percentage, volume, P&L, timer and table cell uses
`font-variant-numeric: tabular-nums` (`"tnum"`), right-aligned, in the mono
stack, so columns line up digit-for-digit and live values do not jitter.
Never set prices in proportional figures.

### Scale

| Token | Use | Spec |
|:--|:--|:--|
| `body-md` | base UI | 13px / 1.45, 400 |
| `body-chat` | chat bubbles | 12.5px / 1.62 |
| `title-symbol` | ticker in header | 15px bold, -0.01em |
| `label-button` / `label-mini` | buttons / inline chat controls | 12px 600 / 11.5px 500 |
| `label-brand`, `label-segment` | wordmark, timeframe segments | 11px mono 600, tracked |
| `label-status` | 22px status bar | 10px mono 500, +0.07em, uppercase |
| `numeric-legend` | OHLC legend on chart | 11.5px mono, tnum |
| `numeric-quote` | trade pad price | 28px mono 700, -0.03em, tnum |
| `plate-headline` / `plate-lede` / `plate-kicker` | O'Neil plate note | 25px serif / 14px serif / 10px mono +0.16em |

UI density can scale the stage font via `--density` (base 13px).

## Layout

### Fixed frame

The page is a three-row grid: **44px header · flexible stage · 40px chat bar**.
Header and chat bar never move; everything between them is drawn from the
scene file and may be re-docked.

### 2-Layer Progressive Disclosure

**Layer 0 — the chart (default, English-first `EN / KO` · `🔒 Locked`)**

1. Ultra-minimal fixed header (44px): left (`WE ARE ALL TRADERS.ORG`, `SYN-001 ▾`, `W | D`, `Replay`, `Blind`) and right (`AI`, `Drive`, `🔒` Lock/Unlock Layout, `EN` language toggle).
2. Slim left drawing rail (44px wide, 34px square buttons).
3. Full-bleed chart with direct canvas manipulation — drag right price axis (`ns-resize`, double-click Auto-fit), drag bottom time axis (`ew-resize`), drag internal Price/RS/Volume/Earnings dividers (`row-resize` with amber highlight), and drag drawings directly.
4. 22px status bar carrying the creed (`SERVER LOGS: 0 · …`).
5. 40px bottom chat bar with the `wat>` prompt, `AI · Local` chip, and up to four compact quick chips (`Candles`, `Paper Plate`, `Terminal`, `Undo`).

Layer 0 must feel like a familiar charting tool within one second. No
onboarding modal, no sidebar open by default.

**Layer 1 — `🔓 Unlocked` layout & workbench (click `🔒` or press `E`)**

Unlocking (`🔒` → `🔓 Unlocked` with amber glow) reveals a slim top toolbar
(`+ Add Module`, `Zen · Plate · Terminal · Studio`, `Workbench`, `🔒 Lock`),
module drag handles (`⋮⋮`), splitters, and edge drop zones (Top / Bottom /
Left / Right) for pointer-driven drag-and-drop rearrangement. Opening
`Workbench` slides in the 372px inspector column. While unlocked, keys `1`–`4`
transform the whole layout:

| Key | Layout | 한국어 | What changes |
|:--|:--|:--|:--|
| `1` | TradingView Zen | 젠 · 고요한 차트 | Rail + chart + status. Layer 0 baseline. |
| `2` | O'Neil Editorial Plate | 오닐 인쇄 도판 | `paper-classic`, framed chart, 336px serif note column, quarterly figures. |
| `3` | Anarchist Terminal | 아나키스트 터미널 | Rail + 224px watchlist + chart + earnings table + AI console + 1%-risk trade pad. |
| `4` | Motion / Shorts Studio | 모션 · 쇼츠 스튜디오 | Rail + chart + 348px card + 228px motion timeline; 9:16 / 16:9 export. |

`E` again (or `Esc`) returns to Layer 0. Panels open and close by animating
grid track widths to/from `0px`; they never overlay the chart.

### Spacing

Spacing is tight and rule-based (5 / 6 / 8 / 10 / 18px). Controls come in four
heights: 30px (header), 28px (buttons, chat input), 26px (segments, chips),
24px (inline chat mini controls).

## Elevation & Depth

Depth is expressed with **1px rules and tonal steps**, not shadows. Panels sit
flush and are separated by `outline` (#20242A) or `outline-strong` (#343840)
hairlines. A single heavy shadow exists only for true overlays (command palette,
menus): `0 24px 80px rgba(0,0,0,.6)` at night, `0 24px 70px rgba(59,28,18,.28)`
on paper. Chat bubbles from the assistant use an inset 2px amber left rule
instead of a drop shadow.

## Shapes

The X benchmark skins replace this section's rule with pills and 16px cards
(see *X benchmark skins*); what follows describes the two house themes.

Radius is **0px** everywhere — buttons, panels, inputs, chips, swatches. The only
exceptions are functional: `kbd` hints at 3px, scrollbar thumbs at 9px, and
status dots / numbered author discs, which are circles. The active layer dot
is a square rotated 45° — a diamond, the brand's only ornament.

## Motion & Micro-interaction

Motion values are kept in prose, not in the token map, because the current
linter release does not read a `motion` key yet.

- Panels and workbench: 460ms, `cubic-bezier(0.22, 1, 0.36, 1)` on grid track
  widths, with a 300ms fade delayed 80ms.
- New chat messages rise in over 240ms with the same easing.
- Hover and border changes: 150ms.
- No looping animation on chrome. Replay and motion-timeline playback are user
  initiated. Honour `prefers-reduced-motion` by removing travel and keeping
  opacity changes.

## Voice & Content Strategy

Short, plain, warm Korean first, with compact uppercase English labels for
system chrome (`TOOLS`, `STATUS`, `WATCH`). Status-bar creed is English and
monospaced: `SERVER LOGS: 0 · OWN YOUR DRIVE · NO GATEKEEPERS · objective = love`.
Assistant replies say what changed in one sentence ("테마를 오닐 종이(라이트)로
바꿨어요.") and offer the controls to adjust it. Never promise returns, never
urge, never say "buy now". Every price surface carries the education-only
disclaimer.

## Components

### Button × Conversational Hybrid Pattern

Two input channels, one rule: **high-frequency actions get a button; everything
else is a sentence.**

- **Buttons (최소 버튼):** timeframe, drawing tools, replay, the Layer toggle,
  buy / half-sell / close. These stay one click or one key away.
- **Conversation (`wat>`):** customisation and heavy modding — themes, colours,
  indicator settings, layouts, "make the RS line thicker and dashed". Typed
  into the 40px chat bar (`⌘K` / `Ctrl+K` focuses it; `⌘K` on an empty bar
  opens the command palette).
- **Inline controls under the reply:** each assistant reply ends with a
  dashed-rule tray of *mini* controls (`chat-mini-button`, 24px) and sliders
  for exactly the settings it just touched, so the user fine-tunes by hand
  instead of re-prompting. AI-related minis use violet (`chat-mini-ai`).
- **Undo is always offered:** every reply that changed state shows
  `↩ 되돌리기` (`chat-mini-undo`, amber outline). `⌘Z` / `Ctrl+Z` undoes and
  `⇧⌘Z` redoes the same stack.

### Core components

- **Header** (`header`, `header-symbol`, `segment`, `segment-pressed`,
  `layer-toggle-active`) — pressed segments invert to bone-on-ink.
- **Drawing rail** (`drawing-rail`, `rail-button-active`) — active tool is a
  solid amber square; the AI-layer toggle instead shows a violet inset rule.
- **Chart** (`chart-*`, `annotation-*`, `trade-marker-*`) — see Colors.
- **Status bar** (`status-bar`, `status-creed-marker`).
- **Chat** (`chatbar`, `chatbar-input`, `chat-message-user`,
  `chat-message-bot`, `chat-mini-*`) — user lines are bone blocks prefixed
  `wat>`; bot replies are ink blocks with an amber left rule (violet when the
  AI could not resolve, dashed when it is a system note).
- **Buttons** (`button`, `button-primary`) — 28px, 0 radius, 1px rule.
- **Workbench** (`workbench`, `pad-quote`, `kbd`).
- **Paper plate** (`paper-*`) — the same components on parchment stock.

## Do's and Don'ts

### Accessibility

- Text/background pairs in `components` meet WCAG 2.x AA (≥ 4.5:1); the linter
  checks them. Colours used only for strokes, rules and glyphs
  (`faint`, `benchmark`, `frame`, `outline*`, grids) are declared without a
  `textColor` and must never carry body text.
- **WCAG AA calibrated:** the `muted` text tone ships at **4.74:1** on night
  ink (`#807C73` on `#090B0E`) and **5.13:1** on paper (`#655C50` on `#E9E3D4`),
  matching `app/css/app.css` so all declared text/background pairs pass WCAG
  2.x AA (≥ 4.5:1) with 0 linter warnings.
- Never encode meaning by colour alone: AI marks are dashed *and* badged;
  up/down values carry a sign; the active tool is filled, not just tinted.
- Focus is always visible: `2px solid` amber outline, 1px offset.
- All icon buttons have an `aria-label` and a tooltip with their shortcut.

### Keyboard

- `Esc` is the universal way out, peeling one layer at a time: active drawing
  tool → open menu → Layer 1 → chat panel. In a text field `Esc` only blurs.
- Single-letter shortcuts (`E`, `R`, `H`, `W`, `D`, `F`, `B`, `V`, `X`, tool
  letters, `1`–`4`) are ignored while typing, while composing Hangul (IME),
  and while a dialog or the command palette is open — they must never steal
  keystrokes from the `wat>` bar.
- Modifier shortcuts are limited to `⌘/Ctrl+K` and `⌘/Ctrl+Z` (`+⇧` redo);
  do not bind other browser-reserved combos.
- `1`–`4` only act in Layer 1, so a stray digit never reshapes Layer 0.

### Do

- Keep amber singular — one amber thing per region.
- Draw AI output dashed with `[AI]`; keep author history teal and solid.
- Use tabular mono numerals for every number.
- Keep requests at zero: system fonts, inline SVG icons, no analytics.

### Don't

- Don't add neon glows, glitch effects, scanlines, gradients or rounded cards.
- Don't load web fonts or any asset from a CDN.
- Don't open sidebars, tours or modals on first load — Layer 0 is just the chart.
- Don't make customisation require a settings maze; route it through `wat>`
  with inline controls and undo.
- Don't use inline `style=""` attributes; the deployed CSP forbids them.
