import assert from "node:assert/strict";
import { copyFile, mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "astro";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("line-work paints the whole wrapped ledger row and rules its actual edge", async () => {
  const css = await readFile(join(ROOT, "src/styles/techniques/line-work.css"), "utf8");
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 160 }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><style>${css}
      body { margin: 0; background: white; font: 16px/20px sans-serif; }
      ol { width: 180px; margin: 0; padding: 0; list-style: none; }
      li { border: 3px solid transparent; padding-inline-start: 12px; }
    </style>
    <ol class="ledger" style="--ledger-row: 20px; --line-color: red; --ledger-band: yellow;">
      <li>Short entry</li>
      <li>Wrapped entry<br>second line<br>third line</li>
      <li>Short entry</li>
    </ol>`);
    const wrapped = await page.locator("li").nth(1).boundingBox();
    assert.equal(wrapped?.height, 66);
    const png = await page.screenshot();
    const pixels = await page.evaluate(async ({ png, y, height }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
      context.drawImage(image, 0, 0);
      const rgb = (row) => [...context.getImageData(2, row, 1, 1).data].slice(0, 3);
      return [rgb(y - 1), rgb(y + 2), rgb(y + 20), rgb(y + 40), rgb(y + height - 1), rgb(y + height)];
    }, { png: png.toString("base64"), y: wrapped.y, height: wrapped.height });
    assert.deepEqual(pixels, [[255, 0, 0], [255, 255, 0], [255, 255, 0], [255, 255, 0], [255, 0, 0], [255, 255, 255]]);
  } finally {
    await browser.close();
  }
});

function extractStyleBlock(source) {
  const match = source.match(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/);
  assert.ok(match, "expected a <style> block");
  return match[1];
}

function rulesMatching(css, selectorPattern) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [];
  const re = /([^{}@]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(stripped))) {
    const selector = m[1].trim();
    if (selectorPattern.test(selector)) out.push({ selector, body: m[2] });
  }
  return out;
}

test("Collection omits orphan <ul class=\"items\"> when items is empty and renders it when populated", async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-collection-test-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await copyFile(join(ROOT, "src/components/blocks/Collection.astro"), join(dir, "src/components/blocks/Collection.astro"));
    await copyFile(join(ROOT, "src/components/ui/Button.astro"), join(dir, "src/components/ui/Button.astro"));
    await copyFile(join(ROOT, "src/components/ui/Pager.astro"), join(dir, "src/components/ui/Pager.astro"));
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import Collection from "../components/blocks/Collection.astro";
---
<article id="empty"><Collection title="Empty" layout="list" items={[]} /></article>
<article id="populated"><Collection title="Populated" layout="list" items={[{ title: "First entry", href: "/first", date: "2026-10-01" }]} /></article>
`,
    );
    await build({ root: dir, logLevel: "silent" });
    const html = await readFile(join(dir, "dist/index.html"), "utf8");
    const emptyBlock = html.match(/<article id="empty">([\s\S]*?)<\/article>/);
    const populatedBlock = html.match(/<article id="populated">([\s\S]*?)<\/article>/);
    assert.ok(emptyBlock, "expected rendered #empty wrapper");
    assert.ok(populatedBlock, "expected rendered #populated wrapper");
    assert.doesNotMatch(emptyBlock[1], /<ul\b[^>]*class="[^"]*\bitems\b/, "empty Collection must not emit an orphan <ul class='items'>");
    assert.match(populatedBlock[1], /<ul\b[^>]*class="[^"]*\bitems\b/, "populated Collection must render <ul class='items'>");
    assert.match(populatedBlock[1], /First entry/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Article keeps default 68ch measure, hyphenated anywhere-wrapping titles, and unclipped wrapped bylines without leading dots", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/Article.astro"), "utf8");
  const css = extractStyleBlock(src);

  assert.match(css, /--_measure:\s*var\(--width-text,\s*68ch\)/, "default --width-text fallback must remain 68ch");
  assert.match(rulesMatching(css, /^\.article$/)[0].body, /overflow-wrap:\s*anywhere/);

  const titleRules = rulesMatching(css, /^\.title$/);
  assert.ok(titleRules.length > 0, "expected .title rule");
  assert.match(titleRules[0].body, /hyphens:\s*auto/);
  assert.doesNotMatch(titleRules[0].body, /overflow-wrap:\s*break-word/, ".title must inherit overflow-wrap: anywhere for min-content grid safety");

  const bylineRules = rulesMatching(css, /^\.byline$/);
  assert.ok(bylineRules.length > 0, "expected .byline rule");
  assert.match(bylineRules[0].body, /overflow-x:\s*clip/, ".byline clips the shifted leading-row dot rail");

  const bylineItemRules = rulesMatching(css, /^\.byline-items\s*>\s*\*$/);
  assert.ok(bylineItemRules.length > 0, "expected .byline-items > * rule");
  assert.match(bylineItemRules[0].body, /padding-inline-start:\s*1\.5em/, "each fact reserves its separator slot so wrapped lines never clip");
  assert.match(bylineItemRules[0].body, /box-sizing:\s*border-box/);
  assert.match(bylineItemRules[0].body, /max-inline-size:\s*100%/);

  const sepRules = rulesMatching(css, /^\.byline-items\s*>\s*\*::before$/);
  assert.ok(sepRules.length > 0, "expected .byline-items > *::before rule");
  assert.match(sepRules[0].body, /position:\s*absolute/);
  assert.match(sepRules[0].body, /inset-inline-start:\s*0/);
});

