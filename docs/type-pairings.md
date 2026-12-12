# Type: font catalog and pairings

The catalog offers 26 self-hosted families and seven optional token pairings. Blocks start on `system-ui`. [Typography](../src/pages/typography.astro) shows individual faces and seven full-page comparisons. The [typography audit](typography-audit.md) records the baseline and the cuts considered for this set.

## Font catalog

Each family is its own registry item, `font-<slug>`, that installs one small stylesheet, `public/fonts/<slug>.css` (1.2–4.9 KB). Its `@font-face` rules point at pinned WOFF2 files by content address, `../_astro/sbo-fonts/<sha256>.woff2`. Fontsource families carry Fontsource's own `unicode-range` per subset, so a page downloads only the faces its text uses; Source Serif 4 and Source Sans 3 ship Adobe's whole variable fonts, one file per style. No font bytes are in the registry or a draft.

| Item | Roles | Cut (axes read from the binary) | Latin faces |
| --- | --- | --- | ---: |
| `font-barlow-condensed` | display, label | static 600, 700 | 44 KB |
| `font-archivo` | display, ui | `wght` 100–900, `wdth` 62–125, + italic | 187 KB |
| `font-fraunces` | display | `opsz` 9–144, `wght` 100–900, `SOFT` 0–100, `WONK` 0–1, + italic | 264 KB |
| `font-instrument-serif` | display | static 400, + italic | 42 KB |
| `font-source-serif-4` | reading, display | `wght` 200–900, `opsz` 8–60, + italic | 247 KB |
| `font-eb-garamond` | reading, display | `wght` 400–800, + italic | 90 KB |
| `font-ibm-plex-mono` | data, label | static 400, 500, 600 | 44 KB |
| `font-jetbrains-mono` | code, data | `wght` 100–800, + italic | 81 KB |
| `font-public-sans` | ui, body | `wght` 100–900, + italic | 54 KB |
| `font-source-sans-3` | body, ui | `wght` 200–900, + italic | 56 KB |
| `font-outfit` | display, ui | `wght` 100–900 | 32 KB |
| `font-atkinson-hyperlegible-next` | body, ui, data | `wght` 200–800, + italic | 70 KB |
| `font-bricolage-grotesque` | display, body | `wght` 200–800, `opsz` 12–96 | 75 KB |
| `font-zilla-slab` | display, reading | static 400, 700, 400 italic | 78 KB |
| `font-climate-crisis` | display | `YEAR` 1979–2050 | 49 KB |
| `font-koulen` | display | static 400; Latin + Khmer | 8 KB |
| `font-instrument-sans` | body, ui (Editorial) | `wght` 400–700 | 29 KB |
| `font-funnel-display` | display (Product) | `wght` 300–800 | 17 KB |
| `font-funnel-sans` | body, ui (Product) | `wght` 300–800 | 17 KB |
| `font-fredoka` | display | `wght` 300–700, upright | 29 KB |
| `font-alegreya` | reading, display | `wght` 400–900, plus italic | 86 KB |
| `font-unbounded` | display | static 700, upright | 21 KB |
| `font-gloock` | display | static 400, upright | 26 KB |
| `font-big-shoulders` | display, label | `wght` 100–900, `opsz` 10–72, upright | 57 KB |
| `font-azeret-mono` | data, label | `wght` 100–900, upright | 26 KB |
| `font-biorhyme` | display | `wght` 200–800, upright | 30 KB |

Every family has Latin. Nearly all have a Latin Extended subset. Koulen adds Khmer, Fredoka adds Hebrew, Alegreya adds Vietnamese, Cyrillic and Greek, and Unbounded adds Vietnamese and Cyrillic, and Big Shoulders adds Vietnamese. Subset names describe coverage areas. Check the glyphs in your copy. Fredoka’s `avoidWhen` lists the 94 CLDR 49 locale IDs with a primary-alphabet gap, including Czech, Polish, Romanian, Turkish, Vietnamese and Yoruba. Dutch acute IJ also falls back. The table totals the Latin cuts for each family, including italic when shipped. The catalog carries role, character, companion families, axes, styles, subsets and bytes, plus `useWhen` and `avoidWhen`.

**Give each family a role.** Link the stylesheet in `<head>`, then give the family a job in `theme.css`:

