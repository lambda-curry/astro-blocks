import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = process.env.SPECIMEN_URL ?? "http://127.0.0.1:4321";
const out = process.env.TECHNIQUE_OUTPUT ?? "qa/techniques";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const desktop = { width: 1440, height: 1000 };
const mobile = { width: 390, height: 844 };
const cases = [
  ["media-inlay", "Media inlay"],
  ["reading-contour", "Reading contour"],
  ["specimen-disclosure", "Specimen disclosure"],
  ["duration-strip", "Duration strip"],
  ["optical-edge", "Optical edge"],
];
const themes = JSON.parse(await readFile(new URL("../src/data/gallery-themes.json", import.meta.url), "utf8"));
const colors = {
  default: "rgb(255, 255, 255)",
  paper: "rgb(243, 241, 234)",
  ink: "rgb(16, 18, 19)",
  grove: "rgb(22, 50, 37)",
};
const runs = [];
await mkdir(out, { recursive: true });

async function load(page, study, theme, mode, flags = "") {
  const res = await page.goto(`${base}/technique-recipes/${study}?theme=${theme}&mode=${mode}${flags}`);
  assert.equal(res?.status(), 200);
  await page.evaluate(() => document.fonts.ready);
}

async function inspect(page, study, theme, mode, width) {
  const actual = await page.evaluate(() => {
    const root = document.documentElement;
    const main = document.querySelector("main");
    const bg = getComputedStyle(document.body).backgroundColor;
    const pixels = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    function rgb(color) {
      pixels.clearRect(0, 0, 1, 1);
      pixels.fillStyle = color;
      pixels.fillRect(0, 0, 1, 1);
      return [...pixels.getImageData(0, 0, 1, 1).data];
    }
    function luminance(color) {
      const linear = color.slice(0, 3).map((channel) => {
        const v = channel / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    }
    const text = [...document.querySelectorAll("main h1, main h2, main h3, main p, main a, main summary, main footer, figcaption, .lab-header span")]
      .filter((node) => node.getBoundingClientRect().width && node.innerText?.trim())
      .map((node) => {
        const style = getComputedStyle(node);
        const foreground = luminance(rgb(style.color));
        let backdrop = node;
        while (backdrop !== document.body && rgb(getComputedStyle(backdrop).backgroundColor)[3] === 0) {
          backdrop = backdrop.parentElement;
        }
        const background = luminance(rgb(getComputedStyle(backdrop).backgroundColor));
        return { text: node.innerText.slice(0, 45), contrast: (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05) };
      });
    const headings = [...main.querySelectorAll("h1,h2,h3")].map((el) => el.textContent.replace(/\s+/g, " ").trim());
    const titleRects = [...main.querySelectorAll("h1")].flatMap((h) => {
      const range = document.createRange();
      range.selectNodeContents(h);
      return [...range.getClientRects()].map(({ left, right }) => ({ left, right }));
    });
    const hasMissingImage = [...main.images ?? main.querySelectorAll("img")].some((img) =>
      img.getBoundingClientRect().width > 0 && (!img.complete || img.naturalWidth < 1 || !img.hasAttribute("alt")));
    const partWidths = [...main.querySelectorAll(".duration-strip__part")].map((part) => part.getBoundingClientRect().width);
    const targets = [...document.querySelectorAll("a,summary")].filter((node) => node.getBoundingClientRect().width);
    const minTarget = Math.min(...targets.map((node) => node.getBoundingClientRect().height));
    const first = (selector) => main.querySelector(selector);
    return {
      width: root.clientWidth, scrollWidth: root.scrollWidth, bg, titleRects, headings, hasMissingImage, minTarget,
      font: getComputedStyle(main.querySelector("h1")).fontFamily,
      minContrast: Math.min(...text.map((rec) => rec.contrast)),
      contrastIssues: text.filter(({ contrast }) => contrast < 4.5),
      js: document.querySelectorAll("script").length,
      theme: root.dataset.theme ?? "default",
      hasContents: Boolean(first("[data-recipe-contents]")),
      hasOffer: Boolean(first("[data-recipe-offer]")),
      inlineArt: Boolean(first(".media-inlay__inline")?.getBoundingClientRect().width),
      narrowArt: Boolean(first(".lab-inlay-figure")?.getBoundingClientRect().width),
      contour: first(".reading-contour__art") && getComputedStyle(first(".reading-contour__art")).shapeOutside,
      hanging: first(".lockup-hang-mark") && getComputedStyle(first(".lockup-hang-mark")).marginInlineStart,
      partWidths,
    };
  });
  const label = `${study}/${theme}/${mode}/${width}`;
  assert.equal(actual.width, width, label);
  assert.equal(actual.scrollWidth, width, `${label} overflow`);
  assert.equal(actual.bg, colors[theme], `${label} theme`);
  assert.equal(actual.js, 0, `${label} page JS`);
  assert.equal(actual.hasMissingImage, false, `${label} media`);
  assert.equal(await page.locator("h1").count(), 1, `${label} heading`);
  assert.ok(actual.titleRects.every(({ left, right }) => left >= -1 && right <= width + 1), `${label} heading clipping`);
  assert.ok(actual.minContrast >= 4.5, `${label} contrast ${JSON.stringify(actual.contrastIssues)}`);
  assert.ok(actual.minTarget >= 44, `${label} target ${actual.minTarget}`);
  assert.equal(actual.theme, theme, `${label} gallery theme`);
  if (study === "duration-strip") assert.ok(actual.hasContents, `${label} must render approved ContentsList`);
  if (study === "media-inlay") assert.ok(actual.hasOffer, `${label} must render approved OfferPath`);
  if (study === "media-inlay" && mode === "after") {
    assert.equal(actual.inlineArt, width >= 850, `${label} interleave`);
    assert.equal(actual.narrowArt, width < 850, `${label} inline fallback`);
  }
  if (study === "reading-contour") assert.equal(actual.contour !== "none", mode === "after" && width >= 850, label);
  if (study === "optical-edge") assert.equal(parseFloat(actual.hanging) < 0, mode === "after", label);
  if (study === "duration-strip" && mode === "after") {
    const totalWidth = actual.partWidths.reduce((sum, part) => sum + part, 0);
    [5, 23, 11, 6].forEach((minutes, i) => assert.ok(Math.abs(actual.partWidths[i] / totalWidth - minutes / 45) < .015, label));
  }
  runs.push({ study, theme, mode, ...actual });
  return actual.headings;
}

async function verifyQuoteClearance(page) {
  const png = (await page.screenshot({ fullPage: true })).toString("base64");
  const found = await page.evaluate(async (encoded) => {
    const image = new Image();
    image.src = "data:image/png;base64," + encoded;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const quote = document.querySelector(".lockup-display");
    const credit = document.querySelector(".lockup-meta");
    const rect = credit.getBoundingClientRect();
    const color = getComputedStyle(quote).color.match(/[0-9]+/g).map(Number);
    const area = ctx.getImageData(Math.ceil(rect.x), Math.round(rect.y) - 2, Math.floor(rect.width), 7).data;
    for (let i = 0; i < area.length; i += 4) {
      if (color.every((channel, n) => Math.abs(channel - area[i + n]) < 20)) return true;
    }
    return false;
  }, png);
  assert.equal(found, false, "Quote ink crosses or nearly touches its credit rule");
}

async function verifyOpeningMarkGap(page) {
  const gap = await page.evaluate(() => {
    const display = document.querySelector(".lockup-display");
    const mark = display.querySelector(".lockup-hang-mark");
    const first = mark.nextSibling;
    const firstLetter = document.createRange();
    firstLetter.setStart(first, 0);
    firstLetter.setEnd(first, 1);
    const style = getComputedStyle(display);
    const context = document.createElement("canvas").getContext("2d");
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const markRight = mark.getBoundingClientRect().left + context.measureText(mark.textContent).actualBoundingBoxRight;
    const letterLeft = firstLetter.getBoundingClientRect().left - context.measureText(first.textContent[0]).actualBoundingBoxLeft;
    return letterLeft - markRight;
  });
  assert.ok(gap >= 1.5, `Opening mark leaves ${gap.toFixed(2)}px before the first letter`);
  return Number(gap.toFixed(2));
}

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

async function comparison(study, name, width) {
  const rows = await Promise.all(themes.map(async ({ id, label }) => {
    const sources = await Promise.all(["before", "after"].map(async (mode) => {
      const path = join(out, `${study}-${id}-${width}-${mode}.jpg`);
      return `data:image/jpeg;base64,${await readFile(path, "base64")}`;
    }));
    return `<section><h2>${escapeHtml(label)}</h2><div class="pair">${sources.map((src, i) =>
      `<div><p>${i === 0 ? "Before" : "After"}</p><img alt="" src="${src}"></div>`
    ).join("")}</div></section>`;
  }));
  const sheet = await browser.newPage({ viewport: { width: width * 2 + 48, height: 850 } });
  await sheet.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { background: #e5e1d8; color: #201b17; font: 600 16px system-ui; padding: 16px; margin: 0; }
    h1, h2, p { margin: 0 0 8px; }
    h1 { font-size: 25px; }
    h2 { font-size: 20px; }
    section { margin-top: 24px; }
    .pair { display: grid; grid-template-columns: repeat(2, ${width}px); gap: 16px; }
    img { width: 100%; height: auto; display: block; }
    </style><h1>${escapeHtml(name)} · ${width}px</h1>${rows.join("")}`);
  await sheet.locator("img").evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
  await sheet.screenshot({ path: join(out, `${study}-${width}-comparison.png`), fullPage: true });
  await sheet.close();
}

try {
  for (const [study] of cases) {
    for (const { id: theme } of themes) {
      for (const viewport of [desktop, mobile]) {
        const page = await browser.newPage({ viewport, javaScriptEnabled: false });
        const headingsByMode = [];
        for (const mode of ["before", "after"]) {
          await load(page, study, theme, mode, study === "specimen-disclosure" ? "&open" : "");
          headingsByMode.push(await inspect(page, study, theme, mode, viewport.width));
          if (study === "optical-edge" && mode === "after") {
            await verifyQuoteClearance(page);
            runs.at(-1).quoteClearance = true;
            runs.at(-1).openingMarkGap = await verifyOpeningMarkGap(page);
          }
          await page.screenshot({ path: join(out, `${study}-${theme}-${viewport.width}-${mode}.jpg`), type: "jpeg", quality: 89, fullPage: true });
        }
        assert.deepEqual(...headingsByMode, `${study}/${theme} same headings`);
        await page.close();
      }
    }
  }
  console.log(`Captured ${runs.length} matched pages.`);
  for (const [study, name] of cases.filter(([study]) => ["reading-contour", "optical-edge"].includes(study))) {
    for (const { width } of [desktop, mobile]) await comparison(study, name, width);
  }
  const narrow = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: "reduce", forcedColors: "active", javaScriptEnabled: false });
  narrow.setDefaultTimeout(5000);
  const edge = [];
  for (const [study] of cases) {
    await load(narrow, study, "grove", "after", "&stress");
    await narrow.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const data = await narrow.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      forced: matchMedia("(forced-colors: active)").matches,
    }));
    assert.deepEqual(data, { width: 320, scroll: 320, reduced: true, forced: true }, `${study} narrow/reflow`);
    edge.push({ study, ...data });
    console.log(`Passed narrow reflow for ${study}.`);
  }
  await load(narrow, "specimen-disclosure", "ink", "after");
  // Before and After links, then four gallery themes, then the native disclosure.
  for (let i = 0; i < 7; i++) await narrow.keyboard.press("Tab");
  const focus = await narrow.locator("summary").evaluate((node) => ({
    focused: document.activeElement === node,
    outline: getComputedStyle(node).outlineWidth,
    duration: getComputedStyle(node.querySelector("svg")).transitionDuration,
  }));
  assert.deepEqual(focus, { focused: true, outline: "2px", duration: "0s" });
  await narrow.keyboard.press("Enter");
  assert.equal(await narrow.locator("details").getAttribute("open"), "");
  assert.ok(await narrow.getByText(/The tape begins/).isVisible());
  await narrow.keyboard.press("Space");
  assert.equal(await narrow.locator("details").getAttribute("open"), null);
  await load(narrow, "media-inlay", "paper", "after");
  for (let i = 0; i < 7; i++) await narrow.keyboard.press("Tab");
  assert.equal(await narrow.evaluate(() => document.activeElement.textContent.trim()), "Explore the study");
  await narrow.keyboard.press("Enter");
  assert.equal(new URL(narrow.url()).hash, "#next");
  await narrow.close();

  await writeFile(join(out, "technique-qa.json"), JSON.stringify({ browser: browser.version(), runs, edge, focus }, null, 2) + "\n");
  console.log(`Passed ${runs.length} matched captures, ${edge.length} reflow/forced-color checks, native disclosure with both keys, and CTA fragment. ${out}`);
} finally {
  await browser.close();
}
