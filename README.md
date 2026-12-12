# Astro Blocks

Polished website sections for Astro, distributed as source you own. Every block is a native `.astro` component with scoped CSS, typed props, and semantic design tokens. Editorial’s edition layout, Studio Side Index and Photo Rail enhance native menus so a link dismisses the menu when activated. Three optional interactive content blocks (`detail-dialog`, `filter-collection`, `compare-tray`) load exact-pinned `@ui-sdk/web` scripts.

Astro Blocks is a [shadcn](https://ui.shadcn.com/docs/registry)-compatible registry. Installing a block copies ordinary, editable files into your project. Nothing stays linked: no runtime package, no hidden updates. Change anything.

```sh
npx shadcn@latest add lambda-curry/astro-blocks/hero-split#v0.1.43
```

That writes `src/components/blocks/HeroSplit.astro` and its one dependency, `src/components/ui/Button.astro`. It works in any Astro project, without Tailwind, React or a `components.json`. Then:

```astro
---
import HeroSplit from "../components/blocks/HeroSplit.astro";
---

<HeroSplit
  title="Recover from injury with a plan you can follow"
  lede="One clinician for the whole course of care."
  actions={[{ label: "Book an assessment", href: "/book" }]}
  image={{ src: "/clinic.jpg", alt: "The treatment room" }}
/>
```

## The blocks

| Category | Items |
| --- | --- |
| Headers | `header-floating`, `header-editorial`, `header-studio`, `header-photo-rail`, `header-counter`, `header-catalog`, `header-week`, `header-transparent`, `header-minimal`, `header-dock` |
| Heroes | `hero-split`, `hero-immersive`, `hero-typographic`, `hero-editorial`, `hero-front-desk`, `hero-program`, `hero-letterboard`, `hero-menu-sheet`, `hero-register`, `hero-contents`, `hero-fitted-name`, `hero-quote`, `hero-inline-media`, `hero-lanes`, `hero-overlap`, `hero-landscape-plate`, `hero-poster-bill`, `hero-playbill`, `hero-drawing-sheet` |
| Walkthroughs | `steps-numbered`, `timeline`, `alternating-rows`, `offer-path` |
| Features | `features-bento`, `features-editorial` |
| Content | `collection`, `gallery`, `article`, `facts`, `schedule`, `compare`, `menu-list`, `price-board`, `index-register`, `contents-list`, `locations-visit`, `detail-dialog`, `filter-collection`, `compare-tray` |
| Footers | `footer-minimal`, `footer-columns`, `footer-wordmark`, `footer-cta`, `footer-colophon` |
| Forms | `field`, `choice-group`, `input-group`, `form-status` |
| Foundation | `button`, `breadcrumbs`, `pager`, `tokens` |

List, search or inspect them from the CLI:

```sh
npx shadcn@latest list lambda-curry/astro-blocks#v0.1.43
npx shadcn@latest view lambda-curry/astro-blocks/timeline#v0.1.43
```

See [header compositions](docs/header-compositions.md) for three full-page before/after comparisons and how the headers meet their openings.

Each item in [`registry.json`](registry.json) says when to use it and, as importantly, when not to. A numbered list is for a real sequence, a bento grid is for related items of different weight, and a giant footer wordmark is for a short name on an otherwise quiet site.

## Design

- **Tokens, not themes.** Blocks read semantic custom properties: `--color-bg`, `--color-surface`, `--color-text`, `--color-muted`, `--color-accent`, `--color-on-accent`, `--font-display`, `--font-body`, the `--step-*` type scale, `--leading-display` and `--leading-tight`, `--space-gutter`, `--section-gap`, `--radius-sm` and `--radius-lg`. Set them once, in your own theme, and every block follows. Each block also falls back to the neutral defaults in [`tokens.css`](src/styles/tokens.css) (`npx shadcn@latest add lambda-curry/astro-blocks/tokens#v0.1.43`), so nothing breaks without them. One more is optional and absent from `tokens.css`: `--color-rule` recolors every structural hairline (row and table rules, dividers, header and footer rules, and the outlines of bars, panels and tiles). Unset, each keeps its own translucent mix of the text color. Write it with `currentColor`, such as `--color-rule: color-mix(in oklab, currentColor 20%, transparent)`, so rules stay right on inverse footers. Forms read one more optional token, `--color-error`, for error text, borders and the error summary. Unset, it is a red mixed with the text color, which measured at least 4.7:1 on the background and surface of the four gallery themes (default, paper, ink and grove). Check it against a theme with a strongly colored surface, and set the token there if needed.
- **Optional type.** Each `font-*` item installs one small stylesheet that loads pinned WOFF2 by sha256. A `pairing-*` item installs its fonts and sets type tokens for specific roles. Start with the [whole-page comparisons and font specimens](src/pages/typography.astro) or the [type guide](docs/type-pairings.md).
- **Optional styles.** Six whole-site styles (`style-drafting-table`, `style-exhibition-white`, `style-night-score`, `style-poster-ink`, `style-public-counter`, `style-harbour-signal`) set color, type, space, shape and motion at once from one `[data-style]` stylesheet built on the same tokens, with their fonts as `font-*` dependencies. See [`docs/site-styles.md`](docs/site-styles.md).
- **Optional techniques.** Sixteen visual devices in the `technique` category, each with one job. Ten are one small CSS file each: install it, `@import "./techniques/<name>.css";` in your theme, and tune it with custom properties: surfaces (`grain`, `color-field`, `line-work`), photo treatments (`duotone`, `image-mount`, `diptych`), type (`type-lockup`, `marginalia`), an object (`cut-edges`) and one scroll accent (`scroll-reveal`). `screen-tone`, `seal`, `annotated-figure` and the three owner-fact diagrams (`hours-scale`, `capacity-dots`, `access-route`, drawn only from facts you supply) are components. All use no JavaScript, keep text full-contrast, and drop their decoration under forced colors (and, where it touches text, more contrast). `/techniques` renders each in contrasting brands, plus compositions from none to three techniques; `/compositions` opens one site's content five ways with the hero blocks.
- **Container queries.** Blocks lay out from the width they are given, so they work full-width or inside a narrow column.
- **Native layouts and controls.** Header menus open in one shared `nav-drawer` side sheet on `@ui-sdk/web`'s drawer, the transparent header uses CSS scroll-driven animation, and the wordmark footer sizes with container units. Schedule’s day links wrap and stick in wide containers using CSS. Only `nav-drawer` (and the eight headers that compose it), `detail-dialog`, `filter-collection`, and `compare-tray` import exact-pinned `@ui-sdk/core@0.1.0-beta.23` and `@ui-sdk/web@0.1.0-beta.23` in `<script>` tags.
- **Accessible by default.** One `h1` per page (heroes take `headingLevel`), visible focus, 44px targets, landmarks, alt text through props, and motion that respects `prefers-reduced-motion`.
- **Props for content, slots for media.** Props are typed and documented, so people and AI agents fill them reliably. Slots accept a `<picture>`, video or SVG where a plain image isn't enough. Every section, header and footer passes other attributes, such as `id`, `class`, `style`, `data-*` and `aria-*`, to its root element, so `<FeaturesEditorial id="services" style="--color-bg: #f6efe4">` needs no wrapper.

## Using blocks with AI agents

The registry is optional material, not a design system to comply with. Design for the site first, add a block only when it is the fastest route to the structure you already want, then restyle, cut, combine or replace it. [`AGENTS.md`](AGENTS.md) says the same for coding agents. [Site Boulder](https://siteboulder.com/) bundles a reviewed, pinned release of this registry for the AI that builds its customers' sites.

## Develop

```sh
npm ci
npm run dev        # the gallery and workbench at http://localhost:4321
npm run registry   # validate, build public/r with shadcn, and derive src/data/catalog.json
npm run check      # generated files current, plus astro check
npm run shots -- --themes default,paper,ink --sheet --interact --stress   # contact sheets and QA checks into qa/
```

[`AGENTS.md`](AGENTS.md) lists the conventions the build enforces and the release steps. Quality is judged with [`docs/quality-playbook.md`](docs/quality-playbook.md), and the latest per-block verdicts are in [`docs/blocks-audit.md`](docs/blocks-audit.md).

## License

[MIT](LICENSE) © Lambda Curry. Each installed file starts with a one-line attribution that points back to this license.
