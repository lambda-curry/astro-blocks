// Render gallery canvases for visual review, plus the few checks a screenshot can't show.
// Usage: node scripts/screenshots.mjs [--base http://localhost:4321] [--themes default,paper,ink] [--out qa]
//          [--widths 390,1440] [--sheet] [--interact] [--stress] [--contrast] [--viewport] [names...]
//   --widths    viewport widths to render; 390,768,1024,1440 covers the tablet steps, 320 is 1280px at 400% zoom
//   --sheet     one contact sheet per item (themes × widths) to look at
//   --interact  at 390px: open and close popover menus; at every width: keyboard focus is visible, targets are 44px
//   --stress    long real-world copy, a pasted URL and images that fail to load, then overflow, touching and clipped display text are checked and captured
//   Every capture first waits for the images it shows to decode (scrolling a full page so lazy images load), and
//   fails an image that never decodes. Display text (headings, and any text set at 28px or more) fails when its
//   stacked lines touch or when a glyph's ink is cut off by a clipping box or the viewport.
//   --contrast  WCAG contrast of the token pairs blocks use, per theme
//   --css       extra CSS injected before capture, e.g. a site's tokens: --css ":root{--radius-sm:0px;--radius-lg:0px}"
//   --paths     check pages of any site instead of gallery canvases, e.g. an installed project: --base http://localhost:4400 --paths /,/square,/bare
// Uses installed Google Chrome (or CHROME_PATH) through playwright-core. Exits 1 when a check finds a problem.
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const option = (flag, fallback) => {
  const index = args.indexOf(flag);
  if (index === -1) return fallback;
  const [value] = args.splice(index, 2).slice(1);
  // A flag given without its value is a mistake, not a request for the default.
  if (value === undefined || value.startsWith("--")) {
    console.error(`${flag} needs a value`);
    process.exit(2);
  }
  return value;
};
const flag = (name) => args.includes(name);
const base = option("--base", "http://localhost:4321");
const themes = option("--themes", "default").split(",");
const out = option("--out", "qa");
const fullPage = !flag("--viewport");
const css = option("--css", "");
const paths = option("--paths", "");
const widthList = option("--widths", "390,1440");
const names = args.filter((arg) => !arg.startsWith("--"));
const registry = JSON.parse(await readFile(new URL("../registry.json", import.meta.url), "utf8"));
const targets = paths ? paths.split(",") : names.length ? names : registry.items.filter(({ categories }) => !categories?.includes("foundation")).map(({ name }) => name);
const slug = (name) => name.replace(/^\//, "").replace(/[^\w-]+/g, "-") || "index";
const widths = widthList
  .split(",")
  .map(Number)
  .map((width) => ({ width, height: width < 600 ? 844 : width < 1000 ? 1024 : 900 }));
const url = (name, theme) => (paths ? `${base}${name}` : `${base}/canvas/${name}${theme === "default" ? "" : `?theme=${theme}`}`);
const open = async (page, name, theme) => {
  const response = await page.goto(url(name, theme), { waitUntil: "networkidle" });
  if (css) await page.addStyleTag({ content: css });
  return response;
};

await mkdir(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
const problems = [];
const shots = new Map();
const overflowOf = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const clippedDayLinks = () =>
  [...document.querySelectorAll(".schedule .day-nav a")].filter((link) => {
    const list = link.closest("ul").getBoundingClientRect();
    const box = link.getBoundingClientRect();
    const text = document.createRange();
    text.selectNodeContents(link);
    return box.left < list.left - 0.5 || box.right > list.right + 0.5 ||
      [...text.getClientRects()].some((line) => line.left < box.left - 0.5 || line.right > box.right + 0.5);
  }).map((link) => link.textContent.trim());

// Long copy a real site writes: wordier headings, two-word nav labels, longer actions and paragraphs.
const stress = () => {
  const longer = { H1: " for teams that ship every single week", H2: " and everything else your visitors ask", H3: " with a longer label", A: " today", BUTTON: " now" };
  for (const element of document.querySelectorAll("h1, h2, h3, a, button, p, li"))
    for (const node of element.childNodes)
      if (node.nodeType === 3 && node.textContent.trim()) {
        node.textContent += element.tagName === "P" || element.tagName === "LI" ? ` ${node.textContent.trim()}` : (longer[element.tagName] ?? "");
        break;
      }
  // A pasted URL is one unbreakable word, and an image that fails to load leaves only its alt text.
  document.querySelector("p")?.append(" https://example.com/reservations/spring/the-long-weekend-retreat-for-two");
  for (const link of document.querySelectorAll(".schedule .day-nav a")) link.append(" — screenings and discussions with visiting filmmakers");
  for (const image of document.querySelectorAll("img")) image.src = "/missing-image.png";
};

// Display text (headings, and any text set at 28px or more, such as a wordmark or a quote placard) must read whole:
// stacked lines must not touch (a descender on one line against an ascender on the next), and no glyph's ink may be
// cut off by a box that clips its overflow or by the viewport's sides. A canvas measures each glyph's ink in the
// element's own font, size-adjust included, so this holds for any font a theme or pairing sets; the on-screen
// positions come from the laid-out text.
const displayText = async () => {
  await document.fonts.ready;
  const pen = document.createElement("canvas").getContext("2d");
  const touching = [];
  const clipped = [];
  const display = (element) => /^H[1-3]$/.test(element.tagName) || parseFloat(getComputedStyle(element).fontSize) >= 28;
  const owners = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.textContent.trim() || !parent || parent.closest("script, style, svg, [hidden], [aria-hidden='true']") || !display(parent)) continue;
    // Report per heading, or per the nearest display-size block, so one placard is one finding.
    owners.add(parent.closest("h1, h2, h3") ?? parent.closest("p, blockquote, li, dd, dt, figcaption, a, span, div") ?? parent);
  }
  // The boxes that cut off a text node's overflow, its own parent included, each as its padding box; scroll containers
  // are meant to be scrolled, so they don't count. A box under 2px is a visually hidden label: its text is skipped.
  const clips = (element) => {
    const found = [];
    for (let box = element; box; box = box.parentElement) {
      const style = getComputedStyle(box);
      const cuts = (value) => value === "hidden" || value === "clip";
      // Each axis clips on its own: overflow-x: clip leaves the vertical overflow visible.
      const [x, y] = [cuts(style.overflowX), cuts(style.overflowY)];
      if (!x && !y) continue;
      const rect = box.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return null;
      found.push({ x, y, left: rect.left + box.clientLeft, top: rect.top + box.clientTop, right: rect.left + box.clientLeft + box.clientWidth, bottom: rect.top + box.clientTop + box.clientHeight });
    }
    return found;
  };
  for (const owner of owners) {
    const glyphs = [];
    const text = document.createTreeWalker(owner, NodeFilter.SHOW_TEXT);
    for (let node = text.nextNode(); node; node = text.nextNode()) {
      const style = getComputedStyle(node.parentElement);
      const boxes = clips(node.parentElement);
      if (style.visibility === "hidden" || style.display === "none" || !boxes) continue;
      boxes.push({ x: true, y: false, left: 0, right: document.documentElement.clientWidth, top: -Infinity, bottom: Infinity });
      pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      for (let index = 0; index < node.textContent.length; index += 1) {
        const character = node.textContent[index];
        if (!character.trim()) continue;
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const box = range.getBoundingClientRect();
        if (!box.width) continue;
        const ink = pen.measureText(character);
        // The range box is the glyph's content area, so its baseline sits the font's ascent below the box's top.
        const baseline = box.top + ink.fontBoundingBoxAscent;
        glyphs.push({
          character,
          left: box.left,
          right: box.right,
          baseline: Math.round(baseline),
          boxes,
          ink: { left: box.left - ink.actualBoundingBoxLeft, right: box.left + ink.actualBoundingBoxRight, top: baseline - ink.actualBoundingBoxAscent, bottom: baseline + ink.actualBoundingBoxDescent },
        });
      }
    }
    const name = `"${owner.innerText.trim().replace(/\s+/g, " ").slice(0, 32)}"`;
    // Lines are grouped by baseline and compared by ink, each glyph at its own size, so a small line over a large one
    // (a date over a time) is measured as drawn.
    const lines = [...new Set(glyphs.map(({ baseline }) => baseline))].sort((a, b) => a - b);
    let worst = { overlap: 0.5 };
    for (let line = 0; line < lines.length - 1; line += 1)
      for (const above of glyphs.filter(({ baseline }) => baseline === lines[line]))
        for (const below of glyphs.filter(({ baseline }) => baseline === lines[line + 1])) {
          if (below.right <= above.left || below.left >= above.right) continue;
          const overlap = above.ink.bottom - below.ink.top;
          if (overlap > worst.overlap) worst = { overlap, pair: `${above.character}/${below.character}` };
        }
    if (worst.pair) touching.push(`${name} ${worst.pair} by ${worst.overlap.toFixed(1)}px`);
    let cut = { by: 0.5 };
    for (const glyph of glyphs)
      for (const box of glyph.boxes)
        for (const [side, by, axis] of [["left", box.left - glyph.ink.left, box.x], ["right", glyph.ink.right - box.right, box.x], ["top", box.top - glyph.ink.top, box.y], ["bottom", glyph.ink.bottom - box.bottom, box.y]])
          if (axis && by > cut.by) cut = { by, character: glyph.character, side };
    if (cut.character) clipped.push(`${name} "${cut.character}" by ${cut.by.toFixed(1)}px at the ${cut.side}`);
  }
  return { touching, clipped };
};

