# Quality playbook

Use this before changing a block's defaults and before every release. It gathers evidence quickly and keeps the judgment with a person. The latest results are in [blocks-audit.md](blocks-audit.md).

## Who decides

- **The author** (a person or an agent) changes the block. They run the commands below and record evidence and a proposed verdict in the audit.
- **The design reviewer** (Jake, or whoever he names) makes the call: keep, polish, redesign or hold. They look at the contact sheets, not only at the problem list.
- **Consuming agents** never need this file. Blocks ship as editable source, and sites restyle them through their own tokens.

## Gather evidence

Run these with the dev server up (`npm run dev`):

```sh
npm run check                                   # registry invariants: files, examples, banners, exact token fallbacks, zero emdash imports
npm run shots -- --anchors --themes default,paper,ink --out qa/base --interact --stress
npm run shots -- --anchors --themes default,paper,ink --out qa/cand --interact --stress --compare qa/base
npm run shots -- --themes default,paper,ink,grove --widths 390,768,1024,1440 --out qa/<run> --sheet --interact --stress [names...]
npm run shots -- --themes default,paper,ink,grove --contrast --out qa/<run>-contrast button
npm run shots -- --themes default --css ":root{--radius-sm:0px;--radius-lg:0px}" --out qa/<run>-0px --sheet [names...]
```

- `--anchors` captures the 10-block representative anchor set (`header-floating`, `hero-typographic`, `hero-immersive`, `collection`, `reading-article`, `price-board`, `inquiry-form`, `filter-collection`, `compare-tray`, `footer-cta`). Every run writes `<out>/manifest.json` and verifies non-default themes do not silently fall back to `default`.
- `--compare <base-dir>` joins baseline and candidate manifests by `(item, theme, key)` and writes `<out>/compare.html` (paired **Before | After** review sheets) plus `compare-manifest.json`. Visual shifts are informational, never a brittle pixel-diff gate; missing cells, theme fallbacks, and hard layout/a11y defects still fail.
- `qa/<run>/sheet-<name>.png` holds one contact sheet per block. Each theme gets a row with a render at each `--widths` step (390 and 1440 when omitted), the open menu, and the long-copy renders.
- The command prints problems and exits 1 when it finds any:
  - an HTTP error;
  - horizontal overflow, with normal or long copy;
  - an image that doesn't decode;
  - display text whose stacked lines touch, or whose ink is cut off by a clipping box or a side of the page, with normal or long copy;
  - a control under 44px;
  - a missing focus indicator;
  - a menu that won't open or won't close on Escape;
  - a token pair below its WCAG contrast minimum (`--contrast`).
- The image and display-text checks judge only what the capture shows: the whole scrollable page, or the first screen with `--viewport`, in the top document (never inside an iframe), after axis-aligned transforms and inside every box that clips it. An image hidden behind a clipping box or placed off the page isn't waited for; each shown image's own `decode()` decides. Display text is any text in an `h1`–`h3`, and any text at 28px or more, measured per grapheme so combining accents count. Text a scroll container can reach, or that `text-overflow: ellipsis` or `line-clamp` truncates on purpose, isn't a cut, and a box under 2px (a visually hidden label) is skipped. The long-copy pass breaks every image on purpose, so it checks only text.
- What the checks can't model they list as `not judged` (counted, never a pass or a failure): text or an image under a rotate, skew, flip, 3D transform or zoom (on itself or any ancestor), or under `clip-path` or a mask; vertical writing; SVG text; and iframe content. Known limits, approximated rather than listed: `overflow-clip-margin` (a clip edge is taken at the padding box), and reach through nested scroll containers or a right-to-left root (scrolled text is treated as reachable per box, not per glyph). Display text is measured as painted (text-transform, font-variant-caps, font-stretch and the text's `lang`).
- `node scripts/shots-probe.mjs` proves those two checks against `scripts/shots-probe.html`, a page of named cases that must fire, stay silent or go unjudged in both capture modes. A case only passes once the checker has recorded inspecting it (`--trace`) and exited with the status its findings call for; `--self-test` proves the probe fails a checker that only reports findings, crashes or records nothing. Run both after changing either check, and add a case for any false finding or miss you fix.
- `--css` injects a site's own tokens. The example above writes a square theme as `0px`, which behaves differently from a unitless `0`.
- `qa/` is gitignored. Record what matters in the audit row, and name the run folder.