test("type-lockup protects highlight contrast, explicit --mark-color, forced-colors, centered rule fit, and hanging quotes", async () => {
  const css = await readFile(join(ROOT, "src/styles/techniques/type-lockup.css"), "utf8");

  const lockup = rulesMatching(css, /^\.lockup$/)[0];
  assert.ok(lockup);
  assert.match(lockup.body, /inline-size:\s*fit-content/);
  assert.match(lockup.body, /max-inline-size:\s*100%/);

  const lockupChildren = rulesMatching(css, /^\.lockup\s*>\s*\*$/)[0];
  assert.ok(lockupChildren);
  assert.match(lockupChildren.body, /min-inline-size:\s*0/);
  assert.match(lockupChildren.body, /max-inline-size:\s*100%/);

  const centered = rulesMatching(css, /^\.lockup\.is-centered$/)[0];
  assert.ok(centered);
  assert.match(centered.body, /margin-inline:\s*auto/);

  const display = rulesMatching(css, /^\.lockup-display$/)[0];
  assert.ok(display);
  assert.match(display.body, /overflow-wrap:\s*anywhere/);
  assert.match(display.body, /hyphens:\s*auto/);

  const highlight = rulesMatching(css, /^\.mark-highlight$/)[0];
  assert.ok(highlight);
  assert.match(
    highlight.body,
    /var\(--mark-color,\s*color-mix\(in oklab,\s*var\(--color-accent,\s*#1f4f5f\)\s*22%,\s*transparent\)\)/,
    "default highlight band must dilute --color-accent while preserving explicit --mark-color overrides",
  );
  assert.match(css, /@media\s*\(forced-colors:\s*active\)[\s\S]*?\.mark-highlight[\s\S]*?text-decoration:\s*underline/, "forced-colors underline fallback must stay intact");

  assert.match(css, /@property\s+--_lockup-hang-pad\s*\{[\s\S]*?syntax:\s*"<length>"[\s\S]*?inherits:\s*true[\s\S]*?initial-value:\s*0px/, "registered <length> custom property resolves parent hang padding to pixels before inheritance");

  const lockupHang = rulesMatching(css, /^\.lockup:has\(\.lockup-hang\)$/)[0];
  assert.ok(lockupHang, "expected .lockup:has(.lockup-hang) rule so words and credit share the reserved hang gutter");
  assert.match(lockupHang.body, /--_lockup-hang-pad:\s*var\(--lockup-hang-width,\s*0\.35em\)/);
  assert.match(lockupHang.body, /padding-inline-start:\s*var\(--_lockup-hang-pad\)/);

  const hang = rulesMatching(css, /^\.lockup-hang$/)[0];
  assert.ok(hang);
  assert.match(hang.body, /padding-inline-start:\s*max\(0px,\s*calc\(var\(--lockup-hang-width,\s*0\.35em\)\s*-\s*var\(--_lockup-hang-pad\)\)\)/);

  const hangMark = rulesMatching(css, /^\.lockup-hang\s+\.lockup-hang-mark$/)[0];
  assert.ok(hangMark);
  assert.match(hangMark.body, /display:\s*inline\s*;/, "opening quote stays inline (not inline-block) so narrow lockups never orphan it on its own line");

  assert.match(css, /@supports\s*\(text-box-trim:\s*trim-start\)[\s\S]*?\.lockup-display\.lockup-hang[\s\S]*?text-box-trim:\s*trim-start/, "hanging display quotes must preserve bottom descender clearance above the credit rule");
});

test("Gallery prevents mosaic crush without inflating short-caption leads or collapsing pairs, and aligns wall mats on the top rail", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/Gallery.astro"), "utf8");
  const css = extractStyleBlock(src);

  const mosaicWide = css.slice(css.indexOf("@container (min-inline-size: 56rem)"));
  assert.match(mosaicWide, /grid-auto-rows:\s*minmax\(var\(--_row\),\s*auto\)/, "mosaic rows must grow with dense captions");
  assert.match(mosaicWide, /\.layout-mosaic\s+\.figures\s*>\s*\.figure\s*\{[\s\S]*?display:\s*flex;[\s\S]*?flex-direction:\s*column;/, "single mosaic figures use a capped flex column so a dense-caption sibling never inflates a neighboring lead");
  assert.match(mosaicWide, /\.layout-mosaic\s+\.figures\s*>\s*\.figure\s*>\s*:is\(img,\s*\.image-link\)\s*\{[\s\S]*?min-block-size:\s*calc\(var\(--_row\)\s*\*\s*0\.72\);[\s\S]*?max-block-size:\s*calc\(var\(--_span,\s*1\)\s*\*\s*var\(--_row\)\s*\+\s*\(var\(--_span,\s*1\)\s*-\s*1\)\s*\*\s*var\(--_row-gap\)\);/, "single mosaic images stay uncrushed while capped to their natural span height");
  assert.match(mosaicWide, /\.layout-mosaic\s+\.pair,\s*\.layout-mosaic\s+\.pair-figures\s*\{[\s\S]*?grid-template-rows:\s*minmax\(calc\(var\(--_row\)\s*\*\s*0\.72\),\s*1fr\)\s*auto;/, "mosaic pair containers enforce a minimum image track height");
  assert.match(mosaicWide, /\.layout-mosaic\s+\.pair-figures\s*\{[\s\S]*?row-gap:\s*0\s*;[\s\S]*?align-items:\s*stretch\s*;/, "mosaic pair figures share image/caption tracks with zero row-gap and stretch cleanly");
  assert.match(mosaicWide, /\.layout-mosaic\s+\.pair-figures\s*>\s*\.figure\s*\{[\s\S]*?grid-row:\s*span\s+2;[\s\S]*?grid-template-rows:\s*subgrid\s*;/, "mosaic pair children must subgrid their image and caption rows so uneven captions keep both images equal height");
  assert.match(mosaicWide, /\.layout-mosaic\s+\.pair-figures\s+\.image-link\s*\{\s*block-size:\s*100%;\s*\}/, "linked mosaic pair images must stretch to fill their image track");
  assert.match(mosaicWide, /\.layout-mosaic\s+img\s*\{[\s\S]*?aspect-ratio:\s*auto;[\s\S]*?block-size:\s*0;[\s\S]*?min-block-size:\s*100%;/, "mosaic pair images must keep intrinsic auto aspect without inflating short-caption rows");

  const wallFigures = rulesMatching(css, /^\.layout-wall\s+\.figures$/)[0];
  assert.ok(wallFigures);
  assert.match(wallFigures.body, /align-items:\s*start/, "wall mats must align along the top hanging rail at tablet widths");

  const wallImg = rulesMatching(css, /^\.layout-wall\s+img$/)[0];
  assert.ok(wallImg);
  assert.match(wallImg.body, /aspect-ratio:\s*var\(--_aspect,\s*4\s*\/\s*3\)/, "wall images without explicit dimensions must match the 4/3 flex-basis fallback");

  const wallBandLabel = rulesMatching(css, /^\.layout-wall:is\(\.tone-inverse,\s*\.tone-accent\)\s+figcaption$/)[0];
  assert.ok(wallBandLabel, "inverse/accent wall labels must override the default accent border rule");
  assert.match(
    wallBandLabel.body,
    /border-inline-start-color:\s*var\(--sec-wall-label-rule,\s*color-mix\(in oklab,\s*var\(--_wink\)\s*72%,\s*var\(--_wground\)\)\)/,
    "inverse/accent wall label rule must use contrast-safe band ink while preserving explicit --sec-wall-label-rule overrides",
  );
});

test("Gallery usage stays self-contained while live stage uses approved CC0 photography with truthful SVG fallback and keeps all destinations", async () => {
  const example = await readFile(join(ROOT, "src/components/examples/gallery.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/gallery.stage.astro"), "utf8");
  const galleryCatalog = JSON.parse(await readFile(join(ROOT, "src/data/gallery-catalog.json"), "utf8"));
  assert.doesNotMatch(example, /\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp)/, "copied gallery.astro usage must stay self-contained without external raster paths");
  assert.doesNotMatch(stage, /data:image\/svg\+xml/, "live gallery.stage.astro specimen should not render inline SVG cartoons");
  assert.match(stage, /\/gallery\/architecture-02-house-in-trees\.jpg/);
  assert.match(stage, /\/gallery\/cma-2020-164\.jpg/);
  assert.match(stage, /gallery-media-urls\.json/);
  assert.match(stage, /archReady/);
  assert.match(stage, /printsReady/);
  assert.match(stage, /darkPrintsReady/);
  assert.match(stage, /tone="inverse"/);
  for (const route of [
    "/prints/fern",
    "/prints/shell",
    "/prints/seed-heads",
    "/prints/cornflowers",
    "/prints/pear",
    "/prints/moth",
    "/shop/harbour-vase",
    "/shop/breakfast-bowls",
    "/shop/storage-jar",
    "/work/weir-cottage",
    "/work/linden-library",
    "/work/light-study",
  ]) {
    assert.ok(galleryCatalog.exampleDestinations.includes(route), `gallery-catalog.json must retain ${route}`);
  }
});

test("Collection balances card columns (1-12+) without stretching single cards, clips wrapped meta separators, and keeps usage self-contained", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/Collection.astro"), "utf8");
  const css = extractStyleBlock(src);
  const usage = await readFile(join(ROOT, "src/components/examples/collection.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/collection.stage.astro"), "utf8");

  assert.match(src, /const cardColumns = n === 1 \? 2 : columns;/, "single cards must cap at 2 columns instead of full page width");
  assert.match(src, /cards && `--_columns: \$\{cardColumns\}`/, "layout='cards' must pass balanced --_columns");
  assert.match(css, /\.layout-cards \.items\s*\{[\s\S]*?--_cols:\s*var\(--_columns,\s*4\);[\s\S]*?min\(100%,\s*15rem\)/, "layout='cards' grid must consume balanced --_columns with 15rem min-track");
  assert.match(css, /@container\s*\(max-width:\s*64\.999rem\)\s*\{\s*\.layout-cards\.even-quad \.items\s*\{\s*--_cols:\s*2;\s*\}\s*\}/, "four-multiple card sets step 4 -> 2 -> 1 without 3+1 at medium container widths");
  assert.match(css, /\.meta-clip\s*\{[\s\S]*?overflow-x:\s*clip;/, "horizontal meta lists clip wrapped leading dots");
  assert.match(css, /\.meta-clip \.meta li::before\s*\{[\s\S]*?position:\s*absolute;/, "meta separator stays inside the clipped item gutter");
  assert.doesNotMatch(usage, /\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp)/, "copied collection.astro usage must stay self-contained");
  assert.match(stage, /gallery-media-urls\.json/);
  assert.match(stage, /photosReady/);
  assert.match(stage, /Photo: ColonelLight, CC0\. Illustrative stock photograph, not the business shown\./);
  assert.match(stage, /Photo: Tanaphong Toochinda daen_2chinda, CC0\. Illustrative stock photograph, not the business shown\./);
  assert.match(stage, /Photo: PhotoArch1, CC0\. Illustrative stock photograph, not the business shown\./);
});

test("AlternatingRows alternates media rows across text-only pauses, guards empty rows, adds pale media edge, and scales figures accessibly", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/AlternatingRows.astro"), "utf8");
  const css = extractStyleBlock(src);
  const usage = await readFile(join(ROOT, "src/components/examples/alternating-rows.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/alternating-rows.stage.astro"), "utf8");

  assert.match(css, /\.media::after\s*\{[\s\S]*?box-shadow:\s*inset 0 0 0 1px/, "pale media frames keep a 1px inset edge");
  assert.match(css, /\.figure-value\s*\{[\s\S]*?font-size:\s*clamp\(1\.75rem,\s*0\.75rem \+ 7cqi,\s*6rem\)/, "figure clamp stays container-safe while honoring user text scaling");
  const beforeContainer = css.slice(0, css.indexOf("@container (min-width: 48rem)"));
  assert.match(beforeContainer, /\.row\.text-only \.text\s*\{[\s\S]*?border-block-start:\s*1px solid/, "text-only rows preserve the 1px top hairline on narrow/mobile containers");
  assert.match(css, /\.row \.text\s*\{[\s\S]*?border-block-start:\s*1px solid/, "wide rows preserve the top hairline divider");
  assert.doesNotMatch(usage, /\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp)/, "copied alternating-rows.astro usage must stay self-contained");
  assert.match(stage, /gallery-media-urls\.json/);
  assert.match(stage, /photosReady/);
  assert.match(stage, /Photo: HermiaHK, CC0\. Illustrative stock photograph, not the business shown\./);
  assert.match(stage, /Photo: ColonelLight, CC0\. Illustrative stock photograph, not the business shown\./);

  // Real Astro render proof: empty rows=[], leading/repeated/middle/trailing text-only pauses in both start directions
  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-rows-test-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await copyFile(join(ROOT, "src/components/blocks/AlternatingRows.astro"), join(dir, "src/components/blocks/AlternatingRows.astro"));
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import AlternatingRows from "../components/blocks/AlternatingRows.astro";
const rows = [
  { title: "Lead pause", text: "Leading text-only." },
  { title: "Media A", text: "First media.", figure: "01" },
  { title: "Pause B", text: "Repeated pause 1." },
  { title: "Pause C", text: "Repeated pause 2." },
  { title: "Media D", text: "Second media.", figure: "02" },
  { title: "Media E", text: "Third media.", figure: "03" },
  { title: "Tail pause", text: "Trailing text-only." },
];
---
<div id="empty"><AlternatingRows title="Empty" rows={[]} /></div>
<div id="start-media"><AlternatingRows start="media" rows={rows} /></div>
<div id="start-text"><AlternatingRows start="text" rows={rows} /></div>
`,
    );
    await build({ root: dir, logLevel: "silent" });
    const html = await readFile(join(dir, "dist/index.html"), "utf8");
    const emptyBlock = html.match(/<div id="empty">([\s\S]*?)<\/section><\/div>/)?.[1] ?? "";
    assert.ok(emptyBlock.includes("Empty"), "expected rendered #empty section");
    assert.doesNotMatch(emptyBlock, /<div\b[^>]*class="[^"]*\brows\b/, "empty AlternatingRows must omit orphan <div class='rows'>");

    const extractFlips = (id) => {
      const seg = html.match(new RegExp(`<div id="${id}">([\\s\\S]*?)<\\/section><\\/div>`))?.[1] ?? "";
      return [...seg.matchAll(/<article[^>]*class="([^"]+)"/g)].map((m) => ({
        textOnly: /\btext-only\b/.test(m[1]),
        flip: /\bflip\b/.test(m[1]),
      }));
    };
    const sm = extractFlips("start-media");
    assert.deepEqual(
      sm.map((r) => (r.textOnly ? "T" : r.flip ? "R" : "L")),
      ["T", "L", "T", "T", "R", "L", "T"],
      "start='media' must alternate L -> R -> L across leading, repeated, and trailing text-only rows",
    );
    const st = extractFlips("start-text");
    assert.deepEqual(
      st.map((r) => (r.textOnly ? "T" : r.flip ? "R" : "L")),
      ["T", "R", "T", "T", "L", "R", "T"],
      "start='text' must alternate R -> L -> R across leading, repeated, and trailing text-only rows",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Concepts & Techniques integrates eight gallery-only composition essays into /techniques without adding registry items", async () => {
  const tech = await readFile(join(ROOT, "src/pages/techniques.astro"), "utf8");
  const concepts = await readFile(join(ROOT, "src/components/gallery/CompositionConcepts.astro"), "utf8");
  const reg = JSON.parse(await readFile(join(ROOT, "registry.json"), "utf8"));
  const conceptIds = [...concepts.matchAll(/id="(concept-[^"]+)"/g)].map(([, id]) => id);
  assert.ok(conceptIds.length >= 8, "CompositionConcepts must define the composition essays");
  const conceptItems = reg.items.filter(
    (item) =>
      conceptIds.includes(item.name) ||
      item.name.startsWith("concept-") ||
      item.categories?.includes("concept") ||
      (item.files ?? []).some((f) => String(f.path).includes("CompositionConcepts")),
  );
  assert.deepEqual(conceptItems, [], "gallery-only Concepts must not add installable registry items");
  assert.match(tech, /CompositionConcepts/);
  assert.match(tech, /id="together"/);
  for (const id of [
    "concept-continuity",
    "concept-rhythm",
    "concept-alignment",
    "concept-asymmetry",
    "concept-opening",
    "concept-text-on-photo",
    "concept-numbers",
    "concept-density",
  ]) {
    assert.match(concepts, new RegExp(`id="${id}"`), `CompositionConcepts must render #${id}`);
  }
  assert.match(concepts, /gallery-media-urls\.json/);
  assert.match(concepts, /easedScrimRecipe/);
});

test("HeroSplit preserves brand accent CTA on tone='surface', restores inverse/accent meta rule, and separates self-contained usage from CC0 stage", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/HeroSplit.astro"), "utf8");
  const css = extractStyleBlock(src);
  const usage = await readFile(join(ROOT, "src/components/examples/hero-split.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/hero-split.stage.astro"), "utf8");

  assert.doesNotMatch(css, /\.hero-split:not\(\.tone-base\)\s+\.actions/, "tone='surface' must not flip primary CTA away from brand --color-accent");
  assert.match(css, /:is\(\.tone-inverse,\s*\.tone-accent\)\s+\.actions\s*\{[\s\S]*?--color-accent:\s*var\(--_ink\)/);
  assert.match(css, /\.tone-inverse,\s*\.tone-accent\s*\{[\s\S]*?--color-rule:\s*color-mix\(in oklab,\s*var\(--_ink\)\s*28%,\s*transparent\)/);
  assert.doesNotMatch(usage, /\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp)/, "copied hero-split.astro usage must stay self-contained");
  assert.match(stage, /gallery-media-urls\.json/);
  assert.match(stage, /\/gallery\/architecture-02-house-in-trees\.jpg/);
  assert.match(stage, /\/gallery\/restaurant-06-window-table\.jpg/);
});

test("HeroImmersive uses a single localized cubic-eased scrim without mask curtain or text-shadow, mirrors in RTL, gates desktop overlays to wide containers, and stages solid header + CC0 photo", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/HeroImmersive.astro"), "utf8");
  const css = extractStyleBlock(src);
  const usage = await readFile(join(ROOT, "src/components/examples/hero-immersive.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/hero-immersive.stage.astro"), "utf8");

  assert.doesNotMatch(css, /\.scrim-strong\s+\.content::before/, "stacked .content::before double wash must stay removed");
  assert.doesNotMatch(css, /mask-image:/, "hard horizontal mask-image curtain must stay removed");
  assert.doesNotMatch(css, /text-shadow:/, "text-shadow must not be used as contrast crutch");
  assert.match(css, /\.hero-immersive:dir\(rtl\)\s*\{\s*--_scrim-x:\s*86%;\s*\}/, "start/top localized radial scrim must mirror horizontally in RTL");
  assert.match(css, /@container\s+hero-immersive\s*\(width\s*>\s*40rem\)/, "wide container query uses exact > 40rem range syntax with zero fractional gap");
  assert.match(css, /@container\s+hero-immersive\s*\(width\s*<=\s*40rem\)/, "narrow container query uses exact <= 40rem range syntax with zero fractional gap");
  // Verify EVERY ::before / :before scrim rule (any case) is gated strictly inside exact wide @container blocks
  const hasLeakedBeforeOverlay = (stylesheet) => {
    const stripped = stylesheet.replace(/\/\*[\s\S]*?\*\//g, "");
    let depth = 0;
    let insideWide = false;
    let wideDepth = 0;
    const wideHeader = /^@container\s+hero-immersive\s+\((?:width\s*>\s*40rem|width\s*>=\s*64rem)\)\s*\{/i;
    for (let i = 0; i < stripped.length; i++) {
      if (stripped[i] === "@" && wideHeader.test(stripped.slice(i))) {
        insideWide = true;
        wideDepth = depth + 1;
      }
      if (stripped[i] === "{") depth++;
      else if (stripped[i] === "}") {
        depth--;
        if (insideWide && depth < wideDepth) insideWide = false;
      }
      if (!insideWide && /^::?before\b/i.test(stripped.slice(i))) return true;
    }
    return false;
  };
  assert.equal(hasLeakedBeforeOverlay(css), false, "every ::before/:before overlay rule must live strictly inside exact wide @container hero-immersive (width > 40rem / >= 64rem)");
  assert.equal(hasLeakedBeforeOverlay(`${css}\n.align-center::BEFORE { background: red; }`), true, "guard must catch uppercase ::BEFORE outside wide container");
  assert.equal(hasLeakedBeforeOverlay(`${css}\n.align-center:BEFORE { background: red; }`), true, "guard must catch uppercase :BEFORE outside wide container");
  assert.equal(hasLeakedBeforeOverlay(`${css}\n@container hero-immersive (width > 40rem) or (width <= 40rem) { .align-center::before { background: red; } }`), true, "guard must catch compound or-clause container query");
  assert.match(css, /@container\s+hero-immersive\s*\(width\s*>=\s*64rem\)[\s\S]*?\.align-start\.scrim-strong::before\s*\{[\s\S]*?radial-gradient\(/, "wide desktop scrim uses single-layer localized radial ease");
  assert.match(css, /\.actions\s+:global\(\.ab-button\.solid\)\s*\{\s*outline:\s*1px solid color-mix\(in oklab,\s*#ffffff 28%,\s*transparent\);\s*outline-offset:\s*-2px;\s*\}/, "dark-accent solid CTA uses -2px inset outline so themed border-color and Button shadows stay untouched");
  assert.match(css, /\.actions\s+:global\(\.ab-button\.solid:focus-visible\)\s*\{\s*outline:\s*3px solid var\(--color-focus,\s*#1f4f5f\);\s*outline-offset:\s*2px;\s*\}/, "solid CTA preserves 3px focus-visible ring");
  assert.match(css, /@container\s+hero-immersive\s*\(min-width:\s*64rem\)\s*\{[\s\S]*?\.hero-immersive:not\(\.align-center\)\s+\.caption\s*\{[\s\S]*?position:\s*absolute;/, "caption stays in-flow on tablet/centered heroes and pins bottom-end only on wide non-centered heroes");
  assert.match(css, /@container\s+hero-immersive\s*\(width\s*<=\s*40rem\)\s*\{[\s\S]*?margin-block-start:\s*-2\.5rem;[\s\S]*?#101417 70%,\s*#101417 100%/, "narrow band fade reaches solid ground before headline overlap");
  assert.doesNotMatch(usage, /\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp)/, "copied hero-immersive.astro usage must stay self-contained");
  assert.match(stage, /HeaderMinimal/);
  assert.match(stage, /gallery-media-urls\.json/);
  assert.match(stage, /\/gallery\/halfspeed-stylus\.jpg/);
});

test("HeroEditorial aligns mediaSide='start' kicker, balances no-media spreads, scopes colophon check to direct spread child, and separates usage from CC0 stage", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/HeroEditorial.astro"), "utf8");
  const css = extractStyleBlock(src);
  const usage = await readFile(join(ROOT, "src/components/examples/hero-editorial.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/hero-editorial.stage.astro"), "utf8");

  assert.match(css, /\.has-media\.media-start\s+\.kicker\s*\{\s*text-align:\s*end;\s*\}/, "mediaSide='start' kicker must align with end-aligned display headline");
  assert.match(css, /\.hero-editorial\s+\.spread:not\(:has\(>\s*\.colophon\)\)\s+\.body\s*\{\s*grid-column:\s*1 \/ 7;\s*\}/, "omitting notes must align body flush with headline rail without matching slotted .colophon");
  assert.match(css, /\.has-media\.media-start\s+\.spread:not\(:has\(>\s*\.colophon\)\)\s+\.body\s*\{\s*grid-column:\s*7 \/ -1;\s*\}/, "mediaSide='start' without notes must align body cleanly without matching slotted .colophon");
  assert.match(css, /\.hero-editorial:not\(\.has-media\)\s+\.title\s*\{\s*max-inline-size:\s*18ch;\s*\}/, "no-media headline balances across the open spread");
  assert.match(css, /\.hero-editorial:not\(\.has-media\)\s+\.body\s*\{\s*grid-column:\s*3 \/ 10;\s*\}/, "no-media body expands cleanly across the spread");
  assert.match(css, /\.hero-editorial:not\(\.has-media\)\s+\.spread:not\(:has\(>\s*\.colophon\)\)\s+\.body\s*\{\s*grid-column:\s*1 \/ 9;\s*\}/, "no-media body without notes aligns flush with headline rail");
  assert.doesNotMatch(usage, /\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp)/, "copied hero-editorial.astro usage must stay self-contained");
  assert.match(stage, /gallery-media-urls\.json/);
  assert.match(stage, /\/gallery\/architecture-06-concrete-stair\.jpg/);
});

test("MenuList keeps short dietary tag clusters together on one line, preserves accessible spacing, and handles dark/narrow/long-tag stress", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/MenuList.astro"), "utf8");
  const css = extractStyleBlock(src);
  const usage = await readFile(join(ROOT, "src/components/examples/menu-list.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/menu-list.stage.astro"), "utf8");

  assert.match(css, /background-color:\s*var\(--_band\)/, "MenuList must use background-color so color-field/grain gradients survive");
  assert.doesNotMatch(css, /\bbackground:\s*var\(--_band\)/, "MenuList must not clobber background-image with background shorthand");
  assert.match(css, /\.tone-accent\s*>\s*\*\s*\{\s*--color-muted:\s*var\(--_ink\);\s*\}/, "accent band must keep full ink for muted copy so mid-tone brand accents meet AA");
  assert.match(css, /\.tone-inverse\s*>\s*\*,\s*\.tone-accent\s*>\s*\*\s*\{[\s\S]*?--color-link:\s*var\(--_ink\)[\s\S]*?--color-focus:\s*var\(--_ink\)/);
  assert.match(css, /@container\s*\(max-width:\s*21rem\)[\s\S]*?\.leader\s*\{\s*display:\s*none;/);
  assert.match(css, /\.tags\s*\{[\s\S]*?display:\s*inline-flex;[\s\S]*?flex-wrap:\s*wrap;[\s\S]*?max-inline-size:\s*100%;/);
  const canvasSrc = await readFile(join(ROOT, "src/layouts/Canvas.astro"), "utf8");
  assert.doesNotMatch(canvasSrc, /container-type:\s*inline-size/, "Canvas body must not set global containment (preserves position: fixed on /canvas/header-transparent)");
  assert.match(stage, /:global\(body\.canvas:has\(\.menu-stage\)\)\s*\{\s*container-type:\s*inline-size;\s*\}/, "menu-list stage scopes inline-size containment to its own canvas so cqw bleeds never overflow with classic scrollbars");
  const galleryCat = JSON.parse(await readFile(join(ROOT, "src/data/gallery-catalog.json"), "utf8"));
  assert.equal(galleryCat.exampleDestinations.some((d) => d.startsWith("/fonts/") || /\.css$/i.test(d)), false, "exampleDestinations must not include font stylesheets");
  assert.doesNotMatch(usage, /\/fonts\/|stage-bleed/, "portable menu-list.astro usage must stay minimal");
  assert.match(stage, /Evening Kitchen/);
  assert.match(stage, /Cellar & Digestivi/);

  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-menu-list-test-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await copyFile(join(ROOT, "src/components/blocks/MenuList.astro"), join(dir, "src/components/blocks/MenuList.astro"));
    await copyFile(join(ROOT, "src/components/ui/Button.astro"), join(dir, "src/components/ui/Button.astro"));
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import MenuList from "../components/blocks/MenuList.astro";
import Button from "../components/ui/Button.astro";
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; padding-inline: 1.5rem; }
      main { max-inline-size: 78rem; margin-inline: auto; }
    </style>
  </head>
  <body>
    <main>
      <MenuList
        title="Evening Kitchen"
        groups={[
          {
            title: "Antipasti",
            items: [
              { name: "Castelvetrano olives & fennel pollen", price: "$9", description: "Orange peel, toasted coriander seed, olive oil.", tags: ["VG", "GF"] },
              { name: "Delicata squash & sheep's ricotta", price: "$14", description: "Sage brown butter, pumpkin seed, aged saba.", tags: ["V", "GF"] },
              { name: "Short inline test", price: "$8", description: "Flaky salt.", tags: ["VG", "GF"] },
              { name: "Three short tags", price: "$12", description: "Wood-roasted winter carrots with tahini and dill.", tags: ["V", "VG", "GF"] },
              { name: "Empty tags array", price: "$11", description: "Sourdough and cultured butter.", tags: [] },
              { name: "Tags without description", price: "$15", tags: ["V", "GF"] },
            ],
          },
          {
            title: "Primi",
            items: [
              { name: "Tajarin & black truffle", price: "$29", description: "Forty-yolk pasta, Piedmontese butter, Parmigiano.", tags: ["V"] },
              { name: "Pathological long custom tags", price: "$22", description: "Seasonal grain bowl.", tags: ["Gluten-free on request — dedicated wood-fired pan", "Nut-free station", "Seasonal"] },
            ],
          },
          {
            title: "Secondi",
            items: [
              { name: "Hearth radicchio & white beans", price: "$13", description: "Rosemary oil, flaky sea salt, red wine vinegar.", tags: ["VG", "GF"] },
              { name: "Artichokes alla giudia", price: "$14", description: "Crisp Roman-style artichokes, charred lemon.", tags: ["VG", "GF"] },
            ],
          },
        ]}
        note="V vegetarian · VG vegan · GF gluten-free."
      >
        <Button href="#reserve" variant="solid">Reserve</Button>
      </MenuList>
    </main>
  </body>
</html>
`,
    );
    await build({ root: dir, build: { inlineStylesheets: "always" }, logLevel: "silent" });
    const html = await readFile(join(dir, "dist/index.html"), "utf8");
    assert.match(html, /class="tags[^"]*"/, "tags must be wrapped inside a .tags cluster element");
    assert.doesNotMatch(html, /Sourdough and cultured butter\.<\/span>\s*0/, "empty tags array must never render a stray 0");
    assert.match(html, /href="#reserve"/, "default slot must render inside MenuList footer");

    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const fileUrl = `file://${join(dir, "dist/index.html")}`;
      for (const [label, w, scale] of [
        ["1440", 1440, 1],
        ["390", 390, 1],
        ["320", 320, 1],
        ["1440@200%", 1440, 2],
        ["390@200%", 390, 2],
      ]) {
        const page = await browser.newPage({ viewport: { width: w, height: 900 } });
        await page.goto(fileUrl, { waitUntil: "load" });
        if (scale !== 1) {
          await page.addStyleTag({ content: `html { font-size: ${scale * 100}% !important; }` });
          await page.waitForTimeout(50);
        }
        const audit = await page.evaluate(() => {
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const firstTags = document.querySelector(".menu-list .tags");
          const tagsDisplay = firstTags ? getComputedStyle(firstTags).display : null;
          const items = [...document.querySelectorAll(".item")].map((li) => {
            const name = li.querySelector(".name")?.textContent?.trim();
            const detail = li.querySelector(".detail");
            const desc = detail?.querySelector(".description");
            const tags = [...(detail?.querySelectorAll(".tag") ?? [])];
            const dRect = detail?.getBoundingClientRect();
            const descRect = desc?.getBoundingClientRect();
            const tagRects = tags.map((t) => {
              const r = t.getBoundingClientRect();
              return { text: t.textContent?.trim(), top: r.top, bottom: r.bottom, right: r.right, overflow: dRect ? r.right > dRect.right + 1.5 : false };
            });
            return {
              name,
              detailText: detail?.textContent?.replace(/\s+/g, " ").trim() ?? "",
              tagCount: tags.length,
              sameLine: tagRects.length > 1 ? Math.max(...tagRects.map((r) => r.top)) - Math.min(...tagRects.map((r) => r.top)) <= 2 : true,
              belowDesc: descRect && tagRects.length > 0 ? Math.min(...tagRects.map((r) => r.top)) >= descRect.bottom - 2 : null,
              inlineWithDesc: descRect && tagRects.length > 0 ? Math.abs(Math.min(...tagRects.map((r) => r.top)) - descRect.top) <= 6 : null,
              anyOverflow: tagRects.some((r) => r.overflow),
              tagRects,
            };
          });
          return { overflow, tagsDisplay, items };
        });
        await page.close();

        assert.equal(audit.tagsDisplay, "flex", `${label}: MenuList stylesheet must be active (.tags blockified inside flex .detail)`);
        assert.equal(audit.overflow, 0, `MenuList ${label} must have 0px horizontal overflow (got ${audit.overflow})`);
        const byName = Object.fromEntries(audit.items.map((i) => [i.name, i]));
        assert.equal(byName["Empty tags array"].tagCount, 0);
        assert.equal(byName["Empty tags array"].detailText, "Sourdough and cultured butter.");
        assert.equal(byName["Castelvetrano olives & fennel pollen"].detailText, "Orange peel, toasted coriander seed, olive oil. VG GF");
        assert.equal(byName["Tags without description"].detailText, "V GF");

        // Every short dietary tag cluster must stay on a single line across desktop, mobile, 320px, and 200% text.
        for (const shortName of [
          "Castelvetrano olives & fennel pollen",
          "Delicata squash & sheep's ricotta",
          "Short inline test",
          "Three short tags",
          "Tags without description",
          "Hearth radicchio & white beans",
          "Artichokes alla giudia",
        ]) {
          assert.equal(byName[shortName].sameLine, true, `${label}: "${shortName}" split tags across lines: ${JSON.stringify(byName[shortName].tagRects)}`);
          assert.equal(byName[shortName].anyOverflow, false, `${label}: "${shortName}" clipped a tag`);
        }

        // At 1440px and 390px at 100%, a short description + 2 short tags stays inline, while full-width descriptions move the entire cluster cleanly below.
        if (scale === 1 && (w === 1440 || w === 390)) {
          assert.equal(byName["Short inline test"].inlineWithDesc, true, `${label}: short description should keep compact tag cluster inline`);
        }
        if (w === 390 && scale === 1) {
          assert.equal(byName["Castelvetrano olives & fennel pollen"].belowDesc, true, `390px: insufficient inline space must move entire VG/GF cluster below description`);
          assert.equal(byName["Three short tags"].belowDesc, true, `390px: insufficient inline space must move entire V/VG/GF cluster below description`);
        }

        // Pathological long custom tags must wrap gracefully without horizontal overflow or clipping.
        assert.equal(byName["Pathological long custom tags"].anyOverflow, false, `${label}: pathological long custom tags must not clip or overflow`);
      }
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("PriceBoard preserves intact ranges/free figures, surface=card ink token, subgrid rails, and narrow unit alignment", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/PriceBoard.astro"), "utf8");
  const css = extractStyleBlock(src);
  const usage = await readFile(join(ROOT, "src/components/examples/price-board.astro"), "utf8");
  const stage = await readFile(join(ROOT, "src/components/examples/price-board.stage.astro"), "utf8");

  assert.match(css, /\.surface-card \.board\s*\{[\s\S]*?--_ink:\s*var\(--sec-board-ink,[\s\S]*?--color-focus:\s*var\(--sec-board-focus,\s*var\(--_ink\)\)/);
  assert.match(css, /@container\s*\(min-width:\s*44rem\)[\s\S]*?grid-template-columns:\s*subgrid/);
  assert.match(css, /@container\s*\(max-width:\s*21rem\)[\s\S]*?\.price\s*>\s*\.quiet:last-child:not\(:first-child\)\s*\{\s*text-align:\s*start;/);
  assert.match(css, /\.head:has\(\.intro\)/);
  assert.doesNotMatch(usage, /\/fonts\/|stage-bleed/, "portable price-board.astro usage must stay minimal");
  assert.match(stage, /:global\(body\.canvas:has\(\.board-stage\)\)\s*\{\s*container-type:\s*inline-size;\s*\}/, "price-board stage scopes inline-size containment to its own canvas so cqw bleeds never overflow with classic scrollbars");
  assert.match(stage, /Bench rates/);
  assert.match(stage, /Workroom rates/);
  assert.match(stage, /Hawthorne Arcade/);

  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-price-board-test-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await copyFile(join(ROOT, "src/components/blocks/PriceBoard.astro"), join(dir, "src/components/blocks/PriceBoard.astro"));
    await copyFile(join(ROOT, "src/components/ui/Button.astro"), join(dir, "src/components/ui/Button.astro"));
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import PriceBoard from "../components/blocks/PriceBoard.astro";
---
<PriceBoard
  title="Bench rates"
  surface="card"
  rows={[
    { name: "Commuter tune-up", price: "$85–$120" },
    { name: "Short range", price: "$85–120" },
    { name: "Trailing space range", price: "$85–120 " },
    { name: "Decimal range", price: "$85–120.50" },
    { name: "Sentence period range", price: "$85–120. Installation included" },
    { name: "Comma qualifier range", price: "$85–120, parts extra" },
    { name: "Comma qualifier single", price: "$85, parts extra" },
    { name: "Colon qualifier range", price: "$85–120: parts included" },
    { name: "In-total qualifier range", price: "$85–120 in total" },
    { name: "Prose qualifier range", price: "$85–120 includes installation" },
    { name: "Short hourly range", price: "$85–120 / hr" },
    { name: "Spaced hourly range", price: "$85 – 120 / hr" },
    { name: "Feasibility study", price: "$3,400–$4,800" },
    { name: "Wheel build", price: "from $95 per wheel" },
    { name: "Safety check", price: "Free" },
    { name: "Conditional free", price: "Free with a $50 purchase" },
    { name: "Paid then free", price: "$120 / hr (free consult)" },
    { name: "Suffix currency range", price: "85 €–120 € / h" },
    { name: "EU prefix decimal", price: "€1.250,50" },
    { name: "EU suffix decimal", price: "1.250,50 €" },
    { name: "EU prefix range", price: "€1.250,50–€1.800,00" },
    { name: "EU suffix range", price: "1.250,50 €–1.800,00 €" },
    { name: "Hyphen duration", price: "$45 - 60 min" },
    { name: "En-dash duration", price: "$45 – 60 min" },
    { name: "Compact duration", price: "$45–60 min" },
    { name: "Spelled minutes duration", price: "$45–60 minutes" },
    { name: "Spelled seconds duration", price: "$45-60 seconds" },
    { name: "Hyphenated minute modifier", price: "$45–60-minute turnaround" },
    { name: "Hyphenated hour modifier", price: "$45-24-hour service" },
    { name: "Inches measure", price: "$45–60 in." },
    { name: "Colon time duration", price: "$45–1:30 turnaround" },
    { name: "Em-dash duration", price: "$45 — 60 min" },
    { name: "Flat repair", price: "$12 plus tube" },
  ]}
/>
`,
    );
    await build({ root: dir, build: { inlineStylesheets: "always" }, logLevel: "silent" });
    const html = await readFile(join(dir, "dist/index.html"), "utf8");
    const figures = [...html.matchAll(/<span\b[^>]*class="[^"]*\bfigure\b[^"]*"[^>]*>([^<]+)<\/span>/g)].map((m) => m[1]);
    assert.deepEqual(
      figures,
      ["$85–$120", "$85–120", "$85–120", "$85–120.50", "$85–120", "$85–120", "$85", "$85–120", "$85–120", "$85–120", "$85–120", "$85 – 120", "$3,400–$4,800", "$95", "Free", "Free", "$120", "85 €–120 €", "€1.250,50", "1.250,50 €", "€1.250,50–€1.800,00", "1.250,50 €–1.800,00 €", "$45", "$45", "$45", "$45", "$45", "$45", "$45", "$45", "$45", "$45", "$12"],
      "first price expression (range, prefix/suffix currency, or Free) must stay intact inside .figure without absorbing durations",
    );
    assert.match(html, /\$85–120<\/span><span\b[^>]*class="[^"]*\bquiet\b[^"]*"[^>]*>\.<\/span><\/span>\s*<span\b[^>]*class="[^"]*\bquiet\b[^"]*"[^>]*> Installation included<\/span>/, "sentence period after range must stay attached to figure without flex gap while prose remains in quiet tail");
    assert.match(html, /\$85<\/span><span\b[^>]*class="[^"]*\bquiet\b[^"]*"[^>]*>,<\/span><\/span>\s*<span\b[^>]*class="[^"]*\bquiet\b[^"]*"[^>]*> parts extra<\/span>/, "comma after price must stay attached to figure without flex gap while prose remains in quiet tail");
    assert.match(html, /\$85–120<\/span><span\b[^>]*class="[^"]*\bquiet\b[^"]*"[^>]*>:<\/span><\/span>\s*<span\b[^>]*class="[^"]*\bquiet\b[^"]*"[^>]*> parts included<\/span>/, "colon after range must stay attached to figure without flex gap while prose remains in quiet tail");
    assert.match(html, /in total/, "in-total qualifier after range must remain quiet tail");
    assert.match(html, /includes installation/, "prose qualifier after range must remain quiet tail");
    assert.match(html, /with a \$50 purchase/, "purchase condition after Free must remain quiet tail");
    assert.match(html, /- 60 min/, "duration after hyphen must remain quiet tail");
    assert.match(html, /– 60 min/, "duration after en-dash must remain quiet tail");
    assert.match(html, /–60 min/, "compact duration must remain intact quiet tail without mid-number split");
    assert.match(html, /–60 minutes/, "spelled-out minutes duration must remain intact quiet tail");
    assert.match(html, /-60 seconds/, "spelled-out seconds duration must remain intact quiet tail");
    assert.match(html, /–60-minute turnaround/, "hyphenated minute modifier must remain intact quiet tail");
    assert.match(html, /-24-hour service/, "hyphenated hour modifier must remain intact quiet tail");
    assert.match(html, /–60 in\./, "imperial inches qualifier must remain intact quiet tail");
    assert.match(html, /–1:30 turnaround/, "colon-formatted time duration must remain intact quiet tail");
    assert.match(html, /— 60 min/, "duration after em-dash must remain quiet tail");
    assert.match(html, /per wheel/, "trailing unit qualifier must never be lost");
    assert.match(html, /plus tube/, "trailing condition must never be lost");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("HeroLandscapePlate removes glyph halos and glowing lede boxes, uses cubic-eased image veils, mirrors in RTL, keeps low-specificity overrides, and prevents header/caption collisions", async () => {
  const src = await readFile(join(ROOT, "src/components/blocks/HeroLandscapePlate.astro"), "utf8");
  const css = extractStyleBlock(src);

  assert.doesNotMatch(css, /text-shadow:/, "HeroLandscapePlate must not draw text-shadow glyph halos");
  assert.doesNotMatch(css, /box-shadow:/, "HeroLandscapePlate must not draw blurred glowing lede boxes");
  assert.doesNotMatch(css, /\.over::after/, "HeroLandscapePlate must not stack an absolute header feather over the title");
  assert.doesNotMatch(src, /class="ink"/, "HeroLandscapePlate must render plain typography without .ink halo spans");
  assert.match(css, /\.hero-landscape-plate:dir\(rtl\)\s*\{\s*--_scrim-x:\s*84%;\s*\}/, "wide radial veils must mirror horizontally in RTL");
  assert.doesNotMatch(css, /\.has-(?:lede|caption)[^{]*\.stage::before/, "stage::before must stay a single low-specificity selector so caller overrides (e.g. NarrowsHouse) win");
  assert.match(css, /\.has-lede\s*\{[\s\S]*?--_wide-foot-veil:\s*radial-gradient\(/, "wide lede veil uses localized cubic-eased radial gradient via custom property");
  assert.match(css, /\.has-header\s+\.stage\s*\{\s*grid-template-rows:\s*auto\s+1fr;\s*\}/, "slotted header stays in flow above .words");

  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-hero-plate-test-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await copyFile(join(ROOT, "src/components/blocks/HeroLandscapePlate.astro"), join(dir, "src/components/blocks/HeroLandscapePlate.astro"));
    await copyFile(join(ROOT, "src/components/blocks/HeaderMinimal.astro"), join(dir, "src/components/blocks/HeaderMinimal.astro"));
    await copyFile(join(ROOT, "src/components/ui/Button.astro"), join(dir, "src/components/ui/Button.astro"));
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import HeroLandscapePlate from "../components/blocks/HeroLandscapePlate.astro";
import HeaderMinimal from "../components/blocks/HeaderMinimal.astro";
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; color: #1b1f22; background: #fff; }
    </style>
  </head>
  <body>
    <div id="light-case">
      <HeroLandscapePlate
        title="Kittiwake House"
        lede="Nine rooms and a dining room on a cold North Atlantic headland. Fog most summer mornings, swimming only for the brave."
        tasks={[
          { label: "Rooms", text: "Nine rooms, from $195", tail: " a night", href: "#rooms" },
          { label: "Dinner", text: "This week's menu", tail: ", five courses", href: "#menu" },
          { label: "Enquire", text: "Email or phone", tail: ", with your dates", href: "/enquire", arrow: "across" },
        ]}
        caption="Photograph: illustrative stock, not Kittiwake House."
      >
        <HeaderMinimal
          slot="header"
          brand="Kittiwake House"
          links={[{ label: "Rooms", href: "#rooms" }, { label: "Dining", href: "#menu" }, { label: "The headland", href: "#headland" }]}
          action={{ label: "Enquire", href: "/enquire" }}
          divider={false}
        />
      </HeroLandscapePlate>
    </div>
    <div id="dark-case">
      <HeroLandscapePlate
        title="The Full Moon Swimming Club"
        lede="Twelve swims a year, one on each full moon, from the slipway at Carrick Strand."
        tone="dark"
        tasks={[
          { label: "Next swim", text: "Saturday 14 March, 9 pm", href: "#next" },
          { label: "Join", text: "£24 a year", href: "/join", arrow: "across" },
        ]}
        caption="Photograph: illustrative stock, not Carrick Strand."
      >
        <HeaderMinimal slot="header" brand="Full Moon Swimming Club" links={[{ label: "Swims", href: "#next" }, { label: "Safety", href: "/safety" }]} divider={false} />
      </HeroLandscapePlate>
    </div>
    <div id="no-lede-case">
      <HeroLandscapePlate title="Quiet Headland" tasks={[]} />
    </div>
    <div id="long-caption-no-lede">
      <HeroLandscapePlate
        title="Quiet Headland"
        tasks={[]}
        caption="Photograph credit and extended archival licensing notice describing the coastal headland view captured during an early morning coastal survey, reproduced under CC0 public domain dedication for illustrative staging without implying ownership of the pictured headland or shoreline."
      />
    </div>
    <div id="long-copy-wide">
      <HeroLandscapePlate
        title="North Atlantic Headland"
        lede="Nine rooms and a dining room on a cold North Atlantic headland with morning sea fog, granite paths down to the slipway, and evening suppers cooked from the day boats."
        tasks={[{ label: "Rooms", text: "Nine rooms", href: "#rooms" }]}
        caption="Photograph: Gustavo Barral gusbahi, CC0 public domain illustrative coastal shoreline study."
      />
    </div>
    <div id="caller-override">
      <HeroLandscapePlate
        class="custom-plate"
        title="Where the water turns"
        lede="A quiet house on the narrows."
        tone="dark"
        caption="Photo: Gustavo Barral gusbahi, CC0."
        tasks={[{ label: "Stay", text: "Get to know the house", href: "#house" }]}
      />
    </div>
    <style>
      .custom-plate :global(.stage::before) {
        background: linear-gradient(to bottom, rgb(12 34 56 / 0.25), transparent 30%);
      }
    </style>
  </body>
</html>
`,
    );
    await build({ root: dir, build: { inlineStylesheets: "always" }, logLevel: "silent" });
    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({ channel: "chrome", args: ["--disable-features=OverlayScrollbar"] });
    try {
      const fileUrl = `file://${join(dir, "dist/index.html")}`;
      for (const [label, w, scale, textOnly] of [
        ["1440", 1440, 1, false],
        ["1280", 1280, 1, false],
        ["1000@200%-text-only", 1000, 2, true],
        ["390", 390, 1, false],
        ["320", 320, 1, false],
        ["1440@200%", 1440, 2, false],
        ["390@200%", 390, 2, false],
      ]) {
        const page = await browser.newPage({ viewport: { width: w, height: 900 } });
        await page.goto(fileUrl, { waitUntil: "load" });
        if (scale !== 1) {
          await page.addStyleTag({
            content: textOnly
              ? `#long-copy-wide .lede, #long-copy-wide .caption, #long-caption-no-lede .caption { font-size: 200% !important; }`
              : `html { font-size: ${scale * 100}% !important; }`,
          });
          await page.waitForTimeout(50);
        }
        const audit = await page.evaluate(() => {
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const overlaps = (a, b) => Boolean(a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1);
          const inspect = (id) => {
            const root = document.getElementById(id);
            const over = root.querySelector(".over");
            const name = root.querySelector(".name");
            const lede = root.querySelector(".lede");
            const caption = root.querySelector(".caption");
            const stage = root.querySelector(".stage");
            const nameStyle = getComputedStyle(name);
            const ledeStyle = lede ? getComputedStyle(lede) : null;
            const stageBefore = getComputedStyle(stage, "::before").backgroundImage;
            const sRect = stage.getBoundingClientRect();
            const cRect = caption?.getBoundingClientRect();
            return {
              nameTextShadow: nameStyle.textShadow,
              ledeBg: ledeStyle?.backgroundColor ?? null,
              ledeBoxShadow: ledeStyle?.boxShadow ?? null,
              stageBefore,
              headerNameOverlap: overlaps(over?.getBoundingClientRect(), name?.getBoundingClientRect()),
              nameLedeOverlap: overlaps(name?.getBoundingClientRect(), lede?.getBoundingClientRect()),
              ledeCaptionOverlap: overlaps(lede?.getBoundingClientRect(), cRect),
              captionClipped: cRect ? cRect.top < sRect.top - 1 || cRect.bottom > sRect.bottom + 1 : false,
            };
          };
          return {
            overflow,
            light: inspect("light-case"),
            dark: inspect("dark-case"),
            noLede: inspect("no-lede-case"),
            longCapNoLede: inspect("long-caption-no-lede"),
            longCopyWide: inspect("long-copy-wide"),
            callerOverride: inspect("caller-override"),
          };
        });
        await page.close();

        assert.equal(audit.overflow, 0, `${label}: expected 0px horizontal overflow (got ${audit.overflow})`);
        for (const [k, res] of [["light", audit.light], ["dark", audit.dark], ["longCopyWide", audit.longCopyWide]]) {
          assert.equal(res.nameTextShadow, "none", `${label} ${k}: headline must have no text-shadow halo`);
          assert.equal(res.ledeBoxShadow, "none", `${label} ${k}: lede must have no glowing box-shadow`);
          assert.equal(res.ledeBg, "rgba(0, 0, 0, 0)", `${label} ${k}: lede must have transparent background`);
          assert.equal(res.headerNameOverlap, false, `${label} ${k}: header must not overlap headline`);
          assert.equal(res.nameLedeOverlap, false, `${label} ${k}: headline must not overlap lede`);
          assert.equal(res.ledeCaptionOverlap, false, `${label} ${k}: lede must not overlap caption`);
          assert.equal(res.captionClipped, false, `${label} ${k}: caption must not clip outside stage`);
          assert.match(res.stageBefore, /gradient\(/, `${label} ${k}: .stage::before must render image-level gradient veil`);
        }
        assert.equal(audit.longCapNoLede.captionClipped, false, `${label}: long caption with omitted lede must stay inside stage without clipping`);
        assert.doesNotMatch(audit.noLede.stageBefore, /at \d+% 92%/, `${label} no-lede: omitted lede must not paint bottom lede radial veil`);
        assert.match(audit.callerOverride.stageBefore, /^linear-gradient\(.*rgba?\(12,\s*34,\s*56/, `${label}: caller .stage::before override (NarrowsHouse pattern) must win over component veil`);
      }
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Wave 3b: FeaturesEditorial, OfferPath, FeaturesBento, and customized stages behavioral contracts", async () => {
  const feStage = await readFile(join(ROOT, "src/components/examples/features-editorial.stage.astro"), "utf8");
  const fbStage = await readFile(join(ROOT, "src/components/examples/features-bento.stage.astro"), "utf8");
  assert.match(feStage, /Customized local edit of installed/);
  assert.doesNotMatch(feStage, /<main[\s>]/);
  assert.match(fbStage, /Customized local edit of installed/);
  assert.doesNotMatch(fbStage, /<main[\s>]/);

  const dir = await realpath(await mkdtemp(join(tmpdir(), "ab-wave3b-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await mkdir(join(dir, "src/components/examples"), { recursive: true });
    await mkdir(join(dir, "src/data"), { recursive: true });
    await mkdir(join(dir, "src/pages"), { recursive: true });
    for (const f of ["FeaturesEditorial.astro", "OfferPath.astro", "FeaturesBento.astro"]) {
      await copyFile(join(ROOT, "src/components/blocks", f), join(dir, "src/components/blocks", f));
    }
    await copyFile(join(ROOT, "src/components/ui/Button.astro"), join(dir, "src/components/ui/Button.astro"));
    await copyFile(join(ROOT, "src/components/examples/features-editorial.stage.astro"), join(dir, "src/components/examples/features-editorial.stage.astro"));
    await copyFile(join(ROOT, "src/components/examples/features-bento.stage.astro"), join(dir, "src/components/examples/features-bento.stage.astro"));
    // Empty hosted map exercises the SVG fallback contract for Northbank stage.
    await writeFile(join(dir, "src/data/gallery-media-urls.json"), JSON.stringify({ revision: 1, urls: {} }));
    await writeFile(join(dir, "astro.config.mjs"), "export default { output: 'static' };\n");
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import FeaturesEditorial from "../components/blocks/FeaturesEditorial.astro";
import OfferPath from "../components/blocks/OfferPath.astro";
import FeaturesBento from "../components/blocks/FeaturesBento.astro";
import Button from "../components/ui/Button.astro";
const svgImg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='600'%3E%3Crect width='800' height='600' fill='%23334455'/%3E%3C/svg%3E";
const portraitImg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='900'%3E%3Crect width='600' height='900' fill='%23554433'/%3E%3C/svg%3E";
---
<html lang="en">
  <body style="margin:0;padding:0">
    <div id="fe-dark">
      <FeaturesEditorial
        tone="inverse"
        title="Mastering rooms"
        intro="Pick your chain."
        items={[
          { title: "Half-speed cut", label: "$480 / side · 4 days", href: "#cut", text: "Cut at 16.6 RPM." },
          { title: "Eviction defense & tenant clinic", label: "Eligibility: households below 200% federal poverty guideline in Multnomah County", href: "#clinic", text: "Same-week legal representation." },
          { title: "Tape bake", label: "$140 / reel", text: "Studer A800 transfer." },
          { title: "Consult without label", href: "#consult", text: "Quick call." },
        ]}
        note="Rush slots add 25%."
      >
        <Button href="#prep" variant="outline">Prep sheet</Button>
        <Button href="#book" variant="solid">Book slot</Button>
      </FeaturesEditorial>
    </div>
    <div id="op-suite">
      <OfferPath title="Offer 1" offer={{ title: "Site visit", price: "$350", includes: ["A", "B", "C", "D"], action: { label: "Book", href: "#a" }, fine: "Credited." }} steps={[{ title: "Design", detail: "2 weeks" }]} boundary="No tree surgery." />
      <OfferPath title="Offer 2" offer={{ title: "Site visit", price: "$450", action: { label: "Book", href: "#b" } }} steps={[{ title: "Permit", detail: "2 weeks" }]} />
      <OfferPath id="offer-site-visit" title="Offer 3 anchor" offer={{ title: "Survey", price: "$500", action: { label: "Book", href: "#c1" } }} steps={[{ title: "Plan", detail: "1 week" }]} />
      <OfferPath id="offer-site-visit-2" title="Offer 4 anchor" offer={{ title: "Build", price: "$550", action: { label: "Book", href: "#c2" } }} steps={[{ title: "Build", detail: "3 weeks" }]} />
      <OfferPath id="offer-site-visit__2" title="Offer 5 anchor" offer={{ title: "Audit", price: "$600", action: { label: "Book", href: "#c3" } }} steps={[{ title: "Audit", detail: "1 week" }]} />
      <OfferPath title="Offer 6" offer={{ title: "Site visit 2", price: "$550", action: { label: "Book", href: "#c" } }} steps={[{ title: "Build", detail: "3 weeks" }]} />
      <OfferPath id="offer" title="Offer 7" offer={{ title: "Site visit", price: "$650", action: { label: "Book", href: "#d" } }} steps={[{ title: "Close", detail: "1 week" }]} />
      <OfferPath id="garden" title="Offer 8" offer={{ title: "Site visit", price: "$350", action: { label: "Book", href: "#e" } }} steps={[{ title: "Plant", detail: "2 weeks" }]} />
      <OfferPath title="Offer 9" offer={{ title: "", price: "$100", action: { label: "Book", href: "#f" } }} steps={[{ title: "Next" }]} />
      <OfferPath title="Offer 10" offer={{ title: "!!!", price: "$200", action: { label: "Book", href: "#g" } }} steps={[{ title: "Next" }]} />
    </div>
    <div id="fb-align">
      <FeaturesBento
        title="Tablet alignment"
        items={[
          { title: "Lead photo tile", size: "large", href: "#lead", image: { src: svgImg, alt: "Sample", width: 800, height: 600 } },
          { label: "Metric", title: "192 kHz", tone: "accent" },
          { title: "Tall portrait", size: "tall", image: { src: portraitImg, alt: "Portrait", width: 600, height: 900 } },
          { title: "Wide tile", text: "Serviceable switches.", size: "wide" },
          { label: "Battery", title: "19 hr", tone: "outline" },
        ]}
      />
    </div>
    <div id="fb-even-four">
      <FeaturesBento
        title="Tablet four-tile even run"
        items={[
          { title: "Lead photo", size: "large", image: { src: svgImg, alt: "Sample", width: 800, height: 600 } },
          { title: "First tall", size: "tall", image: { src: portraitImg, alt: "Portrait 1", width: 600, height: 900 } },
          { label: "Metric A", title: "24 hr" },
          { label: "Metric B", title: "98%" },
          { title: "Second tall", size: "tall", image: { src: portraitImg, alt: "Portrait 2", width: 600, height: 900 } },
          { title: "Wide closer", text: "Full width row.", size: "wide" },
        ]}
      />
    </div>
    <div id="fb-two-tall">
      <FeaturesBento
        title="Tablet adjacent tall run"
        items={[
          { title: "Lead photo", size: "large", image: { src: svgImg, alt: "Sample", width: 800, height: 600 } },
          { title: "First tall", size: "tall", image: { src: portraitImg, alt: "Portrait 1", width: 600, height: 900 } },
          { title: "Second tall", size: "tall", image: { src: portraitImg, alt: "Portrait 2", width: 600, height: 900 } },
          { label: "Metric", title: "98%" },
          { title: "Wide closer", text: "Full width row.", size: "wide" },
        ]}
      />
    </div>
    <div id="fb-span">
      <FeaturesBento
        title="Tablet companion span"
        items={[
          { title: "Lead photo", size: "large", image: { src: svgImg, alt: "Sample", width: 800, height: 600 } },
          { title: "Tall plate", size: "tall", image: { src: portraitImg, alt: "Portrait", width: 600, height: 900 } },
          { label: "Admission", title: "Free" },
          { label: "Plates", title: "14,800" },
          { title: "Wide note", text: "Open daily.", size: "wide" },
        ]}
      />
    </div>
  </body>
</html>
`,
    );
    await writeFile(
      join(dir, "src/pages/stages.astro"),
      `---
import EditorialStage from "../components/examples/features-editorial.stage.astro";
import BentoStage from "../components/examples/features-bento.stage.astro";
---
<html lang="en">
  <head>
    <style>
      :root[data-theme="paper"] { --color-bg: #faf8f4; --color-text: #1b1f22; --color-surface: #efede8; --color-accent: #1f4f5f; --color-on-accent: #ffffff; --color-focus: #1f4f5f; }
      :root[data-theme="ink"] { --color-bg: #14161a; --color-text: #f3f1ec; --color-surface: #1e2128; --color-accent: #e0a96d; --color-on-accent: #14161a; --color-focus: #e0a96d; }
      :root[data-theme="grove"] { --color-bg: #f6f4ee; --color-text: #19241d; --color-surface: #e8e6dc; --color-accent: #2c523c; --color-on-accent: #ffffff; --color-focus: #2c523c; }
      :root[data-style="drafting-table"] { --font-display: Georgia, "Times New Roman", serif; --font-body: system-ui, sans-serif; }
    </style>
  </head>
  <body class="canvas" style="margin:0;padding:0">
    <main>
      <div id="calder"><EditorialStage /></div>
      <div id="northbank"><BentoStage /></div>
    </main>
  </body>
</html>
`,
    );
    await build({ root: dir, build: { inlineStylesheets: "always" }, logLevel: "silent" });

    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({ channel: "chrome", args: ["--disable-features=OverlayScrollbar"] });
    try {
      // 1. Core component behavioral assertions at 1440px, 820px, and 768px
      const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
      await page.goto(`file://${join(dir, "dist/index.html")}`, { waitUntil: "load" });
      const desktop = await page.evaluate(() => {
        const offers = [...document.querySelectorAll("#op-suite > section.offer-path")].map((sec) => {
          const ticket = sec.querySelector(".ticket");
          const heading = sec.querySelector(".offer-title");
          const lb = ticket?.getAttribute("aria-labelledby") ?? "";
          const label = ticket?.getAttribute("aria-label") ?? "";
          const resolved = lb ? document.getElementById(lb) : null;
          return {
            sectionId: sec.id,
            headingId: heading?.id ?? "",
            headingText: heading?.textContent ?? "",
            labelledby: lb,
            ariaLabel: label,
            resolvesToOwnHeading: lb ? resolved === heading : true,
            ticketPos: getComputedStyle(ticket).position,
          };
        });
        const allDomIds = [...document.querySelectorAll("#op-suite [id]")].map((el) => el.id);
        const anchorTags = Object.fromEntries(
          ["offer-site-visit", "offer-site-visit-2", "offer-site-visit__2", "offer", "garden"].map((id) => [
            id,
            document.getElementById(id)?.tagName ?? "",
          ]),
        );
        const photoTitleSize = parseFloat(getComputedStyle(document.querySelector("#fb-align .has-image .tile-title")).fontSize);
        const statTitleSize = parseFloat(getComputedStyle(document.querySelector("#fb-align .tone-accent .tile-title")).fontSize);
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          offers,
          allDomIds,
          uniqueDomIdCount: new Set(allDomIds).size,
          anchorTags,
          op1BoundaryInRouteCol: Boolean(document.querySelector("#op-suite > section.offer-path .route-col .boundary")),
          feUlRole: document.querySelector("#fe-dark ul.items")?.getAttribute("role"),
          fbUlRole: document.querySelector("#fb-align ul.grid")?.getAttribute("role"),
          photoTitleSize,
          statTitleSize,
        };
      });
      assert.equal(desktop.overflow, 0);
      assert.equal(desktop.uniqueDomIdCount, desktop.allDomIds.length, "OfferPath suite must emit zero duplicate DOM IDs");
      assert.equal(desktop.allDomIds.length, 5, "Only caller-supplied section IDs should exist in the OfferPath suite");
      for (const [id, tag] of Object.entries(desktop.anchorTags)) {
        assert.equal(tag, "SECTION", `Caller anchor #${id} must resolve to its <section>, not an earlier heading`);
      }
      for (const o of desktop.offers) {
        assert.equal(o.headingId, "", "OfferPath must not mint synthetic heading IDs that can collide or shadow anchors");
        assert.equal(o.ariaLabel, o.headingText, "Ticket aria-label must match offer title (or be absent when empty)");
        assert.notEqual(o.ticketPos, "sticky", "OfferPath ticket must stay in ordinary flow");
      }
      assert.equal(desktop.op1BoundaryInRouteCol, true);
      assert.equal(desktop.feUlRole, "list");
      assert.equal(desktop.fbUlRole, "list");
      assert.ok(desktop.statTitleSize > desktop.photoTitleSize);

      // 820px: long editorial eligibility label must wrap without collapsing title or overflowing
      await page.setViewportSize({ width: 820, height: 900 });
      const at820 = await page.evaluate(() => {
        const longRow = document.querySelectorAll("#fe-dark .item")[1];
        const titleRect = longRow.querySelector(".item-title").getBoundingClientRect();
        const labelRect = longRow.querySelector(".item-label").getBoundingClientRect();
        const arrowRect = longRow.querySelector(".item-arrow").getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          titleWidth: titleRect.width,
          labelWidth: labelRect.width,
          arrowRight: arrowRect.right,
        };
      });
      assert.equal(at820.overflow, 0, `820px long editorial label must not overflow (got ${at820.overflow}px)`);
      assert.ok(at820.titleWidth >= 180, `820px title column must not collapse (got ${at820.titleWidth}px)`);
      assert.ok(at820.arrowRight <= 820, `820px arrow must stay within viewport (right=${at820.arrowRight}px)`);

      // 768px: tablet Bento packing avoids empty holes on even runs (2-tile and 4-tile), adjacent talls, AND spans cleanly on bounded 3-tile runs
      await page.setViewportSize({ width: 768, height: 900 });
      const at768 = await page.evaluate(() => {
        const alignTiles = [...document.querySelectorAll("#fb-align .tile")].map((t) => t.getBoundingClientRect());
        const alignTallMedia = document.querySelector("#fb-align .size-tall .tile-media").getBoundingClientRect();
        const evenTiles = [...document.querySelectorAll("#fb-even-four .tile")].map((t) => t.getBoundingClientRect());
        const twoTallTiles = [...document.querySelectorAll("#fb-two-tall .tile")].map((t) => t.getBoundingClientRect());
        const spanTiles = [...document.querySelectorAll("#fb-span .tile")].map((t) => t.getBoundingClientRect());
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          defaultBottomDelta: Math.abs(alignTiles[1].bottom - alignTiles[2].bottom),
          tallMediaRatio: alignTallMedia.height / alignTallMedia.width,
          evenRow2Delta: Math.abs(evenTiles[1].bottom - evenTiles[2].bottom),
          evenRow3Delta: Math.abs(evenTiles[3].bottom - evenTiles[4].bottom),
          evenWideGap: evenTiles[5].top - Math.max(evenTiles[3].bottom, evenTiles[4].bottom),
          twoTallBottomDelta: Math.abs(twoTallTiles[1].bottom - twoTallTiles[3].bottom),
          twoTallWideGap: twoTallTiles[4].top - Math.max(twoTallTiles[1].bottom, twoTallTiles[3].bottom),
          spanBottomDelta: Math.abs(spanTiles[1].bottom - spanTiles[3].bottom),
        };
      });
      assert.equal(at768.overflow, 0);
      assert.ok(at768.defaultBottomDelta <= 2, `768px default & tall tile bottoms must align without a gap (delta=${at768.defaultBottomDelta}px)`);
      assert.ok(at768.tallMediaRatio > 1.1, `768px tall portrait media must stay portrait (h/w=${at768.tallMediaRatio})`);
      assert.ok(at768.evenRow2Delta <= 2 && at768.evenRow3Delta <= 2 && at768.evenWideGap <= 20, `768px large->tall->default->default->tall->wide must pack with 0 holes (row2=${at768.evenRow2Delta}, row3=${at768.evenRow3Delta}, wideGap=${at768.evenWideGap})`);
      assert.ok(at768.twoTallBottomDelta <= 2 && at768.twoTallWideGap <= 20, `768px large->tall->tall->default->wide must absorb only one span with 0 holes (delta=${at768.twoTallBottomDelta}, wideGap=${at768.twoTallWideGap})`);
      assert.ok(at768.spanBottomDelta <= 2, `768px bounded 3-tile tall run must span cleanly (delta=${at768.spanBottomDelta}px)`);
      await page.close();

      // 2. Rendered stage contracts (Calder headings + Northbank focus, photo hit-test, wordmark overflow, SVG fallback alt)
      const stagePage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await stagePage.goto(`file://${join(dir, "dist/stages/index.html")}`, { waitUntil: "load" });

      const calderCheck = await stagePage.evaluate(() => ({
        groupHeadingTags: [...document.querySelectorAll("#calder .group-name")].map((el) => el.tagName),
        sectionLandmarks: document.querySelectorAll("#calder .directory section").length,
      }));
      assert.deepEqual(calderCheck.groupHeadingTags, ["H2", "H2", "H2", "H2"]);
      assert.equal(calderCheck.sectionLandmarks, 0);

      // SVG fallback alt text must be empty when hosted map has no entries
      const fallbackAlts = await stagePage.evaluate(() =>
        [...document.querySelectorAll("#northbank .tile-media img")].map((img) => ({
          srcPrefix: img.getAttribute("src")?.slice(0, 18),
          alt: img.getAttribute("alt"),
        })),
      );
      assert.equal(fallbackAlts.length, 2);
      for (const img of fallbackAlts) {
        assert.equal(img.srcPrefix, "data:image/svg+xml");
        assert.equal(img.alt, "", "Decorative SVG fallback must not retain photo-specific alt text");
      }

      // Desktop hit-testing on exposed wheel photo must reach the /wheels link
      const wheelHit = await stagePage.evaluate(() => {
        const tile = document.querySelector("#northbank .tile.size-large");
        tile.scrollIntoView({ block: "center" });
        const rect = tile.getBoundingClientRect();
        // Top-right exposed photo area outside the bottom-left caption box
        const hit = document.elementFromPoint(rect.right - 30, rect.top + 30);
        return {
          hitTag: hit?.tagName,
          hitHref: hit?.closest("a")?.getAttribute("href"),
          accentColor: getComputedStyle(tile).color,
          accentTextColor: getComputedStyle(tile.querySelector(".tile-text")).color,
        };
      });
      assert.equal(wheelHit.hitHref, "/wheels", `Clicking exposed wheel photo must hit /wheels link (hit=${wheelHit.hitTag})`);
      assert.equal(wheelHit.accentTextColor, wheelHit.accentColor, "Northbank accent tile text must use full ink contrast");

      // Focus ring visibility across Default, Paper, Ink, Grove + wordmark overflow across 1440px and 320px (including Drafting Table)
      for (const mode of [
        { attr: null, val: null, name: "default" },
        { attr: "data-theme", val: "paper", name: "paper" },
        { attr: "data-theme", val: "ink", name: "ink" },
        { attr: "data-theme", val: "grove", name: "grove" },
        { attr: "data-style", val: "drafting-table", name: "drafting-table" },
      ]) {
        await stagePage.setViewportSize({ width: 1440, height: 900 });
        await stagePage.evaluate(({ attr, val }) => {
          document.documentElement.removeAttribute("data-theme");
          document.documentElement.removeAttribute("data-style");
          if (attr && val) document.documentElement.setAttribute(attr, val);
        }, mode);
        // Trigger real keyboard focus-visible on the wheel link
        const wheelLink = stagePage.locator('#northbank .tile.size-large a[href="/wheels"]');
        await stagePage.locator('#northbank .mark').focus();
        await stagePage.keyboard.press("Tab");
        assert.equal(await wheelLink.evaluate((el) => document.activeElement === el), true, `${mode.name}: Tab from wordmark should focus wheel link`);
        const focusAudit = await stagePage.evaluate(() => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          const toRgb = (css) => {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = css;
            ctx.fillRect(0, 0, 1, 1);
            return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
          };
          const lum = ([r, g, b]) =>
            [r, g, b]
              .map((v) => {
                const s = v / 255;
                return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
              })
              .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
          const ratio = (a, b) => {
            const [l1, l2] = [lum(toRgb(a)), lum(toRgb(b))].sort((x, y) => y - x);
            return (l1 + 0.05) / (l2 + 0.05);
          };
          const tile = document.querySelector("#northbank .tile.size-large");
          const link = tile.querySelector("a");
          const after = getComputedStyle(link, "::after");
          const tileBg = getComputedStyle(tile).backgroundColor;
          const mediaPos = getComputedStyle(tile.querySelector(".tile-media")).position;
          const bodyPad = parseFloat(getComputedStyle(tile.querySelector(".tile-body")).paddingLeft);
          const figureTiles = [...document.querySelectorAll("#northbank .figure")].map((f) => {
            const title = f.querySelector(".tile-title");
            return {
              text: title.textContent?.trim(),
              fontSize: parseFloat(getComputedStyle(title).fontSize),
              clippedX: title.scrollWidth - title.clientWidth,
            };
          });
          const figureSize = figureTiles[0]?.fontSize ?? 0;
          const largeTitleSize = parseFloat(getComputedStyle(tile.querySelector(".tile-title")).fontSize);
          const brokenWords = [];
          for (const el of document.querySelectorAll("#calder :is(h1, h2, h3, .title, .flagship-title), #northbank :is(h2, h3, .mark, .title, .tile-title)")) {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
              const text = node.textContent ?? "";
              for (const m of text.matchAll(/[A-Za-z0-9'\u2019]+/g)) {
                const range = document.createRange();
                range.setStart(node, m.index);
                range.setEnd(node, m.index + m[0].length);
                const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
                const lines = new Set(rects.map((r) => Math.round(r.top / 4)));
                if (lines.size > 1) brokenWords.push(m[0]);
              }
            }
          }
          const smallMastLinks = [...document.querySelectorAll("#calder .mast a, #northbank .mast a")].filter((a) => {
            const r = a.getBoundingClientRect();
            return r.width < 44 || r.height < 44;
          }).length;
          return {
            overflow1440: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            tileBg,
            outlineColor: after.outlineColor,
            outlineStyle: after.outlineStyle,
            focusContrast: ratio(after.outlineColor, tileBg),
            mediaPos,
            bodyPad,
            figureTiles,
            figureSize,
            largeTitleSize,
            brokenWords,
            smallMastLinks,
          };
        });
        assert.equal(focusAudit.overflow1440, 0, `${mode.name} at 1440px must not overflow`);
        assert.equal(focusAudit.outlineStyle, "solid", `${mode.name}: wheel link must show solid focus-visible outline`);
        assert.ok(focusAudit.focusContrast >= 3, `${mode.name}: focus outline contrast (${focusAudit.focusContrast.toFixed(2)}:1) must be >= 3:1 against accent fill`);
        assert.equal(focusAudit.mediaPos, "absolute", `${mode.name} at 1440px: Northbank photo media must stay full-bleed absolute behind caption`);
        assert.ok(focusAudit.bodyPad >= 16, `${mode.name} at 1440px: Northbank photo caption must retain interior padding (got ${focusAudit.bodyPad}px)`);
        for (const ft of focusAudit.figureTiles) {
          assert.ok(ft.clippedX <= 1, `${mode.name}: figure "${ft.text}" must not clip horizontally inside its tile (overflow=${ft.clippedX}px)`);
        }
        if (mode.name === "default") {
          assert.ok(focusAudit.figureSize >= 120, `Stock Northbank numeric figure must stay oversized at 1440px (got ${focusAudit.figureSize}px)`);
          assert.ok(focusAudit.largeTitleSize >= 50, `Stock Northbank large tile title must stay at display scale at 1440px (got ${focusAudit.largeTitleSize}px)`);
        }
        assert.deepEqual(focusAudit.brokenWords, [], `${mode.name} at 1440px must not split words mid-word in stage headings`);
        assert.equal(focusAudit.smallMastLinks, 0, `${mode.name} at 1440px: all stage masthead links must meet 44px minimum target size`);

        await stagePage.setViewportSize({ width: 320, height: 700 });
        const mobileAudit = await stagePage.evaluate(() => ({
          overflow320: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          smallMastLinks320: [...document.querySelectorAll("#calder .mast a, #northbank .mast a")].filter((a) => {
            const r = a.getBoundingClientRect();
            return r.width < 44 || r.height < 44;
          }).length,
        }));
        assert.equal(mobileAudit.overflow320, 0, `${mode.name} at 320px must not overflow (got ${mobileAudit.overflow320}px)`);
        assert.equal(mobileAudit.smallMastLinks320, 0, `${mode.name} at 320px: all stage masthead links must meet 44px minimum target size`);
      }
      await stagePage.close();
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Wave H: HeaderEditorial marks the current section beyond color and fits a five-link folio; HeaderMinimal ends on the rail without an action", async () => {
  const editorial = extractStyleBlock(await readFile(join(ROOT, "src/components/blocks/HeaderEditorial.astro"), "utf8"));
  const current = rulesMatching(editorial, /^nav a\[aria-current="page"\]$/);
  assert.equal(current.length, 1, "expected one current-link rule");
  assert.match(current[0].body, /text-decoration:\s*underline/, "the current section must not rest on color alone");
  const folio = rulesMatching(editorial, /^\.edition \.folio$/).filter(({ body }) => /grid-template-columns/.test(body));
  assert.ok(folio.length > 0, "expected the desktop folio grid");
  assert.ok(folio.some(({ body }) => /fit-content\(/.test(body)), "the wide folio's links take the width they need");
  for (const { body } of folio) assert.doesNotMatch(body, /1\.75fr/, "fixed fractional thirds wrap a five-link folio onto two rows");

  const minimal = extractStyleBlock(await readFile(join(ROOT, "src/components/blocks/HeaderMinimal.astro"), "utf8"));
  const rows = rulesMatching(minimal, /^\.row$/).filter(({ body }) => /grid-template-columns/.test(body));
  assert.ok(rows.length > 0, "expected the wide row grid");
  for (const { body } of rows) {
    assert.doesNotMatch(body, /minmax\(0,\s*1fr\)\s+auto\s+auto/, "a fixed empty action track leaves the links short of the rail");
  }
  assert.ok(rows.some(({ body }) => /grid-auto-flow:\s*column/.test(body)), "links and action follow the name as auto columns");
});

test("Wave H: rendered HeaderEditorial folio keeps a five-link row on one line, never squeezes the issue line to nothing and reserves no issue column without one, LTR and RTL", async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-editorial-folio-test-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await copyFile(join(ROOT, "src/components/blocks/HeaderEditorial.astro"), join(dir, "src/components/blocks/HeaderEditorial.astro"));
    await copyFile(join(ROOT, "src/components/ui/Button.astro"), join(dir, "src/components/ui/Button.astro"));
    await copyFile(join(ROOT, "src/components/ui/NavDrawer.astro"), join(dir, "src/components/ui/NavDrawer.astro"));
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import HeaderEditorial from "../components/blocks/HeaderEditorial.astro";
const standard = ["Essays", "Fiction", "Poetry", "Interviews", "Archive"].map((label) => ({ label, href: "/" + label.toLowerCase() }));
const long = ["Long-form essays", "Short fiction", "Poetry and translation", "Interviews with editors", "The complete archive"].map((label, i) => ({ label, href: "/s" + i }));
---
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /></head>
<body style="margin:0">
  ${["ltr", "rtl"].map((d) => `<div dir="${d}">
    <section data-case="standard-${d}"><HeaderEditorial layout="edition" brand="The Harbour Review" meta="Issue 42 · Autumn 2026" links={standard} action={{ label: "Subscribe", href: "/subscribe" }} menuId="s-${d}" /></section>
    <section data-case="long-${d}"><HeaderEditorial layout="edition" brand="The Harbour Review" meta="Issue 42 · Autumn 2026" links={long} action={{ label: "Sign up for our weekly newsletter", href: "/subscribe" }} menuId="l-${d}" /></section>
    <section data-case="nometa-${d}"><HeaderEditorial layout="edition" brand="The Harbour Review" links={long} action={{ label: "Sign up for our weekly newsletter", href: "/subscribe" }} menuId="n-${d}" /></section>
  </div>`).join("\n")}
</body></html>
`,
    );
    await build({ root: dir, build: { inlineStylesheets: "always" }, logLevel: "silent" });

    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      for (const [label, width, scale] of [["740", 740, 1], ["820", 820, 1], ["900", 900, 1], ["1440", 1440, 1], ["1700@200%", 1700, 2]]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.goto(`file://${join(dir, "dist/index.html")}`, { waitUntil: "load" });
        if (scale !== 1) await page.addStyleTag({ content: `html { font-size: ${scale * 100}% !important; }` });
        await page.waitForTimeout(50);
        const cases = await page.evaluate(() => [...document.querySelectorAll("section[data-case]")].map((section) => {
          const folio = section.querySelector(".folio");
          const meta = section.querySelector(".edition-meta");
          const box = folio.getBoundingClientRect();
          const tracks = getComputedStyle(folio).gridTemplateColumns.split(" ").map(parseFloat);
          const wide = getComputedStyle(section.querySelector(".directory")).display !== "none";
          const spill = Math.max(0, ...[...folio.children]
            .filter((child) => getComputedStyle(child).display !== "none")
            .map((child) => { const r = child.getBoundingClientRect(); return Math.max(r.right - box.right, box.left - r.left); }));
          if (!meta) return { name: section.dataset.case, folioHeight: box.height, middleTrack: tracks[1], spill, wide };
          const metaBox = meta.getBoundingClientRect();
          const em = parseFloat(getComputedStyle(meta).fontSize);
          return { name: section.dataset.case, folioHeight: box.height, issueWidth: metaBox.width, issueEms: metaBox.width / em, spill, wide: wide && getComputedStyle(meta).gridRowStart === "1" };
        }));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.equal(overflow, 0, `${label}: the page must not scroll sideways`);
        for (const c of cases) {
          assert.ok(c.wide, `${label} ${c.name}: expected the desktop folio`);
          assert.ok(c.spill < 1, `${label} ${c.name}: folio children must stay inside the folio (spill ${c.spill}px)`);
          if (c.name.startsWith("nometa")) {
            // An empty middle column may only hold leftover space once everything fits on one row; while the links wrap, it must hold none.
            if (c.folioHeight >= 60) assert.ok(c.middleTrack < 1, `${label} ${c.name}: without an issue line the links wrap, so the folio must reserve no middle column, got ${Math.round(c.middleTrack)}px`);
            continue;
          }
          assert.ok(c.issueEms >= 9.5, `${label} ${c.name}: the issue line must keep a readable column, got ${Math.round(c.issueWidth)}px (${c.issueEms.toFixed(1)}em)`);
          if (c.name.startsWith("standard") && scale === 1) assert.ok(c.folioHeight < 60, `${label} ${c.name}: a five-link folio stays on one row, got ${Math.round(c.folioHeight)}px`);
        }
        await page.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Wave 4a (SBO-118/119/120): HeroTypographic, HeroFittedName and HeroQuote repairs and their stages", async () => {
  const read = (path) => readFile(join(ROOT, path), "utf8");
  const ht = extractStyleBlock(await read("src/components/blocks/HeroTypographic.astro"));
  const fn = await read("src/components/blocks/HeroFittedName.astro");
  const fnCss = extractStyleBlock(fn);
  const hq = await read("src/components/blocks/HeroQuote.astro");
  const hqCss = extractStyleBlock(hq);

  // C7: both titles' floors are bounded by the column, so 200% text can't hold a word wider than it.
  for (const selector of [/^\.title$/, /^\.layout-poster \.title$/]) {
    const [rule] = rulesMatching(ht, selector).filter(({ body }) => /font-size/.test(body));
    assert.match(rule.body, /font-size:\s*clamp\(min\(\d[\d.]*rem,\s*\d+cqi\),/, `${rule.selector} needs a column-bounded floor`);
  }

  // C1: the filled primary task is inset, and that rule comes after every rule that zeroes a cell's start padding.
  const primaryAt = fnCss.lastIndexOf(".hero-fitted-name.dock-ruled li.primary a");
  assert.ok(primaryAt > 0, "the ruled dock insets its primary task");
  assert.ok(primaryAt > fnCss.lastIndexOf("padding-inline-start: 0"), "the primary inset must follow the first-in-row rules");
  assert.match(rulesMatching(fnCss, /li\.primary a$/).map(({ body }) => body).join(""), /padding-inline:\s*1\.1rem/);
  // C2: mixed case (transform none) gets descender room under each fitted block; uppercase stays as it was.
  assert.match(fnCss, /@container style\(--hero-name-transform: none\)\s*\{\s*\.fit-text\s*\{\s*--_clear:\s*0\.17;/);
  assert.match(rulesMatching(fnCss, /^\.fit-text$/).map(({ body }) => body).join(""), /--_clear:\s*0;[\s\S]*padding-block-end:\s*calc\(var\(--_clear\) \* 1em\)/);
  // C3: fit=each lines share a height budget unless the site sets --hero-name-max; lockup keeps no default cap.
  const eachCap = rulesMatching(fnCss, /^\.fit-each \.fit-text$/).map(({ body }) => body).join("");
  assert.match(eachCap, /--_max:\s*var\(--hero-name-max,\s*calc\(60svh \/ /);
  // The leading hook may be a length, a percentage or normal; the cap reads it through a registered <number>
  // (anything else becomes 0.8) set on .line, whose size doesn't depend on it, so an em leading can't form a cycle.
  assert.match(fnCss, /@property --_leading\s*\{\s*syntax:\s*"<number>";\s*inherits:\s*true;\s*initial-value:\s*0\.8;/);
  assert.match(rulesMatching(fnCss, /^\.line$/).map(({ body }) => body).join(""), /--_leading:\s*var\(--hero-name-leading, 0\.8\)/);
  assert.doesNotMatch(eachCap, /--hero-name-leading/, "the default cap must not do arithmetic with --hero-name-leading");
  assert.match(rulesMatching(fnCss, /^\.fit-text$/).map(({ body }) => body).join(""), /--_max:\s*var\(--hero-name-max,\s*10000px\)/);

  // A custom property set from itself on one element is a cycle that empties it (HeroFittedName's focus ring did).
  for (const [file, css] of [["HeroTypographic", ht], ["HeroFittedName", fnCss], ["HeroQuote", hqCss]]) {
    for (const [, prop, value] of css.matchAll(/^\s*(--[\w-]+)\s*:([^;]*);/gm)) {
      assert.ok(!new RegExp(`var\\(\\s*${prop}\\s*[,)]`).test(value), `${file}: ${prop} must not read itself`);
    }
  }
  assert.match(fnCss, /\.rail,\s*\.notice\s*\{\s*--color-focus:\s*var\(--_focus\);/);

  // C5: the caption link's negative margins hand back only its padding, so a wrapped title pushes the facts down.
  const cite = rulesMatching(hqCss, /^\.cite a$/)[0].body;
  assert.match(cite, /padding-block:\s*max\(0px,[^;]*44px[^;]*\);/, "the padding grows the target to 44px");
  assert.match(cite, /margin-block:\s*min\(0px,[^;]*44px[^;]*\);/, "equal negative margins hand only the padding back");
  assert.doesNotMatch(cite, /min-block-size/, "a min-block-size box would let wrapped lines overflow the negative margins again");
  assert.doesNotMatch(cite, /position:\s*relative/, "the padded link must not paint over, and take taps from, the caption text after it");

  // Stages: Lectures is labelled a local edit and renders inside the gallery's content column; Mawby uses the
  // installed block through documented hooks only; Tidewater's quote shares the header's content rail.
  const lectures = await read("src/components/examples/hero-typographic.stage.astro");
  assert.match(lectures, /Customized local edit of installed <code>HeroTypographic(?:<wbr \/>)?\.astro<\/code>/);
  assert.doesNotMatch(lectures, /<main[\s>]/);
  assert.match(lectures, /defaultLook && \(/);
  const mawby = await read("src/components/examples/hero-fitted-name.stage.astro");
  assert.match(mawby, /import HeroFittedName from "\.\.\/blocks\/HeroFittedName\.astro"/);
  assert.match(mawby, /Installed <code>HeroFittedName\.astro<\/code>, unedited/);
  assert.doesNotMatch(mawby, /:global\(\.(?!ab-)/, "the Mawby stage must not reach into the block's internal classes");
  const tidewater = await read("src/components/examples/hero-quote.stage.astro");
  assert.match(tidewater, /--hero-quote-rail: var\(--width-content, 72rem\)/);

  const dir = await realpath(await mkdtemp(join(tmpdir(), "ab-wave4a-")));
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/pages"), { recursive: true });
    for (const f of ["HeroFittedName.astro", "HeroQuote.astro"]) {
      await copyFile(join(ROOT, "src/components/blocks", f), join(dir, "src/components/blocks", f));
    }
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import HeroFittedName from "../components/blocks/HeroFittedName.astro";
import HeroQuote from "../components/blocks/HeroQuote.astro";
---
<html lang="en"><body>
<div id="fn"><HeroFittedName name="Gypsy Quay" lines={["Gypsy", "Quay"]} tasks={[{ label: "Book", href: "/book", primary: true }, { label: "Menu", href: "/menu" }]} /></div>
<div id="hq"><HeroQuote quote={{ text: "We kept the light on.", by: "A keeper" }} source={{ lead: "Her interview:", label: "Forty winters on the rock", href: "/interviews/forty-winters", meta: "1971 · 31 minutes" }} title="Lighthouse" details={[{ title: "Listen in the archive", href: "https://example.org", target: "_blank" }, { title: "Visit", href: "/visit" }]} /></div>
</body></html>
`,
    );
    await build({ root: dir, logLevel: "silent" });
    const html = await readFile(join(dir, "dist/index.html"), "utf8");
    assert.match(html, /style="--_lines: 2"/, "each fitted name tells the cap how many lines share it");
    assert.match(html, /<figcaption class="cite"[^>]*>[\s\S]*<a href="\/interviews\/forty-winters"[^>]*>“Forty winters on the rock”<\/a> · 1971 · 31 minutes/, "the source link renders in the caption with its facts after it");
    // The external arrow is bound to the title's last word by a no-break space, never by breakable whitespace.
    assert.match(html, /Listen in the archive<span aria-hidden="true"[^>]*>(?:\u00a0|&nbsp;|&#160;)↗<\/span>/);
    assert.match(html, /<a href="\/visit"[^>]*><span[^>]*>Visit<\/span><\/a>/, "an internal link has no arrow and no stray space");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Wave 5 (SBO-125): dialog heights, Any placeholder, compare-tray table region, list section padding, location name target and schedule sticky gap", async () => {
  const read = (path) => readFile(join(ROOT, path), "utf8");
  const body = (css, selector) => rulesMatching(css, selector).map(({ body }) => body).join("");

  // R1: a short dialog panel is as tall as its content, not stretched to its max-height.
  for (const file of ["DetailDialog", "FilterCollection", "CompareTray"]) {
    const css = extractStyleBlock(await read(`src/components/blocks/${file}.astro`));
    assert.match(css, /max-height:\s*min\(85svh,\s*42rem\);\s*height:\s*fit-content;/, `${file}: panel height fits its content`);
  }

  // R2: an empty combobox reads "Any region", not "All region".
  const fc = await read("src/components/blocks/FilterCollection.astro");
  assert.match(fc, /placeholder=\{filter\.placeholder \?\? `Any \$\{filter\.label\.toLowerCase\(\)\}`\}/);
  assert.doesNotMatch(fc, /`All \$\{filter\.label/);

  // R3: table cells wrap at whole words, and the wide table is a labelled, focusable scroll region with an edge cue.
  const ct = await read("src/components/blocks/CompareTray.astro");
  const ctCss = extractStyleBlock(ct);
  assert.match(ct, /<div class="ct-table-wrap" role="region" tabindex="0" aria-label=\{dialogTitle\}>/);
  assert.match(body(ctCss, /^\.ct-table :global\(th\),\s*\.ct-table :global\(td\)$/), /overflow-wrap:\s*break-word/);
  const wrap = body(ctCss, /^\.ct-table-wrap$/);
  assert.match(wrap, /overflow-x:\s*auto/);
  assert.match(wrap, /no-repeat local,[\s\S]*no-repeat scroll/, "the edge shadow scrolls away only when the table ends");
  assert.match(body(ctCss, /^\.ct-table-wrap:focus-visible$/), /outline:\s*2px solid var\(--color-focus, #1f4f5f\)/);

  // R4: the lists carry their own section padding; the heroes that compose them opt out on their wrapper.
  const pad = (name) => new RegExp(`padding-block:\\s*var\\(${name},\\s*calc\\(var\\(--section-gap, clamp\\(3rem, 8vw, 7rem\\)\\) / 2\\)\\)`);
  assert.match(body(extractStyleBlock(await read("src/components/blocks/ContentsList.astro")), /^\.contents-list$/), pad("--sec-contents-pad"));
  assert.match(body(extractStyleBlock(await read("src/components/blocks/IndexRegister.astro")), /^\.index-register$/), pad("--sec-register-pad"));
  assert.match(body(extractStyleBlock(await read("src/components/blocks/HeroContents.astro")), /^\.contents$/), /--sec-contents-pad:\s*0/);
  assert.match(body(extractStyleBlock(await read("src/components/blocks/HeroRegister.astro")), /^\.register$/), /--sec-register-pad:\s*0/);

  // R6: a linked location name gets a hit area at least 44px each way from a pseudo-element, so the heading's line box doesn't move.
  const lv = extractStyleBlock(await read("src/components/blocks/LocationsVisit.astro"));
  assert.match(body(lv, /^\.name a$/), /position:\s*relative/);
  const hit = body(lv, /^\.name a::before$/);
  assert.match(hit, /position:\s*absolute/);
  assert.match(hit, /inset-block:\s*min\(0px,\s*calc\(\(100% - 44px\) \/ 2\)\)/);
  assert.match(hit, /inset-inline:\s*min\(0px,\s*calc\(\(100% - 44px\) \/ 2\)\)/, "a short name such as HQ needs 44px of width too");
  assert.doesNotMatch(body(lv, /^\.name a$/), /padding|min-block-size/, "growing the link itself shifts the address under it");

  // R5: the sticky day bar reserves one line per row and the day heads start right under it.
  const sc = extractStyleBlock(await read("src/components/blocks/Schedule.astro"));
  assert.match(sc, /--_day-row-limit:\s*max\(44px,\s*calc\(1\.4 \* var\(--_day-type\) \+ 2 \* var\(--_day-padding\)\)\)/);
  assert.match(sc, /--_below-bar:\s*calc\(var\(--_sticky-top\) \+ var\(--_day-bar-limit\)\);/);

  // Usage examples carry no real places or duplicated figures.
  const fcExample = await read("src/components/examples/filter-collection.astro");
  assert.doesNotMatch(fcExample, /Chautauqua|Nederland|Boulder|Flagstaff|Bluebell|\d+ E \d+(st|nd|rd|th) St/);
  const ctExample = await read("src/components/examples/compare-tray.astro");
  for (const [, subtitle] of ctExample.matchAll(/subtitle:\s*"([^"]*)"/g)) {
    assert.doesNotMatch(subtitle, /\$/, "the price is a column; the subtitle must not repeat it");
  }
});

test("Wave 5 (SBO-125): stages are labelled, honest about media and portable to the hosted gallery", async () => {
  const read = (path) => readFile(join(ROOT, path), "utf8");
  const manifest = JSON.parse(await read("gallery-media.json"));
  const approved = new Map(manifest.assets.map((asset) => [asset.path, asset]));
  const customized = { "filter-collection": "FilterCollection", "detail-dialog": "DetailDialog", "compare-tray": "CompareTray", schedule: "Schedule" };
  const stock = { "locations-visit": "LocationsVisit", "steps-numbered": "StepsNumbered", facts: "Facts", article: "Article", "index-register": "IndexRegister", timeline: "Timeline" };
  for (const [name, block] of Object.entries({ ...customized, ...stock })) {
    const path = `src/components/examples/${name}.stage.astro`;
    const source = await read(path);
    assert.ok(Buffer.byteLength(source) < 128 * 1024, `${path} must stay under the gallery sync cap`);
    assert.match(source, new RegExp(`^---\\n// Preview stage for ${block}:`), `${path} says what it ports`);
    assert.doesNotMatch(source, /Placeholder/, `${path} is still a placeholder`);
    assert.doesNotMatch(source, /<main[\s>]/, `${path} renders inside the canvas's <main>`);
    assert.doesNotMatch(source, /href=["'{`]*\/study\//, `${path} links to a private study route`);
    // Captions earn their place (SBO-81): provenance lives in gallery-media.json, not in visitor-facing disclaimers.
    assert.doesNotMatch(source, /generated for this study|not a photograph|illustrative stock|not the business shown|Visualisation of/i, `${path} carries a meta disclaimer`);
    if (customized[name]) {
      assert.match(source, new RegExp(`Customized local edit of installed <code>${block}(?:<wbr />)?\\.astro</code>`), `${path} is labelled a local edit`);
    } else {
      assert.match(source, new RegExp(`import ${block} from "\\.\\./blocks/${block}\\.astro"`), `${path} shows the installed block`);
      assert.doesNotMatch(source, /Customized local edit/, `${path} is stock`);
    }
    // Every raster a stage shows is in the media manifest and approved for the public gallery, and goes through the
    // hosted media resolver so an unmapped image is left out instead of breaking.
    const rasters = [...source.matchAll(/["'`](\/gallery\/[^"'`]+\.(?:jpe?g|png|webp))["'`]/g)].map(([, raster]) => raster);
    for (const raster of rasters) assert.equal(approved.get(raster)?.approvedUse, "public-gallery", `${path} uses ${raster} without public approval`);
    if (rasters.length) assert.match(source, /gallery-media-urls\.json/, `${path} resolves its rasters through the hosted media map`);
  }
});

// SBO-209: Site Boulder's hosted build lowers :dir(rtl) to a :lang() list for browsers before Chrome 120, so a dir="rtl"
// ticket in English text kept its notches on the left while its stub moved right. The notches must not depend on any
// direction selector, as written or as that build ships it. scripts/cut-edges-probe.mjs proves the pixels in Chromium and
// WebKit; this guards the shipped source and its lowered form.
test("cut-edges positions its notches without a direction selector, as written and as the hosted build lowers it", async () => {
  const { browserslistToTargets, transform } = await import("lightningcss");
  const css = await readFile(join(ROOT, "src/styles/techniques/cut-edges.css"), "utf8");
  const lowered = transform({
    filename: "cut-edges.css",
    code: Buffer.from(css),
    minify: true,
    targets: browserslistToTargets(["chrome 107", "edge 107", "firefox 104", "safari 16"]),
  }).code.toString();
  const directionSelector = /:dir\(|:lang\(|\[dir\b/;
  for (const [label, source] of [["as written", css.replace(/\/\*[\s\S]*?\*\//g, "")], ["lowered", lowered]]) {
    assert.doesNotMatch(source, directionSelector, `cut-edges.css ${label} must not select on direction`);
  }
  // The notch circles are placed from a content box shrunk onto the notch line by logical padding, and the line stays
  // one radius inside the far edge, so a notch is whole and a stub never fills its ticket. Their union is subtracted from a full layer, which only works if the lowered build keeps the
  // prefixed composite.
  const pseudo = rulesMatching(css, /^\.cut::before,\s*\.cut::after$/).filter(({ body }) => /mask:/.test(body));
  assert.equal(pseudo.length, 1, "expected one masked .cut::before, .cut::after rule");
  assert.match(rulesMatching(css, /^\.cut$/)[0].body, /--_x:\s*max\(0px,\s*min\(var\(--notch-x,[^;]*\),\s*100% - var\(--_r\)\)\)/);
  // The ticket's stub track asks for the requested distance, not --_x, whose percentage collapses a shrink-wrapped
  // ticket, and the stub keeps min-inline-size: 0, so its text never widens an auto column it sits in.
  assert.match(rulesMatching(css, /^\.cut\.ticket$/)[0].body, /grid-template-columns:\s*minmax\(0,\s*var\(--notch-x,[^;]*\)\)\s+minmax\(min\(var\(--_r\),\s*100%\),\s*1fr\)/);
  assert.match(rulesMatching(css, /^\.cut-stub$/)[0].body, /min-inline-size:\s*0\s*;/);
  assert.match(pseudo[0].body, /padding-inline:\s*var\(--_x\)\s+calc\(100% - var\(--_x\)\)/);
  assert.match(lowered, /padding-inline:var\(--_x\) ?calc\(100% - var\(--_x\)\)/, "the lowered build must keep logical padding");
  assert.match(lowered, /-webkit-mask-composite:source-out,\s?source-over/, "the lowered build must keep the notch cut-out for WebKit");
  // The tear line is a pseudo-element that stops at the notches' rims, not a stub border running through the holes,
  // and it is centred on the stub's end by auto margins, with no arithmetic on --rule-weight, so keyword widths such
  // as thick stay centred. It is a border, not an outline scaled to half width, which smears an odd weight across two
  // device pixels.
  assert.doesNotMatch(rulesMatching(css, /^\.cut-stub$/)[0].body, /(?:^|[;\s])border[\w-]*\s*:/);
  const tear = rulesMatching(css, /^\.cut-stub::after$/)[0]?.body ?? "";
  assert.match(tear, /inset-block:\s*var\(--_r/);
  assert.match(tear, /inset-inline:\s*0\s+-100%\s*;/);
  assert.match(tear, /margin-inline:\s*auto\s*;/);
  assert.doesNotMatch(tear, /calc\([^)]*--rule-weight/);
  assert.match(tear, /border-inline-end:\s*var\(--rule-weight, 1px\) dashed/);
});

test("SBO-250: compiled StickyTray keeps keyboard focus unobscured and ChoiceRow wraps long aside copy without squeezing body", async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "ab-sbo250-")));
  try {
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await copyFile(join(ROOT, "src/components/ui/StickyTray.astro"), join(dir, "src/components/ui/StickyTray.astro"));
    await copyFile(join(ROOT, "src/components/ui/ChoiceRow.astro"), join(dir, "src/components/ui/ChoiceRow.astro"));
    await copyFile(join(ROOT, "src/styles/tokens.css"), join(dir, "src/tokens.css"));
    await writeFile(
      join(dir, "src/pages/index.astro"),
      `---
import "../tokens.css";
import StickyTray from "../components/ui/StickyTray.astro";
import ChoiceRow from "../components/ui/ChoiceRow.astro";
const rows = Array.from({ length: 40 }, (_, i) => i);
---
<html lang="en">
  <head><meta charset="utf-8" /><title>SBO-250</title></head>
  <body style="margin:0;padding:16px;font:16px/1.4 sans-serif;">
    <StickyTray label="Selection summary" tone="inverse">
      <div style="display:grid;gap:10px;">
        {rows.map((i) => (
          <ChoiceRow name="pick" value={\`item-\${i}\`}>
            <strong>Screening {i + 1}</strong> — Evening programme at The Regal
            <span slot="aside">{i === 0 ? "£8 per person, including booking fees and programme notes" : "£8"}</span>
          </ChoiceRow>
        ))}
      </div>
      <div slot="tray"><strong>0 selected</strong> · Pick a film to get started</div>
      <a slot="actions" href="#passes" style="color:inherit;font-weight:600;min-block-size:44px;display:inline-flex;align-items:center;">Continue</a>
    </StickyTray>
  </body>
</html>
`,
    );
    await build({ root: dir, logLevel: "silent", output: "static", vite: { logLevel: "silent" } });
    const html = await readFile(join(dir, "dist/index.html"), "utf8");
    const cssLinks = [...html.matchAll(/href="([^"]+\.css)"/g)].map(([, href]) => href.replace(/^\//, ""));
    const bundledCss = (await Promise.all(cssLinks.map((p) => readFile(join(dir, "dist", p), "utf8")))).join("\n");
    const inlined = html.replace(/<link[^>]+rel="stylesheet"[^>]*>/g, "") + `<style>${bundledCss}</style>`;

    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      for (const viewport of [
        { width: 390, height: 900 },
        { width: 375, height: 812 },
      ]) {
        const page = await browser.newPage({ viewport });
        await page.setContent(inlined);

        const layout = await page.evaluate(() => {
          const body = document.querySelector(".ab-choice-body").getBoundingClientRect();
          const overflowPx = Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
          return { bodyWidth: Math.round(body.width), overflowPx };
        });
        assert.equal(layout.overflowPx, 0, `ChoiceRow long aside must not overflow ${viewport.width}px viewport`);
        assert.ok(layout.bodyWidth >= 150, `ChoiceRow body squeezed too narrow at ${viewport.width}px: ${layout.bodyWidth}px`);

        for (let i = 0; i < 40; i++) {
          await page.keyboard.press("Tab");
          const check = await page.evaluate(() => {
            const active = document.activeElement;
            const row = active?.closest(".ab-choice");
            const tray = document.querySelector(".ab-tray");
            if (!row || !tray) return null;
            const rr = row.getBoundingClientRect();
            const tr = tray.getBoundingClientRect();
            return {
              value: active.getAttribute("value"),
              rowTop: Math.round(rr.top),
              rowBottom: Math.round(rr.bottom),
              trayTop: Math.round(tr.top),
              trayBottom: Math.round(tr.bottom),
            };
          });
          assert.ok(check, `expected focused ChoiceRow on Tab #${i + 1} (${viewport.width}x${viewport.height})`);
          assert.ok(
            check.rowBottom <= check.trayTop + 1,
            `Focused row ${check.value} (${check.rowTop}..${check.rowBottom}) obscured by StickyTray (${check.trayTop}..${check.trayBottom}) at ${viewport.width}x${viewport.height}`,
          );
        }
        await page.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
