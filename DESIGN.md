---
name: Glimpse
description: A night photo-magazine edit sheet for browsing a Mac's photos and videos from a phone on the same Wi-Fi.
colors:
  signal-red: "#E4402B"
  matte-black: "#0B0B0C"
  raised-black: "#121211"
  viewer-black: "#050505"
  toast-black: "#151413"
  print-white: "#F2EFE9"
  print-white-2: "#CFC7B8"
  warm-gray: "#8B8781"
  faint-gray: "#6F6B64"
  hairline: "rgba(242, 239, 233, 0.16)"
  hairline-strong: "rgba(242, 239, 233, 0.32)"
typography:
  wordmark:
    fontFamily: "Archivo, PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 760
    lineHeight: 1
    letterSpacing: "0.16em"
  date:
    fontFamily: "Archivo, PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 520
    lineHeight: 1.45
    letterSpacing: "0.22em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Archivo, PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Archivo, PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Archivo, PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "8px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0.16em"
  folio:
    fontFamily: "Archivo, PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "8px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.1em"
    fontFeature: "tnum"
rounded:
  none: "0px"
  dot: "50%"
spacing:
  hair: "1px"
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  touch: "44px"
  bar: "56px"
components:
  masthead:
    backgroundColor: "{colors.matte-black}"
    textColor: "{colors.print-white}"
    rounded: "{rounded.none}"
    height: "56px"
    padding: "0 16px"
  wordmark:
    textColor: "{colors.print-white}"
    typography: "{typography.wordmark}"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.print-white-2}"
    rounded: "{rounded.none}"
    size: "44px"
  group-mode-chip:
    backgroundColor: "transparent"
    textColor: "{colors.print-white-2}"
    rounded: "{rounded.none}"
    height: "30px"
    padding: "0 7px"
  search-field:
    backgroundColor: "transparent"
    textColor: "{colors.print-white}"
    rounded: "{rounded.none}"
    padding: "7px 0"
  filter-chip:
    backgroundColor: "transparent"
    textColor: "{colors.print-white-2}"
    rounded: "{rounded.none}"
    padding: "0 9px"
    height: "30px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.print-white}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "44px"
  lead-plate:
    backgroundColor: "{colors.raised-black}"
    textColor: "{colors.print-white}"
    rounded: "{rounded.none}"
  frame-tile:
    backgroundColor: "{colors.raised-black}"
    textColor: "{colors.print-white}"
    rounded: "{rounded.none}"
  toast:
    backgroundColor: "{colors.toast-black}"
    textColor: "{colors.print-white-2}"
    rounded: "{rounded.none}"
    padding: "11px 13px"
  folder-sheet:
    backgroundColor: "{colors.matte-black}"
    textColor: "{colors.print-white}"
    rounded: "{rounded.none}"
    width: "440px"
  viewer-bar:
    backgroundColor: "{colors.viewer-black}"
    textColor: "{colors.print-white-2}"
    rounded: "{rounded.none}"
    height: "56px"
  status-bar:
    backgroundColor: "{colors.matte-black}"
    textColor: "{colors.warm-gray}"
    rounded: "{rounded.none}"
    height: "52px"
  scan-bar:
    backgroundColor: "{colors.matte-black}"
    textColor: "{colors.warm-gray}"
    rounded: "{rounded.none}"
    padding: "10px 16px"
---

# Design System: Glimpse

## Overview

**Creative North Star: "The Night Edition"**

Glimpse is the late-night proof sheet of a photo magazine: a dark desk, one warm work lamp, a date written like a plate caption, one lead image, and the rest of the day's frames pressed into a tight hairline grid. The interface is a picture desk's annotation layer — folios, times, sizes, folders — laid directly on the black, not a consumer photo album wrapped around it.

The world is deliberately unsentimental. There are no rounded cards, no floating shadowed chips, no glass panels, and no second accent color. Photography is the only color on the page. Chrome is matte black and warm print white with 16% ink hairlines, and hierarchy comes from tracking, tiny caps, and placement rather than from large type. Red appears as a live signal or a consequence: a station dot, a focus ring, the KILL stamp, an error, the current state of a filter.