// Wait for the images a capture shows to decode, and name any that never do. A full-page capture scrolls through the
// page first so lazy images start loading; a viewport capture only counts images in the viewport, so a lazy image
// further down is not a failure.
const settleMedia = async (whole) => {
  const shown = (image) => {
    const box = image.getBoundingClientRect();
    const style = getComputedStyle(image);
    return box.width > 1 && box.height > 1 && style.visibility !== "hidden" && style.display !== "none";
  };
  if (whole) {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
      scrollTo({ top: y, behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    scrollTo({ top: 0, behavior: "instant" });
  }
  const inView = (image) => {
    const box = image.getBoundingClientRect();
    return box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  };
  const images = [...document.images].filter((image) => shown(image) && (whole || inView(image)));
  await Promise.all(images.map((image) => Promise.race([image.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 10000))])));
  return images.filter((image) => !image.complete || image.naturalWidth === 0).map((image) => image.currentSrc || image.getAttribute("src"));
};

for (const viewport of widths) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  for (const name of targets) {
    for (const theme of themes) {
      const label = `${name} ${theme} ${viewport.width}`;
      const response = await open(page, name, theme);
      if (!response?.ok()) problems.push(`${label}: HTTP ${response?.status()}`);
      const overflow = await overflowOf(page);
      if (overflow > 0) problems.push(`${label}: ${overflow}px horizontal overflow`);
      for (const day of await page.evaluate(clippedDayLinks)) problems.push(`${label}: clipped day link "${day}"`);
      for (const image of await page.evaluate(settleMedia, fullPage)) problems.push(`${label}: image did not decode: ${image}`);
      const { touching, clipped } = await page.evaluate(displayText);
      for (const touch of touching) problems.push(`${label}: display text lines touch: ${touch}`);
      for (const cut of clipped) problems.push(`${label}: display text clipped: ${cut}`);
      const path = `${out}/${slug(name)}-${theme}-${viewport.width}.png`;
      await page.screenshot({ path, fullPage });
      shots.set(`${name}|${theme}|${viewport.width}`, path);

      if (flag("--interact")) {
        // Every control a visitor can tab to shows a focus indicator and is at least 44px tall.
        const controls = await page.evaluate(() => {
          const found = [];
          for (const element of document.querySelectorAll("a[href], button, summary")) {
            // A stretched link (an absolute ::after over its card) is as big as the card it covers.
            const after = getComputedStyle(element, "::after");
            const stretched = after.content !== "none" && after.position === "absolute" && ["top", "right", "bottom", "left"].every((side) => after[side] === "0px") && element.offsetParent;
            const box = (stretched ? element.offsetParent : element).getBoundingClientRect();
            const style = getComputedStyle(element);
            const inline = style.display === "inline" && element.closest("p, li") && !element.closest("nav");
            if (box.width && box.height && !inline && box.height < 44) found.push(`${element.tagName.toLowerCase()} "${element.textContent.trim().slice(0, 24)}" ${Math.round(box.height)}px`);
          }
          return found;
        });
        for (const control of controls) problems.push(`${label}: target under 44px: ${control}`);
        // Focus is visible when it changes pixels: compare the view focused and blurred. Computed styles
        // can't tell, because a ring can be clipped or drawn on a pseudo-element across a card.
        for (let step = 0; step < 4; step += 1) {
          await page.keyboard.press("Tab");
          await page.waitForTimeout(250);
          const focused = await page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.textContent.trim().slice(0, 24) : null));
          if (!focused) continue;
          const shown = await page.screenshot();
          await page.evaluate(() => document.activeElement.blur());
          await page.waitForTimeout(250);
          if (shown.equals(await page.screenshot())) problems.push(`${label}: no visible focus on "${focused}"`);
        }
        if (viewport.width === 390 && (await page.$("[popovertarget]"))) {
          await page.click("[popovertarget]");
          await page.waitForTimeout(300);
          const open = await page.evaluate(() => Boolean(document.querySelector(":popover-open")));
          if (!open) problems.push(`${label}: menu did not open`);
          const menuPath = `${out}/${slug(name)}-${theme}-390-menu.png`;
          await page.screenshot({ path: menuPath });
          shots.set(`${name}|${theme}|menu`, menuPath);
          await page.keyboard.press("Escape");
          if (await page.evaluate(() => Boolean(document.querySelector(":popover-open")))) problems.push(`${label}: Escape did not close the menu`);
        }
      }

      if (flag("--stress")) {
        await open(page, name, theme);
        await page.evaluate(stress);
        const stressed = await overflowOf(page);
        if (stressed > 0) problems.push(`${label}: ${stressed}px horizontal overflow with long copy`);
        for (const day of await page.evaluate(clippedDayLinks)) problems.push(`${label}: clipped day link with long copy "${day}"`);
        // The stress pass breaks every image on purpose, so only the text is checked here.
        const { touching, clipped } = await page.evaluate(displayText);
        for (const touch of touching) problems.push(`${label}: display text lines touch with long copy: ${touch}`);
        for (const cut of clipped) problems.push(`${label}: display text clipped with long copy: ${cut}`);
        const stressPath = `${out}/${slug(name)}-${theme}-${viewport.width}-stress.png`;
        await page.screenshot({ path: stressPath, fullPage });
        shots.set(`${name}|${theme}|${viewport.width}-stress`, stressPath);
      }
    }
  }
  await page.close();
}

