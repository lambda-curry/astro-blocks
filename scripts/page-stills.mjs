// Capture the "From blocks to websites" stills on the homepage: three real gallery pages at desktop and phone width, and
// the offer ticket two of them share, with the box of every part the homepage points at.
// Usage: node scripts/page-stills.mjs [--base http://localhost:4321] [--quality 0.8]   (against a production build)
// Stills land in public/gallery/pages/ and their sizes and boxes in src/data/gallery-page-stills.json. Boxes are
// fractions of the still, so the homepage can frame a part at any size. The hosted gallery loads the stills from the
// file's `ref` (a commit or release tag) on jsDelivr: commit the new stills, then set `ref` to that commit or tag.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const option = (flag, fallback) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback);
const base = option("--base", "http://localhost:4321");
const quality = Number(option("--quality", "0.8"));
const out = "public/gallery/pages";
const index = "src/data/gallery-page-stills.json";

// `parts` are in the order the homepage's notes are; `hide` drops the gallery's own caption bars, never the design's.
const pages = [
  { id: "northgate", path: "/pages/northgate", hide: ".page-note", parts: [".header-dock", ".price-board .board", ".offer-path"], end: ".ng-band" },
  { id: "half-speed", path: "/originals/showcase-halfspeed", hide: ".provenance", parts: [".poster-photo", ".stamp", ".bill"], end: ".hs-frame" },
  { id: "halden-roe", path: "/pages/halden-roe", hide: ".page-note", parts: [".header-editorial", ".hero-overlap", ".index-register"], end: ".hr-index" },
];
const tickets = [
  { id: "ticket-northgate", path: "/pages/northgate" },
  { id: "ticket-halden-roe", path: "/pages/halden-roe" },
];
const sizes = { wide: { width: 1280, height: 860, scale: 1 }, narrow: { width: 390, height: 844, scale: 1.5 } };

const chromeArgs = ["--disable-gpu", "--force-color-profile=srgb", "--font-render-hinting=none", "--disable-lcd-text"];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: chromeArgs } : { channel: "chrome", args: chromeArgs });
const encoder = await browser.newPage();
const round = (value) => Math.round(value * 1e4) / 1e4;

const open = async (path, { width, height, scale }, hide) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: "reduce" });
  const response = await page.goto(base + path, { waitUntil: "networkidle" });
  if (!response?.ok()) throw new Error(`${path}: HTTP ${response?.status()}`);
  if (hide) await page.addStyleTag({ content: `${hide} { display: none !important; }` });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => ((image.loading = "eager"), image.decode())));
  });
  return page;
};
const save = async (page, name, clip) => {
  const png = await page.screenshot({ fullPage: true, clip, animations: "disabled", caret: "hide" });
  const { data, width, height } = await encoder.evaluate(
    async ({ data, quality }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.naturalWidth, height: image.naturalHeight });
      canvas.getContext("2d").drawImage(image, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      const reader = new FileReader();
      await new Promise((resolve) => ((reader.onload = resolve), reader.readAsDataURL(blob)));
      return { data: reader.result.split(",")[1], width: canvas.width, height: canvas.height };
    },
    { data: png.toString("base64"), quality },
  );
  const bytes = Buffer.from(data, "base64");
  await writeFile(`${out}/${name}.webp`, bytes);
  console.log(`${name}.webp ${width}x${height} ${Math.round(bytes.length / 1024)} KiB`);
  return { width, height };
};

await mkdir(out, { recursive: true });
const previous = JSON.parse(await readFile(index, "utf8").catch(() => "{}"));
const stills = {};
for (const { id, path, hide, parts, end } of pages) {
  stills[id] = {};
  for (const [size, viewport] of Object.entries(sizes)) {
    const page = await open(path, viewport, hide);
    const boxes = await page.evaluate(
      (selectors) =>
        selectors.map((selector) => {
          const found = [...document.querySelectorAll(selector)].find((node) => node.getClientRects().length);
          if (!found) throw new Error(`nothing visible matches ${selector}`);
          const { left, top, width, height } = found.getBoundingClientRect();
          return { left, top: top + scrollY, width, height };
        }),
      [...parts, end],
    );
    const last = boxes.pop();
    const height = Math.round(last.top + last.height);
    const still = await save(page, `${id}-${size}`, { x: 0, y: 0, width: viewport.width, height });
    stills[id][size] = { ...still, parts: boxes.map((box) => [round(box.left / viewport.width), round(box.top / height), round(box.width / viewport.width), round(box.height / height)]) };
    await page.close();
  }
}
// Both tickets share one frame height, the taller one's, so they stand side by side as a pair.
const edge = 28;
const shots = [];
for (const { id, path } of tickets) {
  const page = await open(path, { ...sizes.wide, scale: 2 }, ".page-note");
  shots.push({ id, page, box: await page.locator(".offer-path .ticket").boundingBox() });
}
const tallest = Math.max(...shots.map(({ box }) => box.height));
for (const { id, page, box } of shots) stills[id] = await save(page, id, { x: box.x - edge, y: box.y - edge, width: box.width + 2 * edge, height: tallest + 2 * edge });
await browser.close();
const cdn = "https://cdn.jsdelivr.net/gh/lambda-curry/astro-blocks@{ref}/public/gallery/pages";
await writeFile(index, `${JSON.stringify({ cdn, ref: previous.ref ?? "main", stills }, null, 2)}\n`);
