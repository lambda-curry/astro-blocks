# Type pairings

Three heading and body pairings we like, each built only from free fonts and packed into one CSS file. They are optional. Blocks install on the stock tokens (`system-ui`), and nothing here changes that. A pairing is a starting voice for a site that has no type direction yet, and the gallery uses one per demo theme so the examples look designed.

| Pairing | Display | Body | File | Gallery theme |
| --- | --- | --- | --- | --- |
| **Editorial** | Instrument Serif 400, plus italic | Instrument Sans, 400–700 | [`editorial.css`](../src/styles/pairings/editorial.css), 102 KB | Editorial (`?theme=paper`) |
| **Product** | Funnel Display, 300–800 | Funnel Sans, 300–800 | [`product.css`](../src/styles/pairings/product.css), 52 KB | Product (`?theme=ink`) |
| **Warm** | Bricolage Grotesque, 96pt optical cut, 200–800 | Bricolage Grotesque, text optical cut | [`warm.css`](../src/styles/pairings/warm.css), 106 KB | Warm (`?theme=grove`) |

## Choosing one

- **Editorial** suits publications, studios, practices, hospitality, and any brand whose authority comes from writing. Instrument Serif is a narrow, high-contrast display face with one weight. It works when the page leans on scale contrast: a very large headline over quiet, small text. Avoid it for dense dashboards, long button labels, and UI-heavy pages. It is a display face, so never set body copy in it.
- **Product** suits software, tools, services and fintech. The two Funnel faces share a skeleton, so headings and body feel like one voice at two volumes. Display uses tight tracking (-0.035em) at 600. Avoid it where warmth matters more than precision, for example food, kids or craft.
- **Warm** suits community, food, wellness, education and local businesses. One family with two voices: Bricolage Grotesque's optical-size axis gives headings its tight, inky 96pt cut and body text its open text cut. The browser picks the cut from the font size, and measured widths confirm it does. Avoid it for luxury, legal and finance.

  It started with Figtree for body, but Fontsource's static and `wght` Bricolage files are the 14pt text cut; only the optical-size file has the display cut. With a second family, that file would pass Site Boulder's 128 KiB limit per file. The generator now fails any pairing over that limit.

Pick by the site's material, not by preference. If the brand already has fonts, use them; a pairing is for sites that don't.

## What each file sets

Type tokens only: `--font-display`, `--font-body`, `--weight-display`, `--weight-action`, `--tracking-display`, `--leading-display`, `--leading-tight` and the two largest steps. Colors, space and shape stay the site's own.

**Leading follows the font.** Blocks set section headings at `--leading-display` and large multi-line titles (the three heroes, footer-cta, features-editorial) at `--leading-tight`, so a pairing can give its face the line spacing it needs. The rule a pairing must keep: its display face's descender-to-ascender span, times its `size-adjust`, stays under both leadings, or a descender on one line can touch an ascender on the next. `qa/` checks for this with each glyph's bounds and on-screen position.

- **Editorial:** display weight 400 (Instrument Serif has only one weight; a higher value makes the browser fake a bold), tracking -0.012em, `--leading-display` 1.06, `--leading-tight` 1.04, and larger `--step-4`/`--step-5`. The display face has `size-adjust: 106%`, because its small x-height reads smaller than a grotesk. Its span is 0.963 em, so 106% gives 1.02, under both leadings. (112% gave 1.08 and overlapped lines in hero titles set at 0.98–1.)
- **Product:** display 600, tracking -0.035em, `--leading-display` 1.02, `--leading-tight` 0.98, and larger `--step-4`/`--step-5`. Funnel Display has `size-adjust: 95%`: it runs wide at display weights, and at full size two-word card headings broke at a hyphen. Its span is 0.91 em, 0.87 after the adjust.
- **Warm:** one family for `--font-display` and `--font-body`, display 700, tracking -0.03em, `--leading-display` 1.02, `--leading-tight` 0.98, and larger `--step-4`/`--step-5`. Its span is 0.88 em.

Fallbacks, used only for characters outside the embedded Latin subset:

- Editorial display: `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`.
- Every other role: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.

## Apply one

Each pairing is a registry item: `pairing-editorial`, `pairing-product` and `pairing-warm`. Installing copies the file byte for byte, so nobody, person or AI, ever retypes the embedded fonts.

**Any Astro project.**

```sh
npx shadcn@latest add lambda-curry/astro-blocks/pairing-editorial#v0.1.4
```

Then import it once, after your tokens, so its type tokens win:

```astro
---
import "../styles/tokens.css";
import "../styles/pairings/editorial.css";
---
```