if (flag("--contrast")) {
  // Blocks color everything through these tokens, so their pairs bound the contrast a block can have.
  const pairs = [
    ["text", "bg", 4.5],
    ["muted", "bg", 4.5],
    ["text", "surface", 4.5],
    ["muted", "surface", 4.5],
    ["on-accent", "accent", 4.5],
    ["accent", "bg", 3],
  ];
  const page = await browser.newPage();
  for (const theme of themes) {
    await open(page, targets[0], theme);
    const ratios = await page.evaluate((pairs) => {
      const probe = document.body.appendChild(document.createElement("i"));
      // A canvas resolves any CSS color (oklch, color-mix, hex) to sRGB channels.
      const pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgb = (token) => {
        probe.style.color = `var(--color-${token})`;
        pixel.clearRect(0, 0, 1, 1);
        pixel.fillStyle = getComputedStyle(probe).color;
        pixel.fillRect(0, 0, 1, 1);
        return [...pixel.getImageData(0, 0, 1, 1).data.slice(0, 3)];
      };
      const luminance = (channels) => {
        const [r, g, b] = channels.map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return pairs.map(([foreground, background, minimum]) => {
        const [a, b] = [luminance(rgb(foreground)), luminance(rgb(background))].sort((x, y) => y - x);
        return { pair: `${foreground}/${background}`, ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, minimum };
      });
    }, pairs);
    console.log(`contrast ${theme}: ${ratios.map(({ pair, ratio }) => `${pair} ${ratio}`).join(", ")}`);
    for (const { pair, ratio, minimum } of ratios) if (ratio < minimum) problems.push(`contrast ${theme}: ${pair} is ${ratio}, needs ${minimum}`);
  }
  await page.close();
}

if (flag("--sheet")) {
  // One image per item: a row per theme, phone beside desktop (and the open menu, long copy when captured).
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  for (const name of targets) {
    const cells = [];
    for (const theme of themes)
      for (const key of [...widths.map(({ width }) => `${width}`), "menu", ...widths.map(({ width }) => `${width}-stress`)]) {
        const path = shots.get(`${name}|${theme}|${key}`);
        if (path) cells.push({ theme, key, data: (await readFile(path)).toString("base64") });
      }
    const rows = themes.map((theme) => {
      const row = cells.filter((cell) => cell.theme === theme);
      return `<section><h2>${theme}</h2><div>${row.map(({ key, data }) => `<figure><img src="data:image/png;base64,${data}" style="width:${Math.round((parseInt(key, 10) || 390) / 2.25)}px"><figcaption>${key}</figcaption></figure>`).join("")}</div></section>`;
    });
    await page.setContent(
      `<style>body{margin:16px;font:14px system-ui;background:#e9e9e6}h1{margin:0 0 8px}h2{margin:16px 0 6px;font-size:13px}div{display:flex;gap:12px;align-items:flex-start}figure{margin:0}img{display:block;border:1px solid #aaa;background:#fff}figcaption{font-size:11px;color:#555}</style><h1>${name}</h1>${rows.join("")}`,
      { waitUntil: "load" },
    );
    await page.screenshot({ path: `${out}/sheet-${slug(name)}.png`, fullPage: true });
  }
  await page.close();
}

await browser.close();
console.log(`captured ${shots.size} screenshots in ${out}/${flag("--sheet") ? ` and ${targets.length} contact sheets` : ""}`);
if (problems.length) {
  console.log(problems.join("\n"));
  process.exitCode = 1;
}
