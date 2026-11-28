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

  It started with Figtree for body, but Fontsource's static and `wght` Bricolage files are the 14pt text cut; only the optical-size file has the display cut. With a second family, that file would pass Site Boulder's 131,072-character limit per file. The generator now fails any pairing over that limit.

Pick by the site's material, not by preference. If the brand already has fonts, use them; a pairing is for sites that don't.

## What each file sets

Type tokens only: `--font-display`, `--font-body`, `--weight-display`, `--weight-action`, `--tracking-display`, `--leading-display` and some `--step-*`. Colors, space and shape stay the site's own.

- **Editorial:** display weight 400 (Instrument Serif has only one weight; a higher value makes the browser fake a bold), tracking -0.012em, leading 1, and larger `--step-4`/`--step-5`. The display face has `size-adjust: 112%`, because its small x-height reads a size smaller than a grotesk. This also reaches heading sizes that a block fixes instead of taking from a step, such as the HeroSplit title.
- **Product:** display 600, tracking -0.035em, leading 1.02, and larger `--step-4`/`--step-5`. Funnel Display has `size-adjust: 95%`: it runs wide at display weights, and at full size two-word card headings broke at a hyphen.
- **Warm:** one family for `--font-display` and `--font-body`, display 700, tracking -0.03em, leading 1.02, and larger `--step-4`/`--step-5`.

Fallbacks, used only for characters outside the embedded Latin subset:

- Editorial display: `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`.
- Every other role: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.

## Apply one

**Any Astro project.** Copy the file and import it after your tokens:

```sh
curl -fsSL https://raw.githubusercontent.com/lambda-curry/astro-blocks/<ref>/src/styles/pairings/editorial.css -o src/styles/pairing.css
```

```astro
---
import "../styles/tokens.css";
import "../styles/pairing.css"; // after tokens, so its type tokens win
---
```

Replace `<ref>` with `main` once this lands, or with a release tag. The fonts are inside the file, so there is nothing else to download and no request to a font CDN.

**A Site Boulder site.** Ask the AI building the site to add the pairing as `src/styles/pairing.css` and put `@import "./pairing.css";` on the first line of `src/styles/theme.css`. The theme's own rules come after the import, so the site still has the last word.

**Override.** Set any token after the import. For example, to keep a pairing's headings with your brand's body font, set `--font-body` in your theme. To use only the fonts, keep the `@font-face` blocks and drop the `:root` block.

**Verified install.** A fresh `npm create astro` minimal project got `tokens`, `hero-split` and `features-bento` from `#v0.1.3`, and each pairing through the `curl` and import above. In `astro build` + `astro preview` at 390px and 1440px:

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

- Each CSS file starts with the copyright lines and the full OFL text. Keep that header when you copy the file.
- A production build strips CSS comments, including `/*!` ones in Vite. The built site still complies, because each WOFF2 keeps its copyright notice and the OFL URL in its own metadata (name IDs 0 and 14). The OFL FAQ (1.10) calls a link legally sufficient, though it recommends shipping the full text where you can. The source file in your repository does that.
- The files are byte-for-byte Fontsource 5.3.0 WOFF2 subsets, pinned by sha256 in [`fonts.lock.json`](../src/styles/pairings/fonts.lock.json).

## Maintain

```sh
node scripts/build-pairings.mjs          # regenerate all pairings from the pinned packages
node scripts/build-pairings.mjs --check  # fail if a committed file is stale
```

- The spec is at the top of [`scripts/build-pairings.mjs`](../scripts/build-pairings.mjs). Edit tokens and fonts there, never in the generated CSS.
- The script refuses fonts that aren't OFL-1.1 and refuses bytes that don't match the lock. To change a font file, delete its lock entry.
- To add a pairing:
  1. Add its spec and run the script.
  2. Import its `?url` in [`Canvas.astro`](../src/layouts/Canvas.astro).
  3. Give a theme `"pairing": "<id>"` in [`gallery-themes.json`](../src/data/gallery-themes.json).

  `scripts/gallery-sync.mjs` already syncs every file in `src/styles/pairings/`.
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