**A Site Boulder site.** The AI building the site calls `registry_add` with `pairing-editorial`. The platform copies the pinned file into the draft server-side, then the AI adds one line at the top of `src/styles/theme.css`: `@import "./pairings/editorial.css";`. The theme's own rules come after the import, so the site keeps the last word. Add a pairing in its own `registry_add` call: the largest file is 106 KB, and a call writes at most 128 KiB.

**Budget.** Install one pairing per site, the one you use. A Site Boulder draft can hold 768 KiB of source in total, so a pairing takes 7–14% of it. The fonts are Latin only; text in other scripts falls back to the listed system fonts.

**Override.** Set any token after the import. For example, to keep a pairing's headings with your brand's body font, set `--font-body` in your theme. To use only the fonts, keep the `@font-face` blocks and drop the `:root` block.

**Verified install (v0.1.3 blocks, before pairings were registry items).** A fresh `npm create astro` minimal project got `tokens`, `hero-split` and `features-bento` from `#v0.1.3`, and each pairing file copied from the repository at `040fe0b`. In `astro build` + `astro preview` at 390px and 1440px:

- `h1`, `h2` and `p` rendered in the pairing's own faces (checked through the browser's platform-font report, not only `font-family`).
- No horizontal overflow and no external font requests.
- The page without a pairing stayed on `system-ui`.

## Licenses

All five fonts use the SIL Open Font License 1.1, which allows free commercial use, embedding and redistribution. None of them declares a Reserved Font Name, so the Latin subsets keep their names.

| Font | Copyright | Upstream |
| --- | --- | --- |
| Instrument Serif | 2022 The Instrument Serif Project Authors | https://github.com/Instrument/instrument-serif |
| Instrument Sans | 2022 The Instrument Sans Project Authors | https://github.com/Instrument/instrument-sans |
| Funnel Display, Funnel Sans | 2023 The Funnel Project Authors | https://github.com/Dicotype/Funnel |
| Bricolage Grotesque | 2022 The Bricolage Grotesque Project Authors | https://github.com/ateliertriay/bricolage |

- Each CSS file starts with the registry's attribution line for its CSS (MIT), then a `/*!` legal comment with the font copyright lines and the full OFL text. Keep that header.
- Production builds strip that comment. Vite 8's CSS minifier, which Astro 7 and Site Boulder's customer build use, keeps a `/*!` comment only at the very start of its output, and a pairing's license comment never sits there: each file opens with its MIT line, and bundling puts other CSS first. Checked on 2026-11-29: Astro 7.3.2 (the customer toolchain) and Astro 7.4.13, both on Vite 8.4.0, served each pairing with no notice text, whether imported with `@import`, a frontmatter import or `?url`.
- The served fonts comply anyway, with no step from you. Minifiers don't touch font data, and each WOFF2 carries its copyright (name ID 0) and a link to the OFL (name ID 14). Funnel links openfontlicense.org. Instrument and Bricolage link SIL's older `scripts.sil.org/OFL`, which redirects there. [OFL FAQ 1.10](https://openfontlicense.org/ofl-faq/) calls a link in font metadata legally sufficient. The full text it recommends ships in the source file in your repository.
- So add no `OFL.txt`, license page or visible credit for these fonts, and don't edit the fonts or the build to keep the comment.
- The files are byte-for-byte Fontsource 5.3.0 WOFF2 subsets, pinned by sha256 in [`fonts.lock.json`](../src/styles/pairings/fonts.lock.json).

## Maintain

```sh
node scripts/build-pairings.mjs          # regenerate all pairings from the pinned packages
node scripts/build-pairings.mjs --check  # fail if a committed file is stale
```

- The spec is at the top of [`scripts/build-pairings.mjs`](../scripts/build-pairings.mjs). Edit tokens and fonts there, never in the generated CSS.
- The script refuses fonts that aren't OFL-1.1 and refuses bytes that don't match the lock. To change a font file, delete its lock entry.
- To add a pairing:
  1. Add its spec, run the script and check its span against both leadings.
  2. Add a `pairing-<id>` item to `registry.json` (category `foundation`) and run `npm run registry`.
  3. Import its `?url` in [`Canvas.astro`](../src/layouts/Canvas.astro).
  4. Give a theme `"pairing": "<id>"` in [`gallery-themes.json`](../src/data/gallery-themes.json).

  `scripts/gallery-sync.mjs` installs every `pairing-*` registry item on the draft through `registry_add`, so a pairing without an item never reaches it.
- Keep the library small. A fourth pairing must be a genuinely different direction, not a variation on one of these.

## How the gallery uses them

- **Stock** is the install itself: the token defaults and the system font.
- **Editorial**, **Product** and **Warm** each combine a pairing with a demo palette. The label names the pairing, so a styled preview never passes for stock.
- A canvas links only its theme's pairing file, as the first element of `<body>`. That puts it after the bundled `tokens.css` in the cascade, and it still blocks rendering of what follows, so there is no flash of system font.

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
