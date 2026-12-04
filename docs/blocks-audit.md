# Astro Blocks audit

**2026-11-28.** This audits `main` at `4753988`, where the items are at v0.1.2. It follows [quality-playbook.md](quality-playbook.md).

**Verdicts for the 18 items:** 11 keep, 7 polish, 0 redesign, 0 hold.

**Status:** all seven polish items and the shared fixes shipped in **v0.1.3**. Decisions 1–3 were taken, 4 is deferred, and 5 keeps the button as it is.

**Form kit (2026-11-30, unreleased):** three `primitive` items for a site's own `<form>`, after an audit of AI-built sites found a 72px input beside a 56px one, a raw radio dot inside a filled pill, and a green banner above a re-armed empty form. `field` (one labelled native control), `choice-group` (radio or checkbox chips) and `form-status` (a receipt that replaces the form, or an error summary above it). No client JavaScript and no backend; `action` and `method` stay on the site's form. Measured on a scratch page at 390 and 1440, with and without a `box-sizing` reset: two fields side by side, one with a wrapping error and one with a hint, keep identical control tops and heights (44px at 390, 46.4px at 1440), as do date beside select and url beside number, in a grid and in a stretching flex row. Chips and error-summary links are 44px tall. Contrast, lowest of default, paper, ink and grove: error text 4.78 (grove, on the surface), control and chip borders 3.62 (grove, on the surface). `--color-border` in `tokens.css` measures 2.97 on white (2.75 in ink), under WCAG 1.4.11's 3:1, so controls draw their border from the text color instead. `header-minimal` gains a `brand` slot (the home link keeps `brand` as its accessible name); its default example renders 0 px different from v0.1.9 in all four themes at both widths, and below 44rem the brand and action share row 1 with the links on row 2. `npm run shots -- --themes default,paper,ink,grove --sheet --interact --stress field choice-group form-status header-minimal`: 0 problems.

**v0.1.21 (2026-12-03):** **`hero-editorial` `0.1.1`** and **`hero-program` `0.1.1`** set their display titles at `var(--leading-display, 1.08)` instead of a hard-coded `0.96` and `0.95`, which let a descender touch the next line's ascender: hero-editorial's own example at 1024 and 1440 (default) and at every width in paper, hero-program with long copy at every width, by 1 to 6px. **`header-editorial` `0.1.6`** sets its wordmark at `var(--leading-display, 1.08)` instead of `0.95`, and **`hero-typographic` `0.1.6`** drops the poster title's `0.92` for the `--leading-tight` the statement title already reads (1 by default, 0.98 to 1.04 in the pairings), so the poster stays the most tightly set title in each theme. A wrapping wordmark touched by 1 to 5px in default and paper, and a wrapping poster title by 0.5 to 11px in default, paper and grove, at 390 and 1440; neither touches now in default, paper, ink or grove. A theme that wants tighter display leading sets the token. **QA:** `npm run shots` checks display text (any text in an `h1`–`h3`, and text at 28px and up) for touching lines and for ink cut off by a clipping box or a side of the page, waits for the images it captures to decode, and takes `--widths`. Both checks judge only what the capture shows, after transforms and clipping, and `scripts/shots-probe.mjs` proves them against 22 named cases that must fire or stay silent in full-page and viewport captures. Across all 49 items in default, paper, ink and grove at 390, 768, 1024 and 1440 with `--interact --stress`, it reports the 63 problems the previous checker did (long-copy overflow in color-field, grain, line-work, marginalia, seal and type-lockup, color-field's display paragraph cut by that overflow, filter-collection's 42px sort buttons, compare's row links at 768) and 14 it missed: footer-wordmark's `aria-hidden` fitted name loses the last glyph's ink to its `overflow-x: clip` in paper (5 to 18px) and grove (1 to 2px), because the trailing `-0.04em` letter-spacing is counted in the fitted width. Each is left for its own fix.

**v0.1.20 (2026-12-02):** **`schedule` `0.1.3`** wraps every day link onto visible rows and breaks long labels within their targets. At 64rem of available width the bar sticks via CSS, with a shared height limit and heading offset. **`header-minimal` `0.1.7`** shares the opening’s `tone`, with a tone-specific divider, muted nav links and full-strength focus and current-page colors. **Gallery:** example paths derived from usage and preview sources now render an explanatory page. Preview stages handle form submission and pager navigation, and usage examples retain site-relative links.