Density is the product. On a phone the first viewport already shows the masthead, a continuous path line, today's date and frame count, a 4:3 lead plate with its caption rail, and the start of a three-column grid. The system never needs a dashboard, a toolbar, or a decorative hero; every element is either a photograph, a caption about it, or a control that stays at the edge of the frame.

**Key Characteristics:**
- Matte black planes (`#0B0B0C`, with a true-black viewer at `#050505`) and warm print white type.
- Hairline rectangles everywhere; radius 0 except 4–5px status dots.
- One signal red (`#E4402B`) for live, kill, error, and focus — never a surface fill.
- Archivo alone, used editorially through weight and letter-spacing; tiny 8–11px labels are the default voice.
- One lead plate per day, then a 3 / 4 / 5 / 6-column 1:1 grid separated only by 1px lines.
- Deletion is a visible red KILL stamp followed by an undo receipt, never a silent disappearance.

## Colors

A two-temperature palette: matte black and warm paper white, with a single red that behaves like a signal lamp.

### Primary
- **Signal Red** (`#E4402B`): The only saturated UI color. It marks the live/local station dot, the search caret, the focus ring, the KILL border and stamp, the viewer's delete control, errors, the current zoom readout, and the commit of an active search. It stays small and state-bound; photographs supply the page's actual color.

### Neutral
- **Matte Black** (`#0B0B0C`): The page, masthead, status bar, folder sheet, and every bar surface.
- **Raised Black** (`#121211`): Image fallback, grid tile background, and folder-row hover — one step up from the page, no shadow.
- **Viewer Black** (`#050505`): The full-screen plate viewer shell, separated from the page by a 10%-opacity hairline rather than elevation.
- **Toast Black** (`#151413`): The fixed undo receipt; the only surface that sits above the page with its own fill.
- **Print White** (`#F2EFE9`): Primary type, active controls, and the reversed folio chip on the lead plate.
- **Print White 2** (`#CFC7B8`): Dates, secondary captions, icon buttons, and viewer metadata.
- **Warm Gray** (`#8B8781`): Small metadata, placeholders, filter counts, and the status bar.
- **Faint Gray** (`#6F6B64`): Quiet chevrons and resting icons.
- **Hairline** (`rgba(242, 239, 233, 0.16)`): Every divider, grid separation, bar border, and wire in the path line.
- **Hairline Strong** (`rgba(242, 239, 233, 0.32)`): Interactive hairline rectangles — chips, outline buttons, the toast border, and the path underline in state copy.

### Named Rules
**The Photograph-Only Color Rule.** Photography is the only chromatic content. UI chrome stays within black, warm white, warm gray, and signal red; never tint a surface, icon, or label to compete with an image.

**The Signal Red Rule.** Red is a state marker, never a surface. It appears on live/local status, focus, the kill gesture, errors, and the current state of an active control; it never fills a card, a button, a heading, or a large area. Rarity is what makes the KILL stamp legible.

**The 16% Hairline Rule.** Structure is drawn with one pixel at 16% ink. Use the 32% step only where the line is an interactive outline (chips, outline buttons, toast, state list emphasis); never use a full-opacity white rule.

## Typography

**Display Font:** Archivo (with PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui fallbacks for Chinese)
**Body Font:** Archivo (same stack)
**Label/Mono Font:** Archivo (same stack; tabular numerals instead of a mono face)

**Character:** A single grotesque worked like editorial caption type. The voice is not a display serif or a fashion italic; it is the precise, slightly wide-set sans of a photo desk's caption strip. Hierarchy is achieved by weight, uppercase, and tracking at very small sizes, not by scale.

### Hierarchy
- **Wordmark** (760, 19px on phone / 22px at ≥640px, `.16em` tracking, uppercase): `GLIMPSE` in the masthead only. On ≤380px screens it drops to 17px and `.12em`.
- **Headline** (600, 24px, `-0.02em`): Empty, error, and no-match state titles only.
- **Title** (400–520, 11–13px): Viewer file name, lead caption name, folder-row labels, search text.
- **Body** (400, 14px, 1.45): Base document text; state descriptions step down to 12px / 1.7 in warm gray.
- **Label** (400, 8–10px, `.12–.22em`, uppercase): Day metadata, caption rails, status bar, filter chips, viewer meta, section metadata. Dates use `.22em`; the folio uses tabular numerals.
- **Folio** (400, 8px in grid / 9px on lead, `.10–.12em`, tabular numerals): Four-digit ordinals (`0001`…) in the top-right corner of every frame.