```astro
<link rel="stylesheet" href="/fonts/source-serif-4.css" />
```

```css
:root {
  --font-body: "Source Serif 4", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
}
```

Assign each family one role (`--font-display`, `--font-body`, or `--font-label` for labels and aligned values). A third family needs a distinct job, such as mono for prices and specs.

## Catalog fields for type selection

| Path on a catalog item | Meaning |
| --- | --- |
| `name` | Install the exact `font-*` item ID. |
| `font.roles` | Ordered roles from `display`, `body`, `reading`, `ui`, `label`, `data` and `code`. Prefer the first role when one cue is needed. Use `font.tokens` for the corresponding CSS token names. |
| `font.character` | Human-facing description of the face's shape and voice. |
| `font.characterWords` | Short, lower-case character terms for matching a brief. Entries can be a phrase such as `high contrast`. Filter by role before ranking these. |
| `font.pairsWith` | Optional array of exact companion font item IDs. Look up each companion's roles and keep it only when it serves a distinct job. These are recommendations with independent installs. |
| `useWhen` and `avoidWhen` | Fit guidance and exclusions. Read both before recommending a face, including locale and style limits. |
| `font.subsets`, `font.styles` and `font.latinBytes` | Available subsets, upright and italic cuts, and the combined WOFF2 bytes for all Latin cuts. Actual requests depend on the page's copy. |
| `font.stylesheet` | The local path to link in the page head after installation. |

A `pairing-*` item carries `summary`, `useWhen`, `avoidWhen`, and exact family IDs in `dependencies`. The pairing stylesheet sets the role tokens. Type discovery can offer a brief's exact font and companion IDs after design is saved. A first-view list needs only short role groups and a few character cues.

## Recipes

Optional starting points, each shown on the specimen page:

| Brief | Display | Body / data | Why |
| --- | --- | --- | --- |
| Repair shop with prices and hours | Barlow Condensed 700 | Source Sans 3 | Workshop-sign headings over a comfortable humanist text face. |
| Bakery with a dense menu | Fraunces | Public Sans | Soft, expressive headings; the menu and prices stay plain and easy to scan. |
| Archive with a task-based index | EB Garamond | Public Sans | Historical reading voice; civic sans for search, booking and forms. |
| Instrument catalog with real specs | Outfit | IBM Plex Mono (`--font-label`) | Clean geometric voice; specs and prices align in mono. |
| Workshop journal | Zilla Slab | Zilla Slab | One sturdy slab for headings and reading, with a true italic. |
| Public service | Atkinson Hyperlegible Next | Atkinson Hyperlegible Next | Unambiguous letterforms for times, codes and error messages. |

## Pairings

Install a pairing when the site needs a type direction across multiple roles. The palette and layout still belong to the site.

| Pairing | Display | Body | Installs | Gallery preview |
| --- | --- | --- | --- | --- |
| **Editorial** | Instrument Serif 400, plus italic | Instrument Sans, 400–700 | `font-instrument-serif`, `font-instrument-sans`, [`editorial.css`](../src/styles/pairings/editorial.css) | Editorial (`?theme=paper`) |
| **Product** | Funnel Display, 300–800 | Funnel Sans, 300–800 | `font-funnel-display`, `font-funnel-sans`, [`product.css`](../src/styles/pairings/product.css) | Product (`?theme=ink`) |
| **Warm** | Bricolage Grotesque, 96pt optical cut, 200–800 | Bricolage Grotesque, text optical cut | `font-bricolage-grotesque`, [`warm.css`](../src/styles/pairings/warm.css) | Warm (`?theme=grove`) |
| **Lunch Counter** | Fredoka 620 | Source Sans 3 | `font-fredoka`, `font-source-sans-3`, [`lunch-counter.css`](../src/styles/pairings/lunch-counter.css) | Little Ladle full page |
| **Field Journal** | Alegreya 500 | Alegreya for prose, Source Sans 3 for labels and controls | `font-alegreya`, `font-source-sans-3`, [`field-journal.css`](../src/styles/pairings/field-journal.css) | Common Current full page |
| **Tasting Room** | Gloock 400 | Instrument Sans | `font-gloock`, `font-instrument-sans`, [`tasting-room.css`](../src/styles/pairings/tasting-room.css) | Vesper full page |
| **Marquee** | Big Shoulders 760 | System text with Azeret Mono for labels | `font-big-shoulders`, `font-azeret-mono`, [`marquee.css`](../src/styles/pairings/marquee.css) | Splice Cinema full page |

