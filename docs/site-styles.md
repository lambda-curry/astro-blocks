# Site styles

A style is one opt-in stylesheet that gives a whole site a direction: color, type, labels, space, shape, rules, action edges and motion. It sets only the token names in [`tokens.css`](../src/styles/tokens.css), so every block follows and none is edited. Each is a registry item, `style-<slug>`, that installs `src/styles/site-styles/<slug>.css` and the `font-*` items it names. Blocks install on the stock tokens, and nothing here changes that. Every block can be previewed under every style from the theme picker on its gallery page.

| Item | Direction | Fonts | Use for |
| --- | --- | --- | --- |
| `style-drafting-table` | Measured plans: ice-blue ground, ink-blue rules, square edges, mono labels | Archivo, IBM Plex Mono | Technical studios, workshops, repair, architecture with real specs |
| `style-exhibition-white` | Gallery wall: near-white ground, plum ink, light geometric display, small object labels | Outfit, Source Sans 3, IBM Plex Mono | Galleries, makers and collections whose photographs carry the page |
| `style-night-score` | Listening room: aubergine dark, warm text, peach accent, serif display, mono timings | EB Garamond, Source Sans 3, IBM Plex Mono | Archives, music, radio, theatre and program-led culture |
| `style-poster-ink` | Notice board: pale lilac, deep violet, condensed capitals, hard offset shadows | Koulen (Barlow Condensed figures), Public Sans | Events, venues and hospitality with short real titles and dates |
| `style-public-counter` | Service desk: pale mint, dark green ink, one legible face, amber edge under actions | Atkinson Hyperlegible Next | Clinics, councils, repair counters and other one-task services |
| `style-harbour-signal` | Quayside notice at dusk: deep slate-teal, chalk text, one signal-yellow accent, slab display, mono times | Zilla Slab, Public Sans, JetBrains Mono | Ferries, boatyards, marine services, sailing and swim clubs, night markets |

Each style also states its character in `meta.character` (mood words, temperature, scheme, measured contrast, best visitor jobs), copied into the catalog so an agent can shortlist by mood without rendering. Pick by the visitor's job and the brand's temperature, not by colour alone: four of the six are cool, two are dark. All six render on one identical page at `/actions/styles/<slug>` (`stock` for none).

**Use one.** Install it through the registry:

```sh
npx shadcn@latest add lambda-curry/astro-blocks/style-night-score#v0.1.23
```

That copies the style file and each of its `font-*` items' small font stylesheets into the site (`public/fonts/<family>.css`). Those stylesheets point at pinned WOFF2 files under `/_astro/sbo-fonts/`, which the registry does not copy: Site Boulder serves them, and a standalone Astro site hydrates them from the pack like any font item (see [type-pairings.md](type-pairings.md)). Then link the font stylesheets in `<head>`, import the style after your tokens, and name it on `<html>`:

```astro
<html lang="en" data-style="night-score">
  <head>
    <link rel="stylesheet" href="/fonts/eb-garamond.css" />
    <link rel="stylesheet" href="/fonts/source-sans-3.css" />
    <link rel="stylesheet" href="/fonts/ibm-plex-mono.css" />
  </head>
```

```css
/* src/styles/theme.css */
@import "./tokens.css";
@import "./site-styles/night-score.css";
```

`data-style` can also go on one wrapper element, so a single page or band takes the style while the rest of the site keeps its theme. The wrapper gets the style's background, text color and body face.

**Cascade.** The selector is `:root[data-style="<slug>"], [data-style="<slug>"]`. On `<html>` it outranks a plain `:root`, so `tokens.css`, a pairing or a `theme.css` `:root` block wins nothing by loading later. Import the style after them anyway, so the file reads in the order it applies. To change a value, edit the copied file: it belongs to the site. Install one style, and no pairing beside it; a style already sets the type roles.

**Nesting.** Each style file sets every property any style changes: its own value, or the `tokens.css` value where it has no opinion (`initial` for the optional label and rule roles), plus `color-scheme` and `font-synthesis-style`. So a style on a wrapper inside another style, or inside a site theme, starts from its own values and inherits nothing from the outer one. `npm run check` fails if one style file sets a property another doesn't. A site that keeps one style can add or drop settings freely; the check applies to this registry.

**What a style leaves alone.** Block structure, slots, props, content and any art direction. A style cannot add a graph, a mount or a diagonal print field; those come from a [technique](../src/pages/techniques.astro) placed on the surface whose content calls for it (for example `line-work` on one Drafting Table surface). Motion follows `--duration`, and every style keeps `prefers-reduced-motion` at zero.

**Checked.** Each style was rendered across the gallery at 390, 768, 1024 and 1440 pixels with long copy, open menus, keyboard focus and 44px targets, and its token pairs meet WCAG AA: `npm run shots -- --themes <slug> --widths 390,768,1024,1440 --interact --stress --contrast`. Re-run it after editing a style's colors.

**Poster Ink's figures.** Koulen draws the figure 1 as a bare stroke, so a date like "11 June" reads as "II June". The style declares a digits-only face from the pinned Barlow Condensed 600 file and puts it first in `--font-display`; letters stay Koulen. The style depends on `font-barlow-condensed` and uses that item's exact URL, so the file is always installed. Site Boulder serves `/_astro/sbo-fonts/`; a standalone Astro site hydrates the pack like any `font-*` item (see [type-pairings.md](type-pairings.md)).

## Audit, R14 (2026-12-05)

All five styles and the stock tokens were rendered on one identical page, a community hall with a header, an opening, a programme, a hire form and a footer (`/actions/styles/<slug>`), at 1440 and 390 with 200% text: no overflow, small targets or console errors in any of them. What the renders showed:

- **Three of the five are pale light grounds** (Drafting Table's ice blue, Exhibition White, Public Counter's mint) that read alike at a glance; they are told apart by type and accent, not by colour. That needs wording, not another style, so each style now carries `meta.character` and temperature and scheme words in its tags. Before, Site Boulder's registry search returned nothing for "cool palette" and Night Score, a warm style, for "cool dark"; now both reach the right styles.
- **There was no cool dark direction.** Night Score is the only dark style and it is warm. `style-harbour-signal` fills that gap with an accent nothing else uses: deep slate-teal, chalk text and one signal yellow, for marine, timetable and outdoor jobs. It passes the same checks as the others (`npm run shots` at four widths with long copy, menus, focus and contrast: text 14.09:1, muted 9.51:1).
- **Not added:** a second cool light style (Drafting Table, Poster Ink and Public Counter already cover it) and any palette system. A brand with its own colours keeps them: a style applies only where `data-style` names it.

## Deferred directions

Studied in R13 with the shipped ones and kept out of the registry until they clear the same bar:

- **Garden Book** (sage paper, Fraunces over Source Serif 4, soft corner mounts, stitched rules). Its strongest moves are image mounts and stitched rules that a token-only sheet cannot place, and on real blocks it lands close to Editorial while transferring the most font bytes of any candidate (about 270 KB cold). Revisit with a technique-based mount and a reading-heavy brand that Editorial does not serve.