**Installed check:** run this right after tagging a release, and for any structural change once its release is tagged. It installs from the published tag, so every dependency is exactly what users get. The gallery's global CSS can hide a dependency that a plain project doesn't share.

```sh
site=$(mktemp -d)/site    # outside the repo, so astro check never scans it
v=v0.1.12                  # the release tag under test
npm create astro@latest "$site" -- --template minimal --no-install --no-git --yes && (cd "$site" && npm install)
(cd "$site" && npx shadcn@4.23.1 add lambda-curry/astro-blocks/{tokens,header-floating,<name>,footer-cta}#$v --yes)
node scripts/compose.mjs src/data/catalog.json "$site" header-floating <name> footer-cta   # writes /, /square (0px radii), /bare (no tokens)
(cd "$site" && npx astro build && npx astro preview --port 4400) > "$site/preview.log" 2>&1 &
for i in $(seq 90); do curl -sf -o /dev/null http://localhost:4400/ && break; sleep 1; done
curl -sf -o /dev/null http://localhost:4400/ || { cat "$site/preview.log"; exit 1; }
npm run shots -- --base http://localhost:4400 --paths /,/square,/bare --interact --stress --sheet --out qa/<run>-installed
```

- shadcn writes each item's files byte for byte and resolves dependencies from GitHub at the pinned tag.
- Before a tag exists, you can install from the dev server (`http://localhost:4321/r/<name>.json`) only for items with no registry dependencies.
- The usage examples inline their placeholder art. Stage files use gallery images, but they aren't installed. The stress pass still breaks every image, because a site's own images can fail.

## Look for

These are six questions, not a checklist. Use them to decide what deserves a closer look.

1. **Shape.** Nested shapes are concentric: a container's radius is its children's radius plus the inset between them. A square theme stays square whether it's written as `0` or `0px`. Don't mix pill and square shapes inside one component.
2. **Hierarchy.** One primary action per view, with secondary actions visibly quieter. Headings and body copy come from the type scale. The block reads at a glance where visitors actually see it: the gallery's `/blocks` frames and its `/canvas` page, not only alone. When a defect comes from placement (which wrapper the example or gallery route puts a section in), fix the example or stage, not the shared source. A bespoke composition stays a labelled local edit in the stage, never a new shared prop.
3. **Rhythm.** Sections pad half of `--section-gap` on each side, so neighbors add up to one gap. Internal spacing follows one consistent step.
4. **Copy.** Long, real copy wraps without overflow, clipping or orphaned controls, including a pasted URL and an image that fails to load. Zero overflow isn't enough: at the narrowest real width and at 200% text, in a few representative themes, ordinary words break only between words, action labels stay readable, and text keeps an even inset from the screen's edge. Short copy doesn't leave the layout looking empty.
5. **Interaction.** Menus open and close, including on Escape. Focus is visible on every control. Targets are 44px. Motion respects `prefers-reduced-motion` through `--duration`.
6. **Theme fidelity.** The block reads only tokens, with exact fallbacks, so `npm run check` passes. It looks intentional in square, rounded and dark themes, and every token pair passes contrast.

## Record

Give each block one row in `docs/blocks-audit.md`, with a verdict, the evidence (run folder and sheet), and the exact next action. A row needs a decision, not a paragraph. Fix shared causes (tokens, shape rules) once, at the shared level. Patching each block separately lets them drift apart again.