### Named Rules
**The Caption-Scale Rule.** Most interface type lives at 8–11px. If a label needs emphasis, add tracking, weight, a rule, or a corner placement before adding size; 24px is reserved for a state headline and the wordmark is the only other large mark.

**The Folio Rule.** Order is always four digits with leading zeros, tabular, in the top-right corner of the frame — white chip on the lead plate, translucent black chip on grid tiles. A folio is never a headline, a section number, or a margin ornament.

**The Single-Grotesque Rule.** One Latin family carries every role. Do not introduce a second display face, a mono face, or an editorial serif; the magazine feeling comes from spacing and small caps, not from a type pairing.

## Layout

Mobile-first at 390×844. The page is one vertical edit sheet: sticky 56px masthead (wordmark, continuous path line, search toggle), an optional search row that sticks beneath it at `top: 56px` and takes its natural content height (about 60px, since its actions are true 44px targets), optional filter chips, then day sections. Each day is a header with date and count, one full-width lead plate (4:3 on phone) with its caption rail, and a 1:1 grid of the remaining frames. A fixed 52px status bar (plus safe-area inset) closes the bottom; the app reserves that height with `padding-bottom`.

Spacing follows a 4 / 8 / 12 / 16 / 24 / 32 rhythm, with 44px as the control and touch height, 52px for the status bar, 56px for the masthead (64px at ≥640px), and 57px for folder rows. Phone gutters are 16px; the lead and caption rail are inset 16px, while the grid bleeds edge to edge and is separated only by hairlines. Day headers sit at 18px top / 10px bottom.

At ≥640px the masthead becomes 64px, the lead and caption-rail insets become 24px, the lead becomes a banner with height `min(52vh, 560px, (100vw - 48px) / 2.33)`, and the grid moves to four columns. At ≥900px it is five columns; at ≥1280px, six. Content is capped at 1320px; the masthead, search row, filter row, and page column align to an edge of `max(16px, (100vw - 1320px) / 2)`. The folder sheet becomes a 440px right-side drawer at ≥640px and the toast becomes a centered 520px receipt; below that the sheet is full-screen and the toast is inset 16px from the sides with its bottom at `calc(64px + safe-area)`.

Layering order in the shipped artifact: status bar 30, masthead 40, search row 39, folder sheet 80, viewer 100, toast 120. The search row's sticky top is 56px on phone and 64px at ≥640px.

### Named Rules
**The Plate-then-Grid Rule.** Every day opens with exactly one lead plate and a caption rail; the rest of the day is a hairline grid. Never render a uniform wall of equal tiles — the lead is what makes the page an edit.

**The Hairline Grid Rule.** Frames are separated by 1px 16% hairlines, not gaps. No card padding, no rounded masks, no floating gutters between photos; the grid is pressed together like a printed contact sheet.

**The 52vh Lead Rule.** On desktop the lead may widen into a banner, but its height never exceeds 52vh (and never 560px, and never wider than a 2.33:1 crop). The grid must stay visible in the first viewport.

## Elevation & Depth

There are no box shadows, no blur, no backdrop-filter, and no glass. Depth is built from adjacent blacks — viewer black, page black, raised black, toast black — separated by hairlines, plus a 2px red inset border for the kill state. The only gradient that touches content is the lead caption's bottom scrim (`transparent → rgba(8, 8, 9, 0.84)`); the skeleton uses a single gradient placeholder line. The KILL stamp carries a black text-shadow (`0 0 14px rgba(0, 0, 0, 0.8)`), which exists solely to keep red type readable over an arbitrary photograph. None of these is an elevation token.

### Named Rules
**The Flat-Plane Rule.** Surfaces are flat at rest and in every state. Do not add shadows, glows, borders with blur, translucent panels, or glass to suggest depth; use a darker plane or a hairline instead.

**The Scrim-Only Gradient Rule.** A gradient is allowed only when it protects text over a photograph. Never use a gradient as decoration, a button fill, or a way to make a surface feel premium.

## Shapes