### Choosing one

Editorial, Product, Warm and Tasting Room have no body italic, so `<em>` in their body text is a synthesized oblique; emphasise with weight, or set `font-synthesis-style: none`.

- **Editorial** suits publications, studios, practices, hospitality, and any brand whose authority comes from writing. Instrument Serif is a narrow, high-contrast display face with one weight. It works when the page leans on scale contrast: a very large headline over quiet, small text. Avoid it for dense dashboards, long button labels, and UI-heavy pages. It is a display face, so never set body copy in it.
- **Product** suits software, tools, services and fintech. The two Funnel faces share a skeleton, so headings and body feel like one voice at two volumes. Display uses tight tracking (-0.035em) at 600. Avoid it where warmth matters more than precision, for example food, kids or craft.
- **Warm** suits community, food, wellness, education and local businesses. One family with two voices: Bricolage Grotesque's optical-size axis gives headings its tight, inky 96pt cut and body text its open text cut. The browser picks the cut from the font size, and measured widths confirm it does. Avoid it for luxury, legal and finance.

  Fontsource's static and `wght` Bricolage files are the 14pt text cut; only the optical-size file has the display cut, so the pairing uses that one file for both roles.

- **Lunch Counter** fits playful food shops, markets and kids' programmes with a few short headings and structured details. Rounded Fredoka carries the opening and section names. Source Sans 3 carries prices, labels, body and forms. At a small size or in an unfamiliar script, check the actual headings and use the body face where it fits better.
- **Field Journal** fits essays, field notes and small publications. Alegreya connects the headline to the article and brings a true italic to the prose. Set small navigation and form controls in `var(--font-label, system-ui, sans-serif)` for a clear second voice. Check each role in the site's language.

- **Tasting Room** gives dinner menus, fashion pages and small cultural programmes a few high-contrast titles. Gloock's upright cut needs ample type size. Keep dense details in Instrument Sans.
- **Marquee** fits short film, gig and exhibition titles when the poster needs a narrow column. Use `--font-label` for aligned times and asset IDs, and body type for synopses and actions.

Use the brand's own fonts when they are established. For another direction, assign catalog families separately. Low Gear uses Unbounded 700 for the short wordmark and Source Sans 3 for the bench prices and request form.

### What each pairing sets

Each pairing's token file (about 1 KB) sets type tokens only: `--font-display`, `--font-body`, `--weight-display`, `--weight-action`, `--tracking-display`, `--leading-display`, `--leading-tight` and the two largest steps. Field Journal sets `--font-label` for navigation and form controls. Marquee uses it for schedules, ticket data and room IDs. Colors, space and shape stay the site's own.

**Leading follows the font.** Blocks set section headings at `--leading-display` and large multi-line titles (the three heroes, footer-cta, features-editorial) at `--leading-tight`, so a pairing can give its face the line spacing it needs. The rule a pairing must keep: its display face's descender-to-ascender span, times its `size-adjust` (set on the face in its `font-*` stylesheet), stays under both leadings, or a descender on one line can touch an ascender on the next. `qa/` checks for this with each glyph's bounds and on-screen position.

- **Editorial:** display weight 400 (Instrument Serif has only one weight; a higher value makes the browser fake a bold), tracking -0.012em, `--leading-display` 1.06, `--leading-tight` 1.04, and larger `--step-4`/`--step-5`. The display face has `size-adjust: 106%`, because its small x-height reads smaller than a grotesk. Its span is 0.963 em, so 106% gives 1.02, under both leadings. (112% gave 1.08 and overlapped lines in hero titles set at 0.98–1.)
- **Product:** display 600, tracking -0.035em, `--leading-display` 1.02, `--leading-tight` 0.98, and larger `--step-4`/`--step-5`. Funnel Display has `size-adjust: 95%`: it runs wide at display weights, and at full size two-word card headings broke at a hyphen. Its span is 0.91 em, 0.87 after the adjust.
- **Warm:** one family for `--font-display` and `--font-body`, display 700, tracking -0.03em, `--leading-display` 1.02, `--leading-tight` 0.98, and larger `--step-4`/`--step-5`. Its span is 0.88 em.