**v0.1.19 (2026-12-02):** composition range and finish, from an audit of all 60 items for overlap. **Audit decisions:** the three heroes all converged on split or full-bleed openings, and no opening served a visitor who arrives with a task or for a date, so three new heroes cover jobs no existing item does (`hero-front-desk`, `hero-editorial`, `hero-program`), while poster and placement needs became variants of existing heroes rather than new items. A price list and a multi-location visit section had no home (`features-editorial` carries sentences, not prices; `footer-columns` carries links, not hours), so `menu-list` and `locations-visit` are new; a mosaic archive is a `gallery` layout, not a new block, because the semantic job (captioned figures) is the same. **New blocks** (`0.1.0`): `hero-front-desk` (status, three to six large task targets, a ruled facts strip), `hero-editorial` (twelve-column spread, the picture stepping below the title, colophon rail), `hero-program` (season identity, dates and the next sessions as dated rows), `menu-list` (groups, dotted or ruled leaders meeting the price on the last line of a wrapped name, tags; no disclosure widgets), `locations-visit` (ruled cards, hours, directions and call actions aligned at the foot). **Variants:** `hero-typographic` 0.1.5 adds `layout="poster"`, a `meta` dateline and `tone`; `hero-immersive` 0.1.5 adds `align="top" | "middle"` with scrims that follow the copy and a `caption` label; `gallery` 0.1.1 adds `layout="mosaic"` (a hole-free nine-figure rhythm) and `tone`; `schedule` 0.1.2 adds `tone`, handing the band's roles to its children so the sticky day bar follows. Existing defaults are unchanged: with no new prop set, every existing example renders as before. **New techniques** (`0.1.0`, one CSS file each, no JavaScript): `type-lockup`, `image-mount`, `diptych`, `marginalia`, `line-work` (Site Boulder's gradient line-work card plus a ledger), `color-field`, `scroll-reveal` (the narrative scroll accent card's milestone rule plus a media settle, transform and opacity only, behind `@supports (animation-timeline: view())` and `prefers-reduced-motion: no-preference`). **Asset:** `duotone`'s example and `/techniques` hotlinked a commit-pinned `raw.githubusercontent.com` photo, which a `default-src 'self'` capture blocks; both now use `public/gallery/bench-by-the-window.svg`, drawn for this repository (MIT, provenance in the file), which syncs with the gallery's other SVGs. The annotated-figure markers were re-placed on it. **Gallery:** `/techniques` covers fourteen techniques in four brands (adding a photo-free civic office and a dark modern studio) and three new compositions, one with no techniques at all; new `/compositions` opens one library's content five ways in four brands, then shows mosaic, visit, schedule and menu sections in the same identities. Layouts link `/gallery/favicon.svg`, so no page 404s on `/favicon.ico`. **Fixed, pre-existing:** the production build's CSS minifier (lightningcss) folds `animation-timeline` into the `animation` shorthand, which browsers reject, so every scroll-driven animation was dropped from built pages while working in `astro dev`: `header-transparent`'s solid-on-scroll (now 0.1.6), `compare`'s sticky-column edge (now 0.1.2) and the techniques page's route draw-in. All of them, and `scroll-reveal`, now write longhands; a computed-style probe on the built preview reads each `animation-name` and timeline back.

**v0.1.18 (2026-12-02):** the installable visual vocabulary becomes one `technique` category. **New CSS items** (`technique`, `0.1.0`, `placement: inline`), each one small stylesheet under `src/styles/techniques/`, installed with `registry_add` and imported from the theme: **`cut-edges`**, **`grain`** and **`duotone`**, carried over from Site Boulder's render-checked recipe cards with the selectors and invariants unchanged: notches cut a decorative `::before` so content and focus rings are never cropped, `:dir(rtl)` mirroring, a 1px `CanvasText` outline under forced colors, an `@supports` oklab ramp with the `--ramp-solid`/`--ramp-ink` pair under `prefers-contrast: more`, and a greyscale fallback for duotone under forced colors. The only edits: explicit token fallbacks (required by the build), and the card's bare `.ticket` rule scoped to `.cut.ticket`. **Recategorised:** `screen-tone`, `seal` and `annotated-figure` move from `primitive` to `technique` (sources unchanged). `screen-tone` drops its `grain`, `grainy gradient` and `textured gradient` tags, which now belong to `grain`, and each docs line points to the other. **`hero-typographic`:** `useWhen` and `summary` frame the words as the focal material (a poster headline, or real hours and terms), no longer a fallback for missing imagery. **Build:** `technique` is a valid category, and usage rewrites `import "../../styles/` for a page in `src/pages/`. **Gallery:** `/techniques` imports the three stylesheets the registry installs instead of inlining them, drops the one-surface-one-device cap in favor of "each technique needs its own source and job", and adds *Techniques working together*: a restrained editorial quarterly (duotone and seal), a bakery (grain and a scalloped slip) and a single-screen cinema (grain ramp, screen tone and ticket stubs). The index gains a Techniques category. `CodeBlock`'s Copy button no longer wraps mid-word at 390px (`white-space: nowrap`, `flex-shrink: 0`). **Platform follow-up:** Site Boulder's `registry_search` ranks only `foundation` and `primitive` items after sections, so `technique` items now lead an unfiltered browse until its pinned snapshot and that rule are updated.

**v0.1.17 (2026-12-02):** three optional design devices from SBO-18's design-primitives research, all `primitive` `0.1.0`, static and without client JavaScript. **`screen-tone`:** a two-token ramp through a dot, line, hatch or grain screen. `mask` mode lays a ground-colored sheet with the marks cut out over the ramp, so the ramp's stops stay fixed to the field however `--screen-angle` turns the screen (the rotated sheet is a square as wide as the field's diagonal). `--screen-fade` makes the textured-gradient fade. Hatch intersects two masks (`-webkit-mask-composite: source-in`, then `mask-composite: intersect`). `threshold` mode multiplies a grey ramp by a tonal pattern and cuts it with `contrast(20)`, so marks grow with tone; it is colored with `lighten` and printed with `multiply`, or with `darken` and `screen` when `ground="dark"`. **`seal`:** text on a circular `textPath`, spaced to the exact circumference by `textLength`, so the join is seamless; short facts repeat to fill the ring; over-long ring, center or kicker text fails the build. **`annotated-figure`:** marker coordinates are physical (`left`/`top`), because they belong to the image and must not mirror in RTL. Every marker is a dark plate with a light ring, readable on light and dark photos. Leaders are a light halo under a thin line, and the key is an `<ol role="list">`. All three drop their decoration under `forced-colors` and `prefers-contrast: more`. **`tokens` `0.1.6`:** the `--action-shadow` comment no longer offers a hard offset as its only example; values are unchanged. **Gallery:** `/techniques` renders all nine SBO-18 techniques in two fixture brands (Cedar Street Cycles, light; The Blue Lantern, dark), with the six merged recipe cards' CSS verbatim. Checks in Chromium at 1440, 390, forced colors, more contrast and reduced motion, for `/techniques` and the three block pages, plus the canvases in paper, ink and grove at both widths: 38 renders, 0 failed requests besides the workbench's missing favicon, 0 console errors, 0 horizontal overflow. Text contrast: 64 distinct text styles, lowest on a solid ground 6.56:1; text over ramps at least 8.09:1 at the stops it crosses. **Found while verifying:** a `view()` scroll accent inside an `overflow: hidden` ancestor never moves, because the ancestor becomes its scroll container. The gallery panel and `screen-tone` use `overflow: clip`.

**v0.1.15 (2026-12-01):** from SBO-18's research into 28 live sites (brief: https://arborthreads.com/artifacts/art_375e57b2-69d4-4542-881a-ede2e59b35b3). **New `gallery`** (`0.1.0`, `content`): captioned images in reading order. The `sequence` layout spans wide images and sets square (74%) and tall (54%) ones narrower, centered or alternating. There is also a `grid` contact sheet with an optional crop ratio and a `rail` that is keyboard-scrollable once focused. A `pair` keeps before and after (or object and making) side by side above 34rem. The optional static counter reads "03 / 12". Every image is a `<figure>` with a `<figcaption>`, alt is required and width/height reserve space. No client JS. **`collection` `0.1.3`** gains `layout="links"`: top tasks as a verb phrase plus one line of scent, whole-row targets, and at most `--_columns` columns chosen from the item count (up to 4 in one row, then 4 or 3 across, whichever divides the set or leaves at least two on the last row), each at least 15rem; at narrower widths, where fewer columns fit, an odd count such as 7 can still leave one task alone; the other layouts are unchanged. **Every item but `tokens` gains `meta.summary`**: the job-plus-key-props line Site Boulder shows agents before they search, emitted as `summary` in `catalog.json`. The build fails if it is missing, over 160 characters, or names a prop, slot or object field the component lacks. **Tags:** job words added (facts: hours, address, location; schedule: classes, lineup, calendar; features-editorial: prices; field: rsvp, newsletter) and sector-only tags removed from headers, heroes, walkthroughs, features and footers, because they collided with job words in search. `finder` was prototyped and held for a real use case. Checks: `npm run shots -- --themes default,paper,ink,grove --contrast --sheet --interact --stress gallery collection`: 0 problems, lowest token pair 5.66 (paper, muted on surface). Gallery credits read the muted token at full opacity: 6.79 default, 6.31 paper; an 85% opacity draft measured 4.46 on paper and was removed. Rail: two ArrowRight presses scrolled 688px with a visible ring. **Release review fixes** (from independent design and exact-head code reviews of 6bdf9d4 and a re-check of c478a8e):
- **gallery alignment:** the centring and alternating rules apply only to `sequence`. All rail images now share one top edge, and pair figures keep their own alignment.
- **gallery viewport cap:** sequence figures are capped at 80svh × their aspect ratio, so each fits the viewport with its caption at 1440×900 and 1280×720. Pairs get the same cap at twice the width (774px and 646px tall at 1440×900 and 1280×720).
- **gallery pairs and grid:** before and after images align at the top, even with a wrapping caption. The grid uses 1, 2 or 4 columns, so a pair spanning two cells fits a row, and figures keep their reading order (no dense flow, which would renumber them visually). Put a pair after an even number of single figures to avoid a gap before it. Pair captions read at text strength. Image bottoms in the grid are level.
- **gallery details:** images get an inset hairline and quiet alt text. A rail is labelled by its heading (unique when `id` is passed) and renders no focusable region when empty. Images load lazily throughout.
- **gallery types:** `items` is typed `(Figure | Pair)[]`, so the catalog lists both shapes. Grid and rail examples were added.
- **collection links:** tasks are paragraph links, adding no headings to the outline. The grid has a closing rule. The arrow is set like a quiet Button's.
- **build:** the summary check validates object fields inside braces against the component's types, including tuple members, and reads the last balanced parenthesised group. It caught `features-bento`'s non-existent `stat`.
- **build:** catalog types now include members inherited from local interfaces. `footer-cta`'s `Action` gained `label`, `href` and `target`, and no other type changed.
- **Re-run:** the shots command above, now including the grid and rail examples: 0 problems.

**v0.1.14 (2026-12-01):** brand action-shape tokens (`tokens` `0.1.3`, `button` `0.1.4`) and unforked `filter-collection` + `compare-tray` composition (`filter-collection` `0.1.2`, `compare-tray` `0.1.1`). Added `--action-border-color: transparent` (keeping 1px border width for control-row height parity) and `--action-shadow: none` to `tokens.css`; `Button.astro` reads both while `.quiet` resets border-color/shadow cleanly, and `.fc-btn-solid` reads `--action-shadow`. Added `toggleLabel` to `FilterCollection.astro` (SSR-`hidden` `[data-ct-toggle][data-id]` button in flex-gap card footer with pressed `✓` and `:disabled` styling) and `cards={false}` + `for` to `CompareTray.astro` (detached fixed bottom tray shown only when items are selected, JSON item payload for filtered-out selections, delegated clicks, external toggle sync, visible-toggle focus return, chips hidden below `40rem`, `scroll-padding-bottom`, keeping `section` placement). Verified in Chromium at 390px and 1440px (control-row height parity `Δ = 0.00px`, SSR-hidden toggles, filtered-out persistence, 4-item cap, Escape + focus return, Clear all focus return, and customized brand buttons with `.quiet` reset).

**v0.1.13 (2026-12-01):** control-row height parity in `filter-collection` (`0.1.1`). Scoped shared row-control CSS variables on `.fc-bar` (`max(16px, var(--step--1))`, `1.4` line-height, `0.5rem` vertical padding, `1px` border, `min-block-size >= 44px`, `min-block-size: 0` on nested combobox input and icon controls, and `display: contents` on `ui-combobox-clear` and `ui-combobox-trigger`) eliminated the 2.8px desktop (5.5px at 150% zoom, 7.1px at 200% zoom) height step-down between search/combobox controls and Apply/Reset buttons across all four gallery themes and type pairings, while keeping wrapping labels unclipped and unrelated buttons untouched. Also moved `hidden` onto the inner `<button>` of `ui-combobox-clear` so `@ui-sdk/web/combobox` reveals clear buttons when a value is selected while staying hidden without JS, and preserved full 42px trigger height before JS upgrades.

**v0.1.12 (2026-12-01):** added three optional interactive blocks (`detail-dialog`, `filter-collection`, `compare-tray`) built on exact-pinned `@ui-sdk/core@0.1.0-beta.23` and `@ui-sdk/web@0.1.0-beta.23` via `npmDependencies` (keeping internal block `dependencies` closure separate). All 31 static blocks remain unchanged (0 B JS).

**v0.1.11 (2026-11-30):** two accessibility fixes to choice-group from an independent review. A checked but disabled chip had the accent fill under muted text, about 1.3:1. It is now a soft accent tint with full-strength text, measured 9.29–13.01:1 in the four gallery themes. In forced-colors mode the fill disappears, so a checked radio chip was indistinguishable; checked chips now show a 3px `Highlight` border, with padding that keeps their size. Gallery renders are unchanged (16 of 16).

**v0.1.8 (2026-11-29):** from a real install on Site Boulder's full-width v7 starter. Every header and footer `Link`, including actions and the footer credit, takes an optional `target`, and `_blank` adds `rel="noopener noreferrer"`. Before, a CMS menu's external-link target was dropped when a block replaced the starter's header or footer. The twelve section blocks that fill their parent (all but hero-immersive, which breaks out of its column) now say so in their docs, so they go inside the page's content column. No visual change.

**v0.1.7 (2026-11-29):** design pass on ten blocks from an independent pixel critique, judged on paired before/after renders at 390 and 1440 in all four gallery themes (`qa/before`, `qa/after`). `qa/after-stress` (interact and stress) reports no problems. The rows say what changed. Shared fixes: the inverse band (footer-cta, footer-wordmark) reads two new tokens, `--color-inverse-bg` and `--color-inverse-text` (default: the text/background swap), so the theme decides it and the visitor's OS colour scheme does not; dark themes set them to their surface and text. A new `--sticky-top` (default 6rem) clears a sticky site header for every sticky part and anchor target in article, timeline, features-editorial, facts and schedule.

**v0.1.7 new items, `facts` and `schedule`:** in the `content` category for visitor jobs that aren't marketing: inspecting one thing, and finding a time or a place. Judged in all four gallery themes at 390 and 1440, with `--interact --stress`, plus scratch pages for varied content (a ledger with key figures and an untitled group, a sheet without media, one day with one track, five days with two tracks, long titles, unparsed times): 0 problems. `timeline` hands event programmes to `schedule` in its registry text; its source is unchanged.

**v0.1.7 review fixes** (from the review of the v0.1.6 pin): blocks no longer assume the site sets `box-sizing: border-box`. Without that reset, v0.1.6 buttons were 68px tall (lg 85px), and the floating and transparent headers opened their menus 5px and 16px over the bar; now buttons are 46px (lg 56px) and the menus clear the bar by 7px and 8px, as with a reset. The same applies to header-editorial's topline, article's contents, facts' disclosure, timeline's marker and bento tiles. Button also sets a 44px minimum width. The header control radius caps at 22px instead of 1.375rem, so a pill theme at a 20px root nests exactly (a 30.5px bar around 22px controls; it was 36px). Article and collection use `<time>` only with an ISO date; article's contents follow `headingLevel` (h3 and h4 when embedded) and keep two leading h3s level; an embedded iframe keeps its height. Visible and announced English became props: `menuLabel`, `navLabel` on every header and footer, and article's `updatedText`. With the gallery's reset, 200 of 216 renders match the release head pixel for pixel; the other 16 are the collection example's corrected weekdays. The release review (#15) then fixed edge cases in the new items: schedule groups equal clock times however they are written, sorts a slot without a readable time after the slot before it, emits no `T24:00`, keeps day ids unique and explicit ids as written, lets a long time label wrap in its gutter, and keeps trackless sessions full-width and breaks quiet; compare ties note links to each row, ignores fractional note numbers and skips empty groups in cards; facts ignores a fractional `summaryCount`; note markers, fact links, crumbs and pager steps are 44px wide as well as tall. The catalog now lists nested types such as `Fact`, `Session` and `Row`.

**v0.1.7 new items, `compare`, `breadcrumbs` and `pager`:** a section for choosing between a few things on the same rows, and two wayfinding primitives that `article` (`trail`, `previous`/`next`) and `collection` (`pages`) now render. Neither block changes when the new props are absent: their unchanged examples render byte-identical to the base in all four themes at 390 and 1440 (16 of 16). Judged with `--interact --stress` in all four themes, 0 problems, plus a scratch page with six options and long names, values and URLs, a 20rem column, pill radii (`999px`), one-page and last-page pagers, a lone next, and a trail with a current page.

**v0.1.6 (2026-11-29):** one control system for the headers, from an independent critique of every block. **button:** fixed text sizes per size (md `--step-0`, lg 1.0625x) and a new `sm` size (`--step--1`, still a 44px target), so a button no longer changes size with its context. Only the headers render differently today: the other Button-using blocks are byte-identical before and after (65 of 98 renders). **Headers:** every header action uses `sm`, and header-minimal's links share its text size. In themes whose `--radius-sm` is below the 7px inset (Product's 4px), header controls take 7px so they nest in the bar, while buttons elsewhere on the page keep the theme's radius. header-floating and header-transparent share one geometry: each control sits the same 7px inset from its surface, its radius is at least that inset and at most half the 44px control height, and the bar and menu panel take control radius + inset + border. That gives Stock 14/7, Product 14/7, Warm 19/12, Editorial 0/0, and pill themes true stadiums with a 29px menu card instead of a 1008px capsule. Gaps are even and both panels align to their gutters. The floating toggle is a quiet tint, and nav links fill their shape on hover. **New:** `collection` (an index of things to open, as cards or a dated list) and `article` (long-form reading with a sticky contents rail), in a new `content` category.

**v0.1.5 (2026-11-29):** design pass on two workhorse blocks, judged against paired before/after renders at 390 and 1440 in Stock and Editorial. **features-bento:** content before the picture, which now runs off the tile's bottom edge, anchored at its top, instead of being letterboxed. Stat tiles hold their label at the top and the figure at the bottom in tabular numerals. A spanning tile of words holds its title at the top and its text at the bottom, the same grammar. A large tile without a picture uses step-4. Surfaces get a hairline edge. **hero-split:** the media gets a hairline and the meta row more room. The gallery example uses the default 4/5 frame. A tried `min-block-size: min(80svh, 50rem)` was dropped because it pushed the media past the fold below a header.

**v0.1.4 (2026-11-28):** large multi-line titles in the three heroes, footer-cta and features-editorial now read `--leading-tight` (default 1, so heroes immersive and typographic loosen from 0.98), so a type pairing can give its display face the leading it needs. Evidence: `qa/iter-pr8` (18 items, 4 themes, 390/1440, interact and stress, 0 problems) and the new heading-collision check. Button: a passed `type` now wins; before, `type="submit"` rendered after a default `type="button"` and never submitted (found by the Lake weekend form). Three type pairings became `foundation` items.

Most fixes come from shared causes, listed under "System findings". Fix those once and most rows clear. No item needs a redesign. The defaults are sound, and the problems are about robustness, accessibility and shape consistency.

## Method

- **Gallery renders:** every canvas at 390px and 1440px, in the Default (rounded), Paper (square, serif) and Ink (dark) themes. Headers render in their stage context, above a real opening.
- **Looked at by eye:** every contact sheet, with the normal render, the open menu and the long-copy render side by side.
- **Interaction checks:**
  - menus open, and close on Escape;
  - focus is visible, by comparing pixels with focus on and off, because a computed outline can be clipped;
  - every control is at least 44px.
- **Stress:** long real-world copy, a pasted URL, and images that fail to load.
- **Contrast:** token pairs in four themes.
- **Installed check:**
  - the real shadcn CLI installed tokens, header-floating, hero-split, steps-numbered and footer-cta into a fresh Astro 7.4.13 project;
  - pages composed from the published usage, with tokens, with `0px` square radii, and with no tokens;
  - the same checks run on that site.

```sh
npm run shots -- --themes default,paper,ink --out qa/audit-before --sheet --interact --stress    # 210 shots, 17 sheets
npm run shots -- --themes default,paper,ink --out qa/audit-interact --interact --viewport         # pixel focus check
npm run shots -- --themes default --out qa/audit-stress2 --viewport --stress                      # pasted URL, broken images
npm run shots -- --themes default,paper,ink,grove --contrast --out qa/audit-contrast button
npm run shots -- --base http://localhost:4400 --paths /,/square,/bare --interact --stress --sheet --out qa/installed-check
```

`qa/` is gitignored, so rerun the commands to reproduce the evidence. The installed check's setup is in the playbook.

## Coverage

Every registry item is accounted for. `tokens` has no canvas, so it is covered by the contrast table. Every token a block reads is defined in `tokens.css`, and `npm run check` enforces exact fallbacks.

| Item | Kind | Depends on | Example | Tokens read |
|---|---|---|---|---|
| tokens | foundation | | | defines 44 |
| button | primitive | | ✓ | 7 |
| breadcrumbs | primitive | | ✓ | 7 |
| pager | primitive | | ✓ | 12 |
| field | primitive | | ✓ | 11 |
| choice-group | primitive | | ✓ | 13 |
| form-status | primitive | button | ✓ | 19 |
| screen-tone | technique | | ✓ | 3 |
| seal | technique | | ✓ | 2 |
| annotated-figure | technique | | ✓ | 14 |
| cut-edges | technique | | ✓ | 4 |
| grain | technique | | ✓ | 3 |
| duotone | technique | | ✓ | 2 |
| type-lockup | technique | | ✓ | 9 |
| image-mount | technique | | ✓ | 2 |
| diptych | technique | | ✓ | 4 |
| marginalia | technique | | ✓ | 7 |
| line-work | technique | | ✓ | 3 |
| color-field | technique | | ✓ | 2 |
| scroll-reveal | technique | | ✓ | 1 |
| header-floating | header | button | ✓ + stage | 16 |
| header-editorial | header | button | ✓ + stage | 12 |
| header-transparent | header | button | ✓ + stage | 14 |
| header-minimal | header | button | ✓ + stage | 10 |
| hero-split | hero | button | ✓ | 9 |
| hero-immersive | hero | button | ✓ | 9 |
| hero-typographic | hero | button | ✓ | 16 |
| hero-front-desk | hero | button | ✓ | 23 |
| hero-editorial | hero | button | ✓ | 13 |
| hero-program | hero | button | ✓ | 24 |
| steps-numbered | walkthrough | | ✓ | 14 |
| timeline | walkthrough | | ✓ | 14 |
| alternating-rows | walkthrough | | ✓ | 18 |
| features-bento | features | | ✓ | 16 |
| features-editorial | features | button | ✓ | 14 |
| collection | content | button, pager | ✓ | 19 |
| article | content | breadcrumbs, pager | ✓ | 25 |
| facts | content | | ✓ | 21 |
| schedule | content | | ✓ | 27 |
| gallery | content | | ✓ | 24 |
| compare | content | | ✓ | 19 |
| menu-list | content | | ✓ | 22 |
| locations-visit | content | button | ✓ | 22 |
| footer-minimal | footer | | ✓ | 7 |
| footer-columns | footer | button | ✓ | 13 |
| footer-wordmark | footer | | ✓ | 9 |
| footer-cta | footer | button | ✓ | 14 |

## System findings

1. **Nested shapes weren't related.** The floating header's bar used `--radius-lg` plus 0.375rem around controls that use `--radius-sm`. In Default that's a 22px bar around 6px controls. That is the "square CTA in a round header" Jake saw.
   - The gallery's Paper theme only looked square by accident. Its tokens are unitless `0`, which makes `calc(0 + 0.375rem)` invalid, and the radius then resets to 0.
   - A theme that writes `0px` got a 6px bar around square controls.
   - Fixed for header-floating in this branch with the concentric rule.
2. **Unbreakable strings overflow 10 of 17 blocks.** A URL pasted into body copy overflows by 17px at 390 in these blocks:
   - header-floating, header-editorial;
   - hero-split, hero-typographic;
   - steps-numbered, timeline, alternating-rows;
   - features-bento, features-editorial;
   - footer-cta.

   Only the two headers set `overflow-wrap`, and only on their brand. The fix is `overflow-wrap: anywhere` on each block's root (`qa/audit-wrapfix2`). It is inherited, so one line per block is enough. `break-word` fixed only 7 of the 10 (`qa/audit-wrapfix`), because only `anywhere` lets a flex or grid item shrink below an unbreakable word.
3. **A clipped focus ring.** features-bento draws a linked tile's ring on `::after` with a positive offset, inside a tile with `overflow: clip`. The ring is clipped away, so keyboard focus is invisible on linked tiles (WCAG 2.4.7). Computed styles say the ring exists, so only the pixel check catches this.
4. **Brand links under 44px.** The header-editorial wordmark is 37px at 390. The footer-columns brand is 27–38px.
5. **The gallery hides portability problems.** The usage examples use gallery images (`/gallery/*.svg`, five references), so an installed copy shows broken images. hero-split's narrow layout is a plain grid without `minmax(0, 1fr)`, so a broken image's alt text pushes it 78px past a 390px screen. A loadable image, or `minmax(0, 1fr)`, brings it to 0. Other blocks tolerate broken images.
6. **Spacing and border tokens are defined but unused.** `--space-1` to `--space-8`, `--color-border`, `--leading-body` and `--width-text` are in the contract, but no block reads them. Blocks hard-code rem insets and use `color-mix` borders, so a site's density and border color don't reach them. The README claimed blocks read `--space-*`; this branch corrects that.
7. **Text over images depends on the image.** hero-immersive's strong scrim falls to 50% at 45% of the height. At 390 the copy sits higher than that, over the example's light sail.
8. **Contrast holds.** Every token pair the blocks use passes WCAG in all four gallery themes. The lowest is Paper's muted text on the surface color, at 5.66.

| Theme | text/bg | muted/bg | text/surface | muted/surface | on-accent/accent | accent/bg |
|---|---|---|---|---|---|---|
| default | 16.59 | 6.79 | 15.03 | 6.15 | 8.97 | 8.97 |
| paper | 15.4 | 6.31 | 13.82 | 5.66 | 7.69 | 6.81 |
| ink | 16.38 | 8.11 | 14.77 | 7.31 | 14.63 | 14.83 |
| grove | 12.15 | 8.3 | 9.93 | 6.78 | 9.25 | 7.33 |

## Items

These passed for every item in all three themes: HTTP 200, menus that open and close on Escape, and no overflow with long copy. Exceptions are in the rows. Evidence is in `qa/audit-before/sheet-<item>.png` unless a row says otherwise.

The shared fix for pasted URLs (finding 2) shipped in v0.1.3 on all 16 block roots. The usage examples now inline their placeholder art (finding 5).

| Item | Verdict | Evidence | Next action |
|---|---|---|---|
| tokens | keep | Contrast table | Decision 4 (unused spacing and border tokens) |
| button | keep | Every variant holds in square, round and dark themes, with long labels | Optional: make `lg` clearly larger than `md`; it's 52px against 44px v0.1.4: a passed `type` wins, so `type="submit"` submits. |
| breadcrumbs | new, 0.1.0 | Ends at the parent (GOV.UK); `current` optional and hidden under 30rem. Each line is a 44px target, given back by the list's negative margin. Under 30rem the middle folds to an ellipsis, keeping the first crumb and the parent | |
| pager | new, 0.1.0 | Numbered: first, last, current and neighbours; a one-page gap shows the page, not an ellipsis; the current page is a 3px mark on the rule; under 32rem it becomes "Page 4 of 12". Sequence: neighbour titles in display type, side by side from 36rem. Renders nothing for one page | |
| field | new, 0.1.0 | Label, control, hint, error, in that order, so a hint or error never moves the control. The field and control never stretch; single-line controls share one height (`max(44px, 1lh + padding + border)`), so date and select match a text input. 16px minimum text, a 3:1+ border from the text color, a CSS chevron on select, `:user-invalid` styled like a server error | Design review of `sheet-field.png` |
| choice-group | new, 0.1.0 | Native inputs clipped, not removed, so arrow keys, Space and required radios work. One indicator: the accent fill, plus a drawn check on checkboxes. Ring on `:has(:focus-visible)`; disabled chips dashed and muted. Radius follows `--radius-sm`, like field and button, so a square theme stays square | Design review of `sheet-choice-group.png` |
| form-status | new, 0.1.0 | `sent`: role status on the surface, an accent check, next steps as a counted list, a quiet action. `invalid`: role alert, tabindex -1, an error border and links to each field's id; `action="…#form-errors"` moves focus to it on return | Design review of `sheet-form-status.png` |
| header-floating | polish, **fixed in v0.1.3** | Before/after table below; `qa/fix-after` passes every check | Ship in v0.1.3 |
| header-editorial | polish, **fixed in v0.1.3** | Wordmark link 37px at 390. The nav wraps to two rows and holds | `.wordmark`: `display: inline-flex; align-items: center; min-block-size: 44px`. v0.1.21 (`0.1.6`): the wordmark reads `--leading-display`; a name that wraps no longer touches in default, paper, ink or grove at 390 or 1440. |
| header-transparent | polish, **fixed in v0.1.3** | Its mobile panel has the same nesting as header-floating's: a `--radius-lg` panel around a `--radius-sm` CTA, with 0.5rem padding. The scrolled state needs `animation-timeline` and stays non-fixed without it, which is correct | Apply the same concentric radius to `.links:popover-open` |
| header-minimal | keep | Clean at both widths. With long copy at 390, the brand is squeezed beside the CTA | Optional: let the CTA wrap below the brand under 22rem. Form kit: a `brand` slot for composed marks, announced by `brand`; default rendering unchanged. `0.1.7`: matches the opening’s tone with palette-specific divider, nav and focus. Base screenshots match before and after, and nav text measures at least 5.76:1 across four themes. |
| hero-split | polish, review | The media-start layout mirrors the original split. Copy still comes first on mobile, with a shorter action-to-meta gap. The frame takes an overlay border and outside shadow. See `qa/sbo18-sbo41-after/sheet-hero-split.png`. | Review both media positions and the custom frames in the composed gallery. |
| hero-immersive | polish, **fixed in v0.1.3** | At 390 the headline sits over the light sail, under about a 50% scrim | Under about 40rem, keep the scrim above 70% across the copy block. Verify with a light image v0.1.4: title reads `--leading-tight`. v0.1.7: narrow containers (under 40rem) turn the picture into a band above the copy, framed by the new optional `narrowPosition`, so the subject clears the headline; lighter overall shade, with the strong scrim still behind the text; the narrow band is in the flow and takes the height the copy leaves, so a short headline in a tall hero shows more picture instead of a dark gap; stacked actions share one width; a fixed dark ground, so a broken image in a dark theme keeps white text legible. v0.1.19: `align="top"` (scrim from above, copy high) and `align="middle"` (a full-width 60% band fading out above and below), `caption` on a 72% dark label in the far corner and after the copy in narrow containers; default `start` unchanged. |
| hero-typographic | keep | Strong in every theme | v0.1.4: title reads `--leading-tight`. v0.1.7: on containers over 60rem the proof row grows to step-1 with wider spacing. v0.1.19: `layout="poster"` (centered lockup, title to 11.5rem, dateline and facts spaced across rules, stacked under 34rem), `meta`, `tone`; checked at 390/1440 on the accent band. v0.1.21 (`0.1.6`): the poster title reads `--leading-tight` like the statement title, instead of `0.92`; a wrapping poster title no longer touches in default, paper, ink or grove at 390 or 1440. |
| hero-front-desk | new, 0.1.0 | Tasks are one row-sized target each (label, effort line, arrow); the facts strip runs under both columns from 52rem and stacks at 390. Checked at 390/1440 in the stock and civic brands | |
| hero-editorial | new, 0.1.0 | The title holds seven of twelve columns and the picture the last five, starting lower so they step past each other without overlapping; colophon rail beside the body, a ruled row at 390 | `0.1.1`: the title reads `--leading-display`; its lines no longer touch at 390, 768, 1024 or 1440 in default, paper, ink or grove. |
| hero-program | new, 0.1.0 | Dated rows with a 4.25rem date gutter; each linked row is one target; checked on the inverse band and the dark modern brand | `0.1.1`: the title reads `--leading-display`; long titles no longer touch. |
| steps-numbered | polish, review | The track runs down narrow columns and spans wide columns. Every layout uses a ruled detail label for timing. See `qa/sbo18-sbo41-after/sheet-steps-numbered.png`. | Review the rail, numbering and detail hierarchy at both widths. |
| timeline | keep | The rail, years and "Now" marker read at both widths | v0.1.7: labels set as display type (step-4 wide, step-2 narrow); text measure 44ch; optional `image` per entry; on containers over 60rem the heading sits sticky in its own column. |
| alternating-rows | keep | Media and text alternate; the stat tile works as media; broken images hold | v0.1.7: 7/5 split with bigger media; copy hangs from a rule level with the media's top; optional `numbered` (01, 02…) inside the row heading; tighter row gap; body text at step-0 in a 42ch measure. |
| features-bento | polish (accessibility), **fixed in v0.1.3** | Focus invisible on linked tiles: `qa/audit-recheck/features-bento-focus-1440.png`, and all 6 theme × width combinations in `qa/audit-interact` | `outline-offset: -4px` on `.tile-title a:focus-visible::after`, or clip the image instead of the tile. v0.1.5: recomposed tiles (bottom-anchored media, label-top stats, title-top spanning text tiles, hairlines). v0.1.7: large tile titles drop to step-2, a step below the section heading, with or without an image. Stat figures stay at step-3 as data. |
| features-editorial | polish, review | Tighter rows and lead spacing in `qa/sbo18-sbo41-after/sheet-features-editorial.png`. Price and category labels use the site label face and tabular figures. Linked rows retain their 44px target and inset focus. | Review the short service list on the paper and accent bands. |
| collection | new, review | `sheet-collection.png`: cards and list in four themes at 390/1440, interact and stress, 0 problems. Also checked: imageless cards, undated rows (meta moves to the rail), no title, unlinked items, keyboard ring around a card | Design review of the contact sheet |
| article | new, review | `sheet-article.png`: same run, 0 problems. Also checked: no headings (no contents), a 120-character title, no image, code blocks scrolling at 390, `headingLevel={2}`, the narrow disclosure open | Design review; Safari and Firefox for the sticky rail |
| facts | polish, review | Ledger columns grow from 18rem. Labels stack over values until a group has room for both. The full workshop email fits a desktop contact column. See `qa/sbo18-sbo41-after/sheet-facts.png`. | Review the visit, hours and contact band. |
| schedule | new, 0.1.0 | Agenda: one time gutter per day, shared by every slot through subgrid. Tracks: columns from 52rem, cards placed by an inline `--track`, rows per start time; narrow falls back to the agenda grouped by time with the track as a label. Day links stay sticky; no JavaScript | Review fixes: one time gutter for the whole programme (every day subgrids `.days`); day bar at `--sticky-top`, track names sticky below it from 52rem; day ids slug any script and append the position only when repeated or empty, with an `id` prop for the prefix; track names trimmed; the dash is hidden and a visually hidden `toLabel` is read; `timezoneLabel`, `untilLabel`, `daysLabel` replace fixed English. v0.1.2: `tone` repaints the band and hands its children the band's roles (`--color-bg`, surface, text, muted, accent), so the sticky day bar and track tints follow; checked on the civic inverse band in `/compositions`. `0.1.3`: every link stays visible, including Low Tide’s clipped Sunday at 390px. At 64rem and up a wrapping grid sticks via CSS. The day headings and track names clear the same height limit that caps the sticky bar. Below 64rem the bar stays in flow. |
| compare | new, 0.1.0 | Table: a real `<table>`, a `tbody` per group under a spanning `rowgroup` header, fixed layout so options share the width equally, scrolling sideways below label + 8.5rem per option. Labels, caption and group titles stay in view while it scrolls; the label column's edge shadow is scroll-driven where supported; the right-edge shadow is the `local`/`scroll` background. The keyboard ring is drawn by a frame above the sticky cells. Recommended: a 3px accent rule over the name, a 7% accent tint down the column and the word. Cards: rows on shared subgrid tracks, so a row lines up across every card. No sticky header: the region is the sticky scrollport, so it couldn't stick to the page | Design review of `sheet-compare.png`. Safari and Firefox: the label edge shadow (scroll-driven) |
| gallery | new, 0.1.1 | v0.1.1: `layout="mosaic"`: six columns from 56rem with the first and eighth of every nine figures at 4×2 cells, closing a set that stops mid-rhythm; two columns from 34rem; one below. `tone` added. Checked with five figures on an inverse band at 390/1440 | |
| menu-list | new, 0.1.0 | Name, leader and price share the last baseline, so a wrapped name's leader meets its price; two groups in columns from 46rem, three from 72rem; no `<details>`. Checked at 390/1440 in stock and warm brands | |
| locations-visit | new, 0.1.0 | Ruled cards, hours as a ruled list, Directions (solid) and Call (outline) at each card's foot so side-by-side cards align; one location becomes a wide two-column card | |
| footer-minimal | keep | One line at 1440, stacked at 390 | |
| footer-columns | polish, **fixed in v0.1.3** | Brand link 27–38px | Brand link: `min-block-size: 44px`, centered |
| footer-wordmark | keep | The fitted wordmark holds in sans and serif, and inverts in Ink | v0.1.6: the name is measured in the site's own face with pure CSS (a hidden copy plus container units) and fills the content width exactly; the shell aligns to `--width-content`, the 144px edge at 1440; `fit` now defaults to 1. In dark themes the inverse tone lifts to the surface; v0.1.7 reads it from `--color-inverse-bg`/`--color-inverse-text` instead of `light-dark()`. An optical-size face (Bricolage) lands about 3% short at 390. |
| footer-cta | keep | Inverted primary plus outline secondary is the right hierarchy | v0.1.4: title reads `--leading-tight`. v0.1.6: in a `color-scheme: dark` theme the inverse band lifted to the surface. v0.1.7: that keyed off the visitor's OS scheme (a light site declaring `light dark` got a pale band in dark mode) and missed dark themes without `color-scheme`, so the band now reads `--color-inverse-bg`/`--color-inverse-text`, which a dark theme sets. No `light-dark()`, no hairline. |

## Reference fix: header-floating shape

- **The rule:** the bar's radius is its controls' radius (`--radius-sm`) plus the bar's inset (0.375rem, which is also its padding) and its 1px border. The mobile menu panel is the same, with its 0.5rem inset.
- **Square stays square:** the inset is added only when `--radius-sm` is above 0, written as `min(inset, radius × 100)`. So `0` and `0px` both give square corners, and a pill theme gives concentric pills.
- **Scope:** buttons keep `--radius-sm` everywhere. There is no global pill rule, and the item's `meta.version` goes from 0.1.0 to 0.1.1.

Measured by computed style at 1440 (bar, CTA) and 390 (open panel, panel link):

| Theme | Bar before → after | CTA | Panel before → after | Panel link |
|---|---|---|---|---|
| Default | 22px → **13px** | 6px | 16px → **15px** | 6px |
| Ink | 16px → **11px** | 4px | 10px → **13px** | 4px |
| Grove | 30px → **19px** | 12px | 24px → **21px** | 12px |
| Paper (`0`) | 0px → 0px | 0px | 0px → 0px | 0px |
| Square as `0px` | 6px → **0px** | 0px | 0px → 0px | 0px |
| Pill (`999px`) | → 1006px (pill) | 999px | | |

In the installed check, the fixed header keeps these values: 13px and 6px with tokens, 0 and 0 with `0px` radii, and 13px and 6px with no tokens, through the fallbacks.

![Floating header before and after, in four themes and a 0px square theme, on desktop and mobile](audit/header-floating-shape.png)

## References

These are for judgment, not for copying. No third-party code is in the registry.

- **[Tailwind Plus marketing blocks](https://tailwindcss.com/plus/ui-blocks/marketing):** header, hero, feature and footer sections built by designers. Reference only: the [license](https://tailwindcss.com/plus/license) forbids building a UI library from its components, for sale or for free.
- **[Cloud Four on nested rounded corners](https://cloudfour.com/thinks/the-math-behind-nesting-rounded-corners/):** the concentric rule. A native keyword is proposed in [CSSWG #7707](https://github.com/w3c/csswg-drafts/issues/7707).
- **[Radix Themes radius](https://radix-ui.com/themes/docs/theme/radius), MIT:** one setting, from `none` to `full`, scales every component's corners. This is the model for "square stays square, pill stays pill".

## Gaps

- **Browsers:** Chrome only. Popover, `@starting-style` and the scroll-driven header weren't checked in Safari or Firefox.
- **Stress copy:** injected into rendered text. That approximates long props but doesn't replace a real site.
- **Hosted preview:** its capture runs with JavaScript off. The local `--interact` pass is the interaction evidence.

## Decisions

1. **Taken: v0.1.3 shipped as one batch.** It carries:
   - the header-floating shape fix;
   - `overflow-wrap: anywhere` on every block root;
   - the bento ring, inset inside its tile;
   - 44px brand links in header-editorial and footer-columns;
   - hero-split's `minmax(0, 1fr)`;
   - header-transparent's concentric panel.
2. **Taken: usage examples inline their placeholder art.** Pasted or installed copies never show a broken image. Stage files keep the gallery's own images, because they only render in the gallery.
3. **Taken: hero-immersive's strong scrim darkens at least 60% behind the copy itself.** That holds white text at 4.5:1 over any image. `scrim="soft"` keeps the lighter look.
4. **Deferred: spacing and border tokens.** Blocks don't read `--space-1…8` or `--color-border` yet, and the README says so. Adopt them later, one category at a time.
5. **Kept: the button's `lg` size stays as it is.**
6. **Taken: composability without new API (v0.1.9).**
   - Every section, header and footer `extends HTMLAttributes<tag>` and spreads the rest onto its root, before its own attributes. Classes merge through `class:list`. Seven roots that set their own style (alternating-rows, collection, compare, footer-wordmark, hero-immersive, hero-split, schedule) merge the caller's style first, so their own custom properties win. Schedule's and compare's `id` props still set the root id and prefix their inner ids. The catalog records `passthrough` from the `extends` clause; no HTML attribute joins a props table.
   - An optional `--color-rule` recolors 27 structural hairlines across 20 blocks (hero-immersive has none). It is not declared in `tokens.css`, and each fallback keeps its exact old mix. Left alone on purpose: focus rings, the Button, outlines over media, control borders (header-transparent's menu toggle, facts' more control), 2px+ heading rules, and the deliberately strong 45–55% rules (compare `--_strong`, article table heads, header-editorial's double rule).
   - features-editorial takes an optional default slot after the list for a short practical note. Without it, the markup is unchanged.
   - Parity: 416 renders (4 themes × 390/1440, interact and stress) against v0.1.8, compared at `-fuzz 2%`: 411 identical. The other five differ by 1–213 pixels, all inside placeholder SVG art. origin/main re-rendered differs from its own baseline the same way, and every element's box and computed border, shadow, background and outline colors match on all 96 canvas × theme pages at both widths. All 24 canvas bodies are byte-identical HTML.