Every container, control, chip, tile, toast, and bar is square: radius 0. The only circles in the system are 4px status dots (the masthead station, the status-bar live dot, and the folder-sheet action dot); the 6px toast dot is a square. The form language is the hairline rectangle: 1px at 16% ink for structure, 1px at 32% for interactive outlines, 2px signal red for the kill border. Icons are hand-drawn 1.5px strokes with round caps and joins (`viewBox 0 0 24 24`), never glyphs, filled icon fonts, or brand marks.

Image geometry is fixed: 4:3 for the lead plate on phone, a bounded widescreen banner on desktop, and 1:1 for every grid frame with `object-fit: cover`. The folio and video tag are small square chips laid at the frame corners; they are flat, not floating.

### Named Rules
**The Square Corner Rule.** Radius is 0 on every surface and control. If a shape needs to feel softer, it does not belong in this world; the only permitted `50%` is a 4–5px status dot.

**The Hand-Drawn Hairline Rule.** Icons are 1.5px currentColor strokes with round caps, sized 10–24px. No filled pictograms, emoji, icon fonts, or 1px hairline icons that disappear at small sizes.

## Components

### Masthead
- **Shape:** Sticky 56px bar (64px at ≥640px), page-black, 1px hairline bottom; 16px padding (page edge at ≥640px).
- **Wordmark:** `GLIMPSE` at 760 weight, `.16em`; pressing it clears folder and search and returns to the top.
- **Path line:** A 44px hit area with a 4px signal-red station dot, an optional root crumb in warm gray, a flexible 1px wire, the current crumb in print-white-2, and a 12px chevron in faint gray. It opens the folder sheet; the whole path is the control, not just the text.
- **Search toggle:** A 44×44px icon button in print-white-2, brightening to print white on hover.
- **Group mode chip:** A 30px square hairline chip (32% border, 9px / `.12em`) between the path line and the search toggle, showing the current grouping (`日期` or `文件夹`). Tapping it switches the waterfall between date sections and folder sections; the label brightens to print white in folder mode, and the `::after` inset extends the hit area to 44px. The choice persists in `localStorage`.

### Search and Filters
- **Search row:** Sticky under the masthead, page-black, hairline bottom; 16px gutters. Transparent 13px input with `.02em` tracking, red caret, warm-gray placeholder, no box or outline around the field. The row grows to about 60px because its two actions are true 44px targets.
- **Search actions:** `清除` (9px, `.14em`, warm gray) and `完成` (9px, `.14em`, signal red) sit at the trailing edge as true 44×44 flex targets (`min-width`/`min-height`, no pseudo-element hit area).
- **Filter chips:** 30px-high square rectangles with a 32% hairline border, 10px label, print-white-2; the removal `×` is signal red. Hit area is extended to 44px via an inset pseudo-element. A `显示全部` reset (9px, `.14em`, warm gray) sits at the far right.
- **Filtering state:** The status bar shows the filtered count against the full library (`0 / 30 项`) when a folder or query is active.

### Day Section
- **Header:** Date as `2026.11.26` (11px / 520 / `.22em`, tabular, print-white-2) with `21 FRAMES · 1 VIDEO` at the right (8px / `.18em`, uppercase, warm gray). The count is the day's frames, not the whole library; singular is `FRAME`.
- **Lead:** The first frame of the day, with its caption rail.
- **Grid:** The remaining frames in 3 columns on phone, 4 / 5 / 6 at 640 / 900 / 1280px.
- **Folder variant:** In folder grouping the header shows the child folder name at 13px / 520 / `.02em` in print white (truncating with an ellipsis) instead of a date, keeping the `N FRAMES · M VIDEO` meta. A folder header is a button with a 12px faint chevron and a 44px extended hit area; it drills into that folder. The `本目录` group holding files that sit directly in the scope is plain text and does not drill. The lead, grid, and folios are unchanged; the caption rail's trailing cell shows the lead frame's date instead of its folder path.

