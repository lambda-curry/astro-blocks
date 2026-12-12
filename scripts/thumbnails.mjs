// Capture the homepage card stills from the canvases the cards frame, as small WebP files, for every gallery theme.
// Usage: node scripts/thumbnails.mjs [--base http://localhost:4321] [--themes paper,ink] [--width 768] [--quality 0.8] [names...]
//        node scripts/thumbnails.mjs --verify      after tagging: fetch every still from the release's CDN URL
// Each card frames /canvas/<name> in a 1280px-wide viewport as tall as its placement (index.astro's heights), so the
// capture uses exactly that viewport: svh heroes, sticky headers and above-the-fold images match the live thumbnail.
// Chrome encodes the WebP (canvas.toBlob), so there is no image dependency. Stills land in public/gallery/thumbs/<theme>/
// <name>.webp and are listed in src/data/gallery-thumbnails.json, which BlockCard reads. A full run (no names) replaces
// every still, so a removed block or theme leaves nothing behind; unchanged cards produce identical bytes.
// The hosted gallery loads each still from the release tag on jsDelivr (gallery-thumbnails.json's cdn, with the
// catalog version), which caches a tagged file permanently. --verify fetches every one of those URLs, checks the bytes
// against this checkout and so also warms the CDN before visitors arrive.
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const option = (flag, fallback) => {
  const index = args.indexOf(flag);
  if (index === -1) return fallback;
  const [value] = args.splice(index, 2).slice(1);
  if (value === undefined || value.startsWith("--")) {
    console.error(`${flag} needs a value`);
    process.exit(2);
  }
  return value;
};
const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const catalog = await read("../src/data/gallery-catalog.json");
const galleryThemes = await read("../src/data/gallery-themes.json");
const indexUrl = new URL("../src/data/gallery-thumbnails.json", import.meta.url);
const out = "public/gallery/thumbs";
const cdn = `https://cdn.jsdelivr.net/gh/${catalog.repository}@v{version}/${out}`;
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
// A few pages at once; each capture is independent, so order doesn't change the bytes.
const pool = async (jobs, size, run) => {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await run(queue.shift()); }));
};

if (args.includes("--verify")) {
  // A release carries a still for every card under every theme, so the expected set comes from the catalog and the
  // themes, not from the manifest: a partial or stale manifest fails here instead of passing on what it happens to list.
  const { themes } = await read("../src/data/gallery-thumbnails.json");
  const root = cdn.replace("{version}", catalog.version);
  const listed = new Set(Object.entries(themes).flatMap(([theme, names]) => names.map((name) => `${theme}/${name}.webp`)));
  const stills = galleryThemes.flatMap(({ id }) => catalog.items.filter(({ example }) => example).map(({ name }) => `${id}/${name}.webp`));
  const problems = new Map();
  for (const path of stills) if (!listed.has(path)) problems.set(path, "not in gallery-thumbnails.json; run npm run thumbnails");
  for (const path of listed) if (!stills.includes(path)) problems.set(path, "listed in gallery-thumbnails.json but has no card");
  const started = Date.now();
  let slowest = 0;
  await pool(stills.filter((path) => !problems.has(path)), 8, async (path) => {
    const begun = Date.now();
    const response = await fetch(`${root}/${path}`).catch((error) => ({ ok: false, status: error.message }));
    slowest = Math.max(slowest, Date.now() - begun);
    if (!response.ok) return problems.set(path, `HTTP ${response.status}`);
    const type = response.headers.get("content-type");
    const served = Buffer.from(await response.arrayBuffer());
    const local = await readFile(`${out}/${path}`).catch(() => undefined);
    if (type !== "image/webp") problems.set(path, `served as ${type}`);
    else if (!local) problems.set(path, "missing from this checkout");
    else if (sha(served) !== sha(local)) problems.set(path, "CDN bytes differ from this checkout");
  });
  const passed = stills.filter((path) => !problems.has(path)).length;
  console.log(`${passed}/${stills.length} stills served from ${root} in ${((Date.now() - started) / 1000).toFixed(1)}s (slowest ${slowest}ms)`);
  if (problems.size) {
    console.log([...problems].map(([path, problem]) => `${path}: ${problem}`).join("\n"));
    process.exitCode = 1;
  }
  process.exit();
}