When a shipped face has no glyph for the character, the stack falls through to a system face.

- Editorial display and Alegreya: `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`.
- Sans roles: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.

### Apply a pairing

**Any Astro project.**

```sh
npx shadcn@latest add lambda-curry/astro-blocks/pairing-editorial
```

That installs the pairing's token file and its `font-*` stylesheets. Link the font stylesheets in `<head>` and import the tokens once, after your own, so they win:

```astro
---
import "../styles/tokens.css";
import "../styles/pairings/editorial.css";
---
<link rel="stylesheet" href="/fonts/instrument-serif.css" />
<link rel="stylesheet" href="/fonts/instrument-sans.css" />
```

**A Site Boulder site.** The AI building the site calls `registry_add` with `pairing-editorial`; the platform installs the token file and both font stylesheets, about 5 KB in all. It links the stylesheets in the layout's `<head>` and adds `@import "./pairings/editorial.css";` at the top of `src/styles/theme.css`, so the theme's own rules keep the last word.

**Override.** Set any token after the import. For example, to keep a pairing's headings with your brand's body font, set `--font-body` in your theme.

## Binaries

The WOFF2 files live outside the registry, in a pack described by [`src/data/font-pack.json`](../src/data/font-pack.json): for each face its sha256, its URL `/_astro/sbo-fonts/<sha256>.woff2`, its package (Fontsource, or Adobe's own for the two Source families), version, file, subset, weight, style, `fvar` axes, size and license file, plus the verbatim upstream license for each family under `licenses`.

- **Site Boulder** serves the pack's bytes in preview and copies the faces a site's stylesheets reference, with their licenses at `/_astro/sbo-fonts/licenses/<family>-LICENSE.txt`, into each release and export. The relative URL keeps a release's fonts inside that release.
- **This repository** runs `node scripts/build-fonts.mjs --hydrate` before `npm run dev` and `npm run build`. It fills the gitignored `public/_astro/sbo-fonts/` from jsDelivr, verifying every sha256, and works offline once filled.
- **Another Astro project** hydrates the selected faces locally before building:
  1. For each `@font-face` in the installed `public/fonts/<slug>.css`, download the jsDelivr path named in the comment above the rule (`https://cdn.jsdelivr.net/npm/<path>`: `<pkg>@<version>/files/<file>` for Fontsource, `<pkg>@<version>/<file>` for Adobe's `source-serif` and `source-sans`), verify its SHA-256 matches `<sha256>`, and save it at `public/_astro/sbo-fonts/<sha256>.woff2`.
  2. Save the matching verbatim upstream license text from `src/data/font-pack.json`'s `licenses["<slug>-LICENSE.txt"]` at `public/_astro/sbo-fonts/licenses/<slug>-LICENSE.txt`.
  3. Wrap your token overrides in `:root { ... }` inside `src/styles/theme.css`.

## Licenses

Every family in the catalog uses the SIL Open Font License 1.1, which allows commercial use, embedding and redistribution, and forbids selling the fonts on their own. `build-fonts.mjs` refuses any Fontsource package whose metadata says otherwise, and any upstream LICENSE that isn't OFL 1.1. Source Serif 4 and Source Sans 3 declare the Reserved Font Name ‘Source’ (Adobe), which a subset may not keep (OFL FAQ 2.6–2.8), so both ship Adobe's own unmodified variable fonts from its npm packages `source-serif` and `source-sans`: one file per style carrying every script (Serif 429 and 347 KB, Sans 170 and 138 KB). The other families declare no Reserved Font Name, and their Fontsource subsets keep their upstream names. The pairing faces:

| Font | Copyright | Upstream |
| --- | --- | --- |
| Instrument Serif | 2022 The Instrument Serif Project Authors | https://github.com/Instrument/instrument-serif |
| Instrument Sans | 2022 The Instrument Sans Project Authors | https://github.com/Instrument/instrument-sans |
| Funnel Display, Funnel Sans | 2023 The Funnel Project Authors | https://github.com/Dicotype/Funnel |
| Bricolage Grotesque | 2022 The Bricolage Grotesque Project Authors | https://github.com/ateliertriay/bricolage |

- Each `public/fonts/*.css` starts with the registry's attribution line for its CSS (MIT), then a `/*!` comment with the family's copyright line, `SPDX-License-Identifier: OFL-1.1` and the path of its full license text. Keep that header.
- Each WOFF2 carries its own copyright (name ID 0) and a link to the OFL (name ID 14), which [OFL FAQ 1.10](https://openfontlicense.org/ofl-faq/) calls legally sufficient. The verbatim upstream `LICENSE` of every family is in `font-pack.json` and is served beside the binaries.
- Except Source Serif 4 and Source Sans 3, which are Adobe's unmodified release files, the faces are byte-for-byte Fontsource WOFF2 subsets. The six faces the pairings shipped before (base64 in their CSS) have the same sha256 now.

## Maintain

```sh
node scripts/build-fonts.mjs            # fetch the pinned packages; write public/fonts/*.css, font-pack.json and the font-* items
node scripts/build-fonts.mjs --check    # fail if any of those differs from the spec, or upstream bytes differ from the pack
node scripts/build-fonts.mjs --hydrate  # fill public/_astro/sbo-fonts/ for local dev and build
```

- The spec at the top of [`scripts/build-fonts.mjs`](../scripts/build-fonts.mjs) sets the package, version, cuts, subsets, roles, character, character words, companions, `useWhen` and `avoidWhen`. Edit there, never in the generated CSS or the `font-*` entries in `registry.json`. Axes, weight ranges and widths come from each file's `fvar` table.
- `font-pack.json` is the lock. Bytes that differ from a recorded sha256 fail the build; to change a face, delete its entry.
- `npm run registry` checks that every stylesheet URL names a face of the same family in the pack, that every pack face is used, and that no registry file embeds base64.
- To add a family, add its spec, run the script and `npm run registry`, and give it a specimen in [`typography.astro`](../src/pages/typography.astro). For a pairing, declare the `font-*` dependencies and keep the installed file to type tokens. Preview it in a whole-page study or as a gallery theme with a matching `?url` import in [`Canvas.astro`](../src/layouts/Canvas.astro).
- Keep the catalog small. A new family needs a role and a brief the others don't serve.

## How the gallery uses them

- **Stock** is the install itself: the token defaults and the system font. A block whose stage styles under `:root:not([data-theme]):not([data-style])` has no stock view in the gallery: its no-theme view is that stage's own design, so its chip reads **Authored** and the block opens there (`authored` in `gallery-catalog.json`). The homepage, where cards are either, calls the same view **Own design**.
- **Editorial**, **Product** and **Warm** each combine a pairing with a demo palette. The label names the pairing, so a styled preview never passes for stock.
- A canvas links only its theme's pairing: its font stylesheets, then its token file, as the first elements of `<body>`. That puts it after the bundled `tokens.css` in the cascade, and it still blocks rendering of what follows, so there is no flash of system font.

## What makes a gallery look designed

We looked at these on 2026-11-28 to learn the principles, not to copy any look:

- Framer's template marketplace (Aldena Studio, Asher Vale, Monodrift, Velia)
- Untitled UI
- shadcnblocks
- Relume
- Godly

What separated the ones that look designed:

1. **Scale contrast.** One very large display line and small, quiet metadata, with little in between. The kits that look merely competent (Untitled UI and shadcnblocks, both Inter at 600 and about -0.025em) are well made but keep every size in a narrow band.
2. **A display face with a point of view, over a neutral body.** Relume sets Geist at 400 at 56px; Framer templates use high-contrast serifs and condensed grotesks. Personality goes in the headings, never in the paragraphs.
3. **One committed palette that the image shares.** A red-on-black template has red in the photograph. Our examples mixed a teal brand with a desert sunset.
4. **Image and copy about the same thing.** A physio hero showed dunes and an analytics product showed a farm. That mismatch read as placeholder more than anything else did. They now show a tide line for *Tidewater* Physio and a one-page report for a weekly-report product.
5. **Real copy with specifics:** names, numbers and places, not lorem.

When you add or revise an example, check points 3–5 first. A pairing can't rescue art that is about something else.