### Lead Plate (signature)
- **Shape:** Full-width within 16px gutters, 4:3, page-black fallback, `object-fit: cover`; on desktop a banner bounded by `min(52vh, 560px, (100vw - 48px)/2.33)`.
- **Folio:** White chip at top right (`2px 5px` padding, 9px, `.12em` tracking, tabular), reversed to page black.
- **Caption scrim:** The bottom 36px fades from transparent to `rgba(8, 8, 9, 0.84)`; file name 11px / 520 in print white, format line 9px uppercase `.12em` in print-white-2. Video leads place a 9px play glyph before `VIDEO · ` in that format line; no video tag is drawn over a lead plate.
- **Caption rail:** Below the plate, a 1px hairline bottom and a single 8px uppercase line: ordinal + time, extension, size, and the folder path right-aligned and truncated. Values are tabular.
- **Behavior:** `cursor: zoom-in`; click or Enter opens the viewer; long press (430ms, cancelled by 10px of movement) triggers the kill state; Delete/Backspace also kills. On fine pointers a 30px hairline trash control appears at top left on hover or focus-within.

### Frame Tile (signature)
- **Shape:** 1:1, hairline right and bottom, no radius, no gap, `object-fit: cover`, raised-black fallback.
- **Folio:** Top-right translucent black chip (`rgba(11, 11, 12, 0.6)`) with 86%-opacity print white, 8px / `.10em` / tabular; 9px at ≥640px.
- **Video tag:** Bottom-left, 18px high, translucent black, 7px uppercase `.16em`, with a filled 1.5px play triangle; grid-only (a video lead states its kind in the caption instead).
- **Hover (fine pointers only):** Image brightens to `filter: brightness(1.05)` and the 30px trash control appears at top left; focus-within reveals it for keyboard users.
- **Focus:** 1px signal-red outline at `-3px` offset so it sits inside the pressed grid.

### Kill State (signature)
- **Trigger:** Long press in the library (380ms hold before the request), the trash control, Delete/Backspace, or the viewer's red trash action.
- **Treatment:** Image drops to `grayscale(0.85) brightness(0.42)`; a 2px signal-red inset border draws around the frame; a `KILL` stamp appears centered in signal red, 13px / 700 / `.4em` on tiles and 20px / 760 / `.5em` in the viewer, over a 35–55% black scrim.
- **Outcome:** The frame is removed only after the stamp (roughly 340–380ms) and the API moves the file to the macOS Trash; a receipt appears with `撤销`. A failed delete becomes a red-bordered error receipt. The mark is the point: deletion is announced, not silent.

### Plate Viewer
- **Shell:** Fixed, full-screen, viewer-black, top bar 56px plus safe-area; 10%-opacity hairline separators instead of shadows.
- **Top bar:** 44px close button; centered counter `0001 / 30` (9px / `.18em` / tabular, print-white-2); the current zoom (`2.0×`) in signal red when magnified; a text `链接` copy action (8px, red when copied), a 44px download icon, and a 44px red delete icon.
- **Stage:** Image contained at 100% and transformed with `translate3d` + `scale`; 240ms `cubic-bezier(0.19, 1, 0.22, 1)` transform, disabled while dragging. Swipe left/right past 70px (with <90px vertical drift) changes frame; vertical drag past 100px closes; a second tap within 300ms toggles 1×/2×; pinch clamps 1×–4×; nav zones are 44×72px at 50% opacity on the stage edges.
- **Video:** Native `controls`, `playsInline`, poster thumbnail; playback position is remembered per path in local storage. A decode failure shows a red-bordered, page-black notice with a download link.
- **Caption:** 12px file name plus an 8px uppercase meta line (date · time · extension · size · relative path), truncating rather than wrapping.
- **Keyboard/AT:** Dialog semantics, focus trap, Escape closes, arrows navigate, Delete deletes; body scroll is locked.

### Folder Sheet
- **Shape:** Full-screen page-black sheet on phone; 440px right-side drawer with a 1px left hairline at ≥640px. Header 56px plus safe-area with close and refresh; title `文件夹` 10px / `.22em` uppercase, centered.
- **Path:** Wrapping breadcrumb of warm-gray path steps separated by `/`, current step in print white.
- **Rows:** 57px hairline-separated rows; folder icon 17px in warm gray, 13px label in print white, right-aligned 9px tabular count, 14px faint chevron. Hover raises the row to raised black.
- **Footer:** A 44px `只看这个文件夹 · N 项` outline action with a 4px red dot before it, `包含全部子文件夹` at 8px, the LAN instruction, and a copyable LAN URL. Missing roots and fetch errors use signal red.