// Read before option() removes the flag: only a run over every theme and every card may replace the whole set.
const subset = args.includes("--themes");
const base = option("--base", "http://localhost:4321");
const themes = option("--themes", galleryThemes.map(({ id }) => id).join(",")).split(",");
const width = Number(option("--width", "768"));
const quality = Number(option("--quality", "0.8"));
const names = args.filter((arg) => !arg.startsWith("--"));
// Same rule and heights as index.astro: every item with an example gets a card.
const heights = { "page-start": 820, section: 760, "page-end": 620, inline: 420 };
const items = catalog.items.filter(({ example, name }) => example && (!names.length || names.includes(name)));
if (!items.length || themes.some((theme) => !galleryThemes.some(({ id }) => id === theme))) {
  console.error("no catalog items with an example match, or a theme is not in gallery-themes.json");
  process.exit(2);
}
const full = !names.length && !subset;
if (full) await rm(out, { recursive: true, force: true });
for (const theme of themes) await mkdir(`${out}/${theme}`, { recursive: true });

// Software raster with fixed color and hinting: on GPU raster about 6% of stills changed bytes between identical runs, which
// would churn git history every release; with these about 0.6% do, and the pixels match GPU raster.
const chromeArgs = ["--disable-gpu", "--force-color-profile=srgb", "--disable-partial-raster", "--disable-skia-runtime-opts", "--font-render-hinting=none", "--disable-lcd-text", "--disable-threaded-animation"];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: chromeArgs } : { channel: "chrome", args: chromeArgs });
const encoder = await browser.newPage();
const started = Date.now();
let total = 0;
const problems = [];
await pool(themes.flatMap((theme) => items.map((item) => ({ theme, item }))), 4, async ({ theme, item }) => {
  const height = heights[item.placement ?? "section"] ?? 760;
  const page = await browser.newPage({ viewport: { width: 1280, height } });
  const response = await page.goto(`${base}/canvas/${item.name}${theme === "default" ? "" : `?theme=${theme}`}`, { waitUntil: "networkidle" });
  if (!response?.ok()) problems.push(`${item.name} ${theme}: HTTP ${response?.status()}`);
  // Wait for what the crop shows: fonts, and every image in the first screen decoded (a failed decode is a problem).
  const undecoded = await page.evaluate(async () => {
    await document.fonts.ready;
    const visible = [...document.images].filter((image) => image.getBoundingClientRect().top < innerHeight);
    const results = await Promise.allSettled(visible.map((image) => ((image.loading = "eager"), image.decode())));
    return visible.filter((_, index) => results[index].status === "rejected").map((image) => image.currentSrc || image.src);
  });
  for (const src of undecoded) problems.push(`${item.name} ${theme}: image did not decode: ${src}`);
  const png = await page.screenshot({ animations: "disabled", caret: "hide" });
  await page.close();
  const webp = await encoder.evaluate(
    async ({ data, width, height, quality }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.round((height * width) / 1280);
      const context = canvas.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    },
    { data: png.toString("base64"), width, height, quality },
  );
  const bytes = Buffer.from(webp, "base64");
  await writeFile(`${out}/${theme}/${item.name}.webp`, bytes);
  total += bytes.length;
});
await browser.close();

const recorded = full ? { themes: {} } : await read("../src/data/gallery-thumbnails.json").catch(() => ({ themes: {} }));
const known = new Set(catalog.items.map(({ name }) => name));
for (const theme of themes)
  recorded.themes[theme] = [...new Set([...(recorded.themes[theme] ?? []), ...items.map(({ name }) => name)])].filter((name) => known.has(name)).sort();
await writeFile(indexUrl, `${JSON.stringify({ cdn, themes: recorded.themes }, null, 2)}\n`);
const count = items.length * themes.length;
console.log(`${count} stills in ${out}/, ${(total / 1048576).toFixed(2)} MiB, mean ${(total / count / 1024).toFixed(1)} KiB, ${((Date.now() - started) / 1000).toFixed(1)}s`);
if (problems.length) {
  console.log(problems.join("\n"));
  process.exitCode = 1;
}
