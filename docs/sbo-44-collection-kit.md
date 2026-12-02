# SBO-44 · Claude Opus exploration: a collection kit, not more sections

Research branch, not a release. Base: `lambda-curry/astro-blocks@56b49c33207730ebb3072c9396d1e03e8fdfdd72` (v0.1.15) and
`lambda-curry/siteboulder-platform@2205bb825ddf10e988306aaa0ab94b451c0f80a9` (Starter v11, #213). Both pin
`@ui-sdk/core` and `@ui-sdk/web` at `0.1.0-beta.23` (checked in the starter manifest and in this repo's `package.json`/lockfile).

## Run it

```sh
git checkout research/sbo-44-opus-collection-kit
npm ci
npx astro dev --port 4400          # http://localhost:4400/workbench/
# evidence, with the dev server running:
node scripts/workbench-qa.mjs switchyard ../qa/switchyard      # also margin, common-hours
node scripts/workbench-contrast.mjs /workbench/switchyard/ /workbench/margin/ /workbench/common-hours/
npx astro build && PORT=4401 node dist/server/entry.mjs &      # then:
node scripts/workbench-payload.mjs /workbench/switchyard/ /workbench/baseline/
node scripts/workbench-fonts.mjs                               # regenerates the embedded brand fonts
npm run check && npm run validate                              # registry rules + astro check, unchanged
```

Pages: `/workbench/` (index), `/workbench/switchyard/`, `/workbench/margin/`, `/workbench/common-hours/`, and
`/workbench/baseline/`, which runs the shipped v0.1.15 filter-collection + compare-tray pairing with the same
Switchyard data and theme.

## The finding

The ceiling today is the **reuse boundary**, not the SDK. `FilterCollection` (724 lines) owns the data shape, the
card markup, its own button styles, one dialog per card and the filter behaviour. Tokens are the only lever left, and
tokens can only recolour a card grid: the baseline page puts Switchyard's fonts, colours and square corners on it,
and it is still the same four-up card with pill tags and two outline buttons that any brand would get.

The kit moves reuse down one level. **The kit owns behaviour, accessibility, progressive enhancement and the
plumbing between parts; the site owns its record markup, theme and words.** Three brands with the same six records,
the same functions and the same seven parts came out structurally different: a ruled parts ledger, a serif index with
its controls in the margin, a board of flyers that lead with the day.

## What was built

| Part | Owns | Built on | Source |
| --- | --- | --- | --- |
| `Catalog` | search, facets (combobox or native radio segments), live count, empty state, clear, URL sync; server filters `?q=&facet=` so a GET form works without JS; list semantics. **Record markup is a function child the site writes.** `layout="aside"` + `rail` slot | `@ui-sdk/web/combobox`, a native `<select>` until the combobox upgrades | 19.5 KB |
| `RecordSheet` + `SheetTrigger` | one drawer for every record (right edge on wide screens, bottom sheet on phones), opened by triggers anywhere with a payload; focus returns to the trigger. Each detail renders once: without JS it is the visible detail list the triggers link to; with JS the sheet shows a copy | `@ui-sdk/web/drawer` “Opening from Anywhere” | 6.4 KB + 2.1 KB |
| `Shortlist` + `SaveToggle` + `ShortlistTray` | capped selection as a real primitive; toggles anywhere inside; tray with count/cap, remove (focus kept), clear, side-by-side review dialog and “ask about these” hand-off to the form; a form `ChoiceGroup` with `data-shortlist-field` mirrors the list both ways; announcements; per-tab persistence | `@ui-sdk/core` `definePrimitive` + `createSelection`, `@ui-sdk/web` `createParts`, `@ui-sdk/web/dialog` | 8.7 + 3.7 + 12.2 KB |
| `DemoForm` | client validation over `Field`/`ChoiceGroup`, an error summary that links to each problem, per-field messages wired into `aria-describedby`, a receipt that says nothing was sent; posts back to the page with JS off | native constraint validation, existing `FormStatus` | 9.9 KB |

Changed existing items: `Field` and `ChoiceGroup` always render an empty, hidden error element (joined to
`aria-describedby` only while it has text), so client validation fills the same styled element the server uses; their
labels read the new label tokens. `tokens.css` gains twelve roles (below). All four kit parts are registered items with
examples; `npm run check` (registry rules + `astro check`, 0 errors) and `npm run validate` pass.

### API, as an agent writes it

```astro
---
import Catalog from "../components/kit/Catalog.astro";
import Shortlist from "../components/kit/Shortlist.astro";
import SaveToggle from "../components/kit/SaveToggle.astro";
import ShortlistTray from "../components/kit/ShortlistTray.astro";
import RecordSheet from "../components/kit/RecordSheet.astro";
import SheetTrigger from "../components/kit/SheetTrigger.astro";
---
<Shortlist id="quote" max={3}>
  <Catalog id="parts" label="Parts" records={parts}
    facets={[{ name: "category", label: "Category", options: categories, control: "combobox" },
             { name: "state", label: "Availability", options: states, control: "segments" }]}>
    {(p) => (
      <article class="row">                       <!-- the site's own markup -->
        <p class="code">{p.code}</p><h3>{p.title}</h3> …
        <SheetTrigger sheet="part" record={p.id} title={p.title}>Specs</SheetTrigger>
        <SaveToggle value={p.id} title={p.title} label="Add to quote" savedLabel="On quote" />
      </article>
    )}
  </Catalog>
  <ShortlistTray dock records={parts} title="Quote" requestFor="q-name" />
  <RecordSheet id="part" records={parts}>{(p) => <div>…detail…</div>}</RecordSheet>
  <DemoForm id="quote-form">… <ChoiceGroup type="checkbox" name="items" data-shortlist-field … /> …</DemoForm>
</Shortlist>
```

Records need only `{id, title, facets}`; everything else in the record is the site's and reaches the function child.

## Customisation, in three layers (cheapest first)

1. **Tokens** (the existing contract plus twelve roles). The new ones encode brand *voice*, which the old contract
   could not express: `--font-data` and `--numeric` (codes, sizes, times: Switchyard sets IBM Plex Mono, Margin a
   tabular sans, Common Hours stays in Atkinson); the label voice `--font-label`, `--label-case`, `--label-style`,
   `--label-tracking`, `--label-weight`, `--label-size` (Switchyard shouts uppercase mono, Margin whispers italic serif,
   Common Hours speaks bold sentence case); `--color-selected`/`--color-on-selected` so “saved” never borrows the action
   colour (safety yellow, ink, sunflower); `--control-radius` separate from container radius; `--rule-width`.
2. **Part hooks.** Every kit element a brand might restyle carries `data-part` (`controls`, `segments`, `records`,
   `record`, `save`, `sheet-trigger`, `tray`, `tray-count`, `sheet`, `sheet-head`, `review`…) and exposes state as ARIA
   or data attributes (`aria-pressed`, `data-full`, `data-count`, the SDK's `data-highlighted`, `data-side`). A theme
   restyles with ordinary CSS, e.g. Switchyard's saved-row marker strip is one rule:
   `[data-part="record"]:has([aria-pressed="true"]) { box-shadow: inset 6px 0 0 var(--color-selected) }`.
   This mirrors the SDK's own `data-slot` contract instead of inventing variants.
3. **Markup.** The record, the detail body, the header and every signature move are site source. Nothing in the kit
   decides that a record is a card.

No variant props, presets or per-industry themes: each brand file is 131–149 lines of CSS
(`src/styles/workbench/<brand>.css`), which is exactly the site's `theme.css` in the starter.

## Three brands, from purpose and material

- **Switchyard Equipment** (maintenance buyers matching a part to a machine under time pressure; material: parts
  catalogues, stock tags, requisition slips). A ledger of ruled lines, not cards; condensed IBM Plex Sans so long names
  fit narrow columns; Plex Mono for every number a buyer copies; part drawings as original single-view line art with
  centrelines; availability as a punched stock tag (solid edge = ready, dashed = on request: shape, not colour, carries
  it); safety yellow reserved for one meaning, “on my quote”, as a marker strip on the row and the slip pinned to the
  bottom edge. Square everything (`--radius-*: 0px`).
- **Margin Archive** (readers deciding what deserves an afternoon; material: catalogue indexes, call numbers,
  marginalia). One serif family with optical sizes (Newsreader, `opsz` from 6.4rem headline to margin note), catalogue
  numbers in oldstyle italics in the gutter, a huge pale specimen letter per entry (Letterforms is an essay about the
  lowercase g, so its glyph is g), filters and the reading list literally in the margin (`layout="aside"` + `rail`),
  underlined index-card fields, text-link actions (“Read the note →”), a wide reading pane with a drop cap.
- **Common Hours** (anyone in the neighbourhood, any age, reading level or eyesight; material: library flyers, a
  corkboard, sign-up sheets). Flyers that lead with *when*, the first question anyone asks; Atkinson Hyperlegible Next
  for every word that must be read (drawn by the Braille Institute for low-vision readers) and Bricolage Grotesque for
  warmth; a colour per kind of thing, always paired with the word; status pills with a mark and a word; 48–52px targets;
  a thumb-reachable bottom sheet on phones; plain, kind copy (“We couldn't find that one”).

Red Tails was read as the founder-endorsed bar, not a template: its strength is that the signature (title block,
credential table) comes from the trade's own documents. The same rule produced the stock tag, the catalogue number and
the when-band here; none of its visual moves were reused.

## Evidence (screenshots and QA reports in `docs/sbo-44/qa/`)

- **Behaviour, real Chrome, 27 checks × 3 brands, 27/27 each, 0 console errors** (`workbench-qa.mjs`): empty state and
  clear (focus returns to search); combobox opened by keyboard (`aria-expanded`), filtering and combining with segments;
  URL sync; cap at 3 with the 4th toggle disabled; live announcement; form checkboxes mirroring the list; saved items
  staying in the tray while filtered out; review dialog with 3 columns and Escape returning focus to its trigger; remove
  keeping focus in the list; sheet opened by keyboard with focus inside and Escape returning focus to the exact trigger;
  bottom sheet at 390; empty submit → summary focused, `aria-invalid` set; valid submit → receipt echoing the saved
  items; no horizontal overflow at 1440 and 390; 390 targets ≥ 44px. **JavaScript off:** URL filter renders 3 records on
  the server, a native select replaces the combobox, Apply submits the category by GET, detail links reach server-rendered
  articles, save toggles hide while the form's checkboxes remain, and the form posts back to a server-rendered receipt.
- **Contrast** (`workbench-contrast.mjs`, every visible text element vs its effective background, canvas-resolved
  colours): Switchyard 137 elements, min 6.28:1; Margin 121, min 6.69:1; Common Hours 125, min 6.25:1; control edges min
  3.59 / 6.99 / 3.49 :1. Disabled controls and aria-hidden decoration excluded, as WCAG allows.
- **Payload** (production build, every file Chrome requested): kit pages load 13 JS files, **91.0 KB gzip**; the
  baseline loads 10, 74.0 KB. Kit-authored scripts are ~7 KB of that (Catalog 0.9, Shortlist 1.6, Tray 0.35,
  RecordSheet 4.2, DemoForm inlined); the rest is the shared SDK runtime (combobox 23.5, popup 21.3, element definition
  20.9, sheet 13.1). Static pages pay nothing. CSS including embedded fonts: Switchyard 95 KB gz, Common Hours 154 KB,
  Margin 231 KB (Newsreader with the optical-size axis is the cost of that brand's signature; the `wght`-only file would
  save ~75 KB).
- **Source-native install**: `shadcn@4.23.1 add public/r/{catalog,record-sheet,shortlist}.json` into a fresh plain
  Astro project wrote six ordinary `.astro` files under `src/components/kit/` plus `Button` from the pinned v0.1.15
  GitHub registry, and a page using them built with no `tokens.css` (fallbacks) — about 56 KB of source at install time.
- Screenshots: `docs/sbo-44/qa/<brand>/<brand>-{1440,390}-{fold,full}.png` and the states `1440-empty`, `1440-combobox-open`,
  `1440-filtered-tray-full`, `1440-review`, `1440-sheet`, `1440-form-errors`, `1440-form-sent`, `390-sheet`,
  `1440-nojs-filtered`, plus `<brand>-qa.json` with every check's detail; `docs/sbo-44/qa/baseline/` for the v0.1.15 comparison.

## Critique of the current codebase and guidance

1. **Blocks are monoliths, so brands converge.** `FilterCollection` hard-codes card markup, pill tags, a private
   `.fc-btn` that duplicates `Button`, and `ui-dialog` per card (six dialogs for six records). `CompareTray` has two
   toggle mechanisms: its own cards use the primitive's slot (`ab-compare-toggle`), while `for=`-paired toggles are
   `data-ct-toggle` buttons it wires and disables by hand, so the pairing the docs recommend bypasses the primitive.
2. **No-JS gaps in the shipped pairing** (verified on `/workbench/baseline/` with JS off): the category combobox has no
   form name until upgrade, so typing “Service” and Apply submits only `?q=` and still shows 6 of 6; record details are
   unreachable (0 visible detail buttons, no rendered fallback). The kit fixes both: a native select until upgrade, and a
   server-rendered detail list the triggers link to.
3. **A latent SDK-contract bug**: `FilterCollection` styles `ui-combobox-empty { display: block; padding … }` and relies on
   `[hidden]`, but the SDK toggles `data-empty` and never sets `hidden`; every open listbox has a 21px blank band. The kit
   keys on `:not([data-empty])`. The platform skill's “put `hidden` on closed overlays” rule is right for overlays but
   says nothing about parts the SDK shows by attribute.
4. **The token contract has no voice for data, labels or selection**, so a technical brand and an editorial brand set the
   same tokens and differ only in colour. Twelve roles fixed that here without per-component tokens.
5. **`Field`/`ChoiceGroup` render errors only from the server**; client validation had to fake scoped elements. Now one
   always-present error element serves both.
6. **The catalog generator cannot see function children** (`describeComponent` looks for `<slot />`), so `summary` cannot
   advertise “a function child renders each record”, the most important fact about `Catalog`. Worth teaching the
   generator `Astro.slots.render("default", [...])`.
7. **The `ui-sdk-web` skill's ladder starts with “Block first”**, which steers agents to the monoliths, and it does not
   name the two SDK patterns that matter most for collections: **Opening from Anywhere** (`for` + `payload`, one dialog
   or drawer for every row, focus returned per trigger) and `drawer`'s responsive `side`. Its prebuilt-entry list also
   omits entries the installed package ships, such as `segmented-control`, `token-input`, `textarea` and `command`; for two-to-four facet values the kit uses
   native radios, which need no JS at all.

## Keep / change, by layer

| Layer | Keep | Change |
| --- | --- | --- |
| SDK behaviour | Everything; no fork. `definePrimitive` for capped selection; drawer/dialog/combobox as shipped | Teach agents Opening-from-Anywhere and `data-empty`/`data-*` visibility contracts |
| Styled primitives | `Button`, `Field`, `ChoiceGroup`, `FormStatus` APIs | Always-present error element; labels read label tokens; `SaveToggle`/`SheetTrigger` join the primitive tier |
| Composition parts | — (new) | `Catalog`, `RecordSheet`, `Shortlist`(+tray), `DemoForm`: behaviour + plumbing, function-child markup |
| Sections | Static sections (heroes, headers, footers, timelines…) where markup *is* the value | Retire `FilterCollection`/`CompareTray` as the recommended path for interactive collections; keep them for a fast generic directory |
| Tokens | The semantic contract and fallbacks rule | +12 voice/selection/shape roles |
| Guidance | `useWhen`/`avoidWhen`, “registry optional” | Ladder: native HTML → kit part with your own markup → SDK entry → custom primitive; record function children in the catalog |

## Fit with the registry and starter

The four parts are ordinary registry items (`catalog`, `record-sheet`, `shortlist`, `demo-form`) with pinned deps and
examples, so `registry_add` installs them unchanged. The starter already ships `tokens.css`, `Field`, `ChoiceGroup`,
`FormStatus` and `Button`; a release would bump those (done here as `tokens 0.1.4`, `field 0.1.1`,
`choice-group 0.1.2`) and the platform would sync the pinned snapshot as usual. Brand files are `theme.css`. No new
runtime dependency, no `.ts` files, no build step beyond Astro.

**A fresh MCP agent, in about six calls:** `registry_search("filter records and shortlist")` →
`registry_view(["catalog","shortlist","record-sheet"])` (docs show the function child and hooks) →
`registry_add({ items: ["catalog","record-sheet","shortlist","demo-form"] })` (one call, dependencies included) →
one `edit_site` batch writing the page (records + function children) and `theme.css` (tokens + a few `data-part` rules)
→ preview → one corrective `edit_site`. The kit removes the steps prior trials spent forking blocks to change markup.

## Alternatives weighed

- **Variant props on the existing blocks** (`cardStyle`, `density`, `layout`): rejected. Combinatorial, still one
  skeleton, and agents pick presets instead of designing.
- **Data-attribute contract only** (site writes the whole list, kit scripts find `[data-record]`): lighter, but loses
  server-side filtering, count and empty state, and every site re-derives list semantics. The function child keeps
  those in the kit for one extra concept. Tradeoff: function children are unfamiliar to some agents and invisible to
  the catalog generator today.
- **One dialog per record vs one drawer with payload**: per-record dialogs duplicate DOM and detail markup; the payload
  drawer needs a JS-off fallback, which the server-rendered detail list provides for free.
- **The SDK's responsive recipe (swap dialog↔drawer markup at a breakpoint)** resets state; switching the drawer's `side`
  before opening keeps one element.
- **Embedded base64 fonts vs binary font assets**: embedding matches the registry's pairings and text-only drafts, at
  ~33% transfer overhead before gzip. Worth revisiting if drafts accept font files.

## What should stay original site work

Record markup and its signature moves (stock tag, specimen glyph, when-band), headers and intros, drawings and imagery,
copy, the choice of facets and of what “saved” means, the theme file. The kit should never ship a card.

## What not to build

Section variants or industry presets; a client state framework or store beyond the one primitive; a generic data table;
WebMCP/agent tooling for visitors now; per-component token sets; a separate parallel component library. Not tested
here: Site Boulder's hosted preview and `check_site` (out of bounds for this brief), real screen readers (ARIA verified
in the DOM only), right-to-left, and a drawer resized across the breakpoint while open.