### Undo Receipt (Toast)
- **Shape:** Fixed with 16px side insets and `bottom: calc(64px + safe-area)` on phone (centered 520px at ≥640px), square, 32%-hairline border, toast-black fill, 11px message in print-white-2.
- **Content:** 6px square red dot, message (`已移入废纸篓`, `已恢复`, or an error), an underlined `撤销` that is itself a 44×44 flex target (`min-width`/`min-height`; `-11px` vertical margin keeps the receipt compact), and a 28×28 close control with an 8px pseudo-element hit area. With the 10px gap, the two targets clear each other by 2px, so the close cannot steal the undo tap.
- **State:** Trashed receipts take a 65%-red border; error receipts take a solid red border. They last 8s with undo, 4.2s otherwise, and enter with a 260ms `cubic-bezier(0.19, 1, 0.22, 1)` rise.

### Status Bar
- **Shape:** Fixed bottom, full width, 52px plus safe-area inset, page-black, 1px hairline top, 8px uppercase `.16em` warm-gray type.
- **Content:** 5px red live dot, `电脑 · 局域网`, and right-aligned `30 项 · 7.6 MB` in print-white-2, tabular; filtered views show `visible / total`.

### States and Loading
- **State pages:** Max 560px wide, 72px top padding; 24px / 600 title, 12px / 1.7 warm-gray copy, hairline state lists, and 44px outline actions. The three shipped states are `读不到照片` (error), `没有符合条件的照片` (empty filter), and `还没有找到照片` (empty library, with `GLIMPSE_ROOTS` guidance and root status).
- **Skeleton:** Date, meta, lead, rail, and nine tiles in `#141413` / `#171716`, breathing between full and 70% opacity on a 1.8s loop.
- **Scan progress bar:** During the first index (or after a root change), a 9px uppercase `.14em` bar sits at the top of `main`, directly above the skeleton and below the masthead/filters: 5px signal-red live dot, `正在建立索引` in print-white-2, and right-aligned tabular warm-gray counts (`{found} 项已找到 · {indexed} 项已处理`), or `读取文件夹…` before the walk has found files. It has a 1px hairline bottom, 16px phone gutters (`var(--edge)` at ≥640px), no percentage, no new surface, and no new color; it disappears once the index is ready and the day sections render.
- **Focus:** Global `:focus-visible` is a 1px signal-red outline at 3px offset; frames pull it inside at `-3px`.
- **Reduced motion:** All animation and transition durations clamp to 0.01ms under `prefers-reduced-motion: reduce`; auto-scroll is disabled.

## Do's and Don'ts

### Do:
- **Do** keep every day a lead plate plus a hairline grid; never substitute a uniform tile wall.
- **Do** put a four-digit tabular folio in the top-right corner of every frame, white on the lead and translucent-black on tiles.
- **Do** draw structure with 1px 16% hairlines and interactive outlines with the 32% step.
- **Do** use Archivo at 8–13px for chrome, with tracking and uppercase doing the editorial work; reserve 24px for state headlines.
- **Do** keep signal red small, state-bound, and rare: live, focus, kill, error, current state.
- **Do** give every control a true 44px hit area: search `清除`/`完成` and the toast's `撤销` are 44×44 elements themselves, while visibly smaller chips, close controls, and resets use pseudo-element extension; keep all visible controls square.
- **Do** announce deletion with the KILL stamp and follow it with an undo receipt.
- **Do** keep icons at 1.5px currentColor strokes with round caps, and preserve the red focus ring and reduced-motion behavior.

### Don't:
- **Don't** round the corners of cards, tiles, chips, buttons, sheets, or toasts; radius 0, with circles only for 4–5px status dots.
- **Don't** add box shadows, glows, blur, glass, or translucent floating panels; depth comes from black steps and hairlines.
- **Don't** introduce a second accent color, colored chrome, or decorative gradients; the scrim under lead captions is the only gradient that is not a skeleton placeholder.
- **Don't** enlarge the folio into display numerals or move it out of the frame corner.
- **Don't** use a display serif, a mono face, or a second type family to make the page feel more editorial.
- **Don't** place rounded, shadowed chips or floating action buttons over the photo grid; that is the album default this world rejects.
- **Don't** animate chrome or add scroll effects; limit motion to the skeleton breathe, refresh spin, toast entrance, and plate transform, all under the reduced-motion clamp.
- **Don't** use glyph icons, emoji, or filled icon-font imagery in place of the 1.5px drawn icon set.
