// Render gallery canvases for visual review, plus the few checks a screenshot can't show.
// Usage: node scripts/screenshots.mjs [--base http://localhost:4321] [--themes default,paper,ink] [--out qa]
//          [--widths 390,1440] [--sheet] [--interact] [--stress] [--contrast] [--viewport] [names...]
//   --widths    viewport widths to render; 390,768,1024,1440 covers the tablet steps, 320 is 1280px at 400% zoom
//   --sheet     one contact sheet per item (themes × widths) to look at
//   --interact  at 390px: open and close popover menus; at every width: keyboard focus is visible, targets are 44px
//   --stress    long real-world copy, a pasted URL and images that fail to load, then overflow, touching and clipped display text are checked and captured
//   Every capture first waits for the images it shows to decode (scrolling a full page so lazy images load), and
//   fails an image that never decodes. Display text (text in an h1–h3, and any text set at 28px or more) fails when
//   its stacked lines touch or when a glyph's ink is cut off by a clipping box or a page side. Both judge only what the
//   capture shows; scripts/shots-probe.mjs proves them against a page of cases that must fire or stay silent.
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
const widths = widthList.split(",").map((entry) => {
  // An empty entry (a trailing comma) or a typo is a mistake, not a zero-width viewport.
  if (!/^\d+$/.test(entry.trim()) || Number(entry) < 1) {
    console.error(`--widths takes whole pixel widths, such as 390,1440; got "${entry}"`);
    process.exit(2);
  }
  const width = Number(entry);
  return { width, height: width < 600 ? 844 : width < 1000 ? 1024 : 900 };
});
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

// Two checks need the page itself, and both judge only what the capture shows (the whole scrollable page, or the first
// screen with --viewport), after transforms, inside every box that clips it:
// - An image that never decodes. Each shown image's own decode() decides; a full-page capture scrolls through the page
//   first so lazy images start loading.
// - Display text (any text in an h1–h3, and any text set at 28px or more, such as a wordmark or a quote placard) whose
//   stacked lines touch (a descender on one line against an ascender on the next), or whose glyph ink is cut off by a
//   clipping box or by a side of the page that can't be scrolled to. A canvas measures each glyph's ink in its own font,
//   size-adjust included, and the glyph's laid-out box gives its position and the scale it is drawn at, so ink, lines
//   and clipping boxes are compared in one space: viewport pixels at the top of the page.
const inspect = async ({ whole, media }) => {
  const root = document.documentElement;
  if (whole && media)
    for (let y = 0; y < root.scrollHeight; y += innerHeight) {
      scrollTo({ top: y, behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
  scrollTo({ top: 0, left: 0, behavior: "instant" });
  await document.fonts.ready;
  const rootStyle = getComputedStyle(root);
  // The body's overflow belongs to the viewport unless the root sets its own.
  const bodyIsViewport = rootStyle.overflowX === "visible" && rootStyle.overflowY === "visible";
  const viewportStyle = bodyIsViewport && document.body ? getComputedStyle(document.body) : rootStyle;
  // How far right a visitor can scroll; nothing can be scrolled to left of 0.
  const reach = /hidden|clip/.test(viewportStyle.overflowX) ? root.clientWidth : Math.max(root.scrollWidth, root.clientWidth);
  const capture = { left: 0, top: 0, right: whole ? reach : root.clientWidth, bottom: whole ? root.scrollHeight : innerHeight };
  const intersect = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const shows = (area) => area.right - area.left > 1 && area.bottom - area.top > 1;
  const visible = (element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true });

  // The boxes that clip an element, innermost first, as padding boxes in viewport pixels. They follow its containing
  // blocks: an absolutely positioned element escapes a static clipping parent, and a fixed one escapes every box but one
  // that contains fixed elements (a transform, filter, containment or a size container). With self, the element's own
  // overflow counts too, as it does for its text.
  const containsFixed = (style) =>
    style.transform !== "none" || style.perspective !== "none" || style.filter !== "none" || style.backdropFilter !== "none" ||
    /paint|layout|strict|content/.test(style.contain) || style.containerType !== "normal" || /transform|perspective|filter/.test(style.willChange);
  const clipsOf = (element, self) => {
    const found = [];
    let position = getComputedStyle(element).position;
    for (let box = self ? element : element.parentElement; box && box !== root; box = box.parentElement) {
      const style = getComputedStyle(box);
      if (box !== element) {
        const holds = position === "fixed" ? containsFixed(style) : position === "absolute" ? style.position !== "static" || containsFixed(style) : true;
        if (!holds) continue;
        position = style.position;
      }
      // Overflow doesn't apply to inline boxes or to boxes that generate none.
      if ((box === document.body && bodyIsViewport) || style.display === "inline" || style.display === "contents") continue;
      const paint = /paint|strict|content/.test(style.contain);
      const [x, y] = [paint || style.overflowX !== "visible", paint || style.overflowY !== "visible"];
      if (!x && !y) continue;
      const rect = box.getBoundingClientRect();
      // A transformed box draws its padding box at the same scale as its border box.
      const [sx, sy] = [box.offsetWidth ? rect.width / box.offsetWidth : 1, box.offsetHeight ? rect.height / box.offsetHeight : 1];
      const [left, top] = [rect.left + box.clientLeft * sx, rect.top + box.clientTop * sy];
      found.push({
        x,
        y,
        scrollX: /auto|scroll/.test(style.overflowX),
        scrollY: /auto|scroll/.test(style.overflowY),
        ellipsis: style.textOverflow === "ellipsis",
        clamp: (style.webkitLineClamp || "none") !== "none",
        width: rect.width,
        height: rect.height,
        left,
        top,
        right: left + box.clientWidth * sx,
        bottom: top + box.clientHeight * sy,
      });
    }
    return found;
  };
  const span = (box, axis) => (axis === "x" ? { left: box.left, right: box.right, top: -Infinity, bottom: Infinity } : { left: -Infinity, right: Infinity, top: box.top, bottom: box.bottom });

  const undecoded = [];
  if (media) {
    const images = [...document.images].filter((image) => {
      if (!visible(image)) return false;
      let shown = intersect(image.getBoundingClientRect(), capture);
      for (const box of clipsOf(image, false)) for (const axis of ["x", "y"]) if (box[axis]) shown = intersect(shown, span(box, axis));
      return shows(shown);
    });
    // A decode interrupted by a source change rejects once; a broken image rejects again.
    const settle = (image) => Promise.race([image.decode().then(() => null, (error) => error.message || error.name), new Promise((resolve) => setTimeout(resolve, 10000, "no decode within 10s"))]);
    const results = await Promise.all(images.map(async (image) => (await settle(image)) && settle(image)));
    images.forEach((image, index) => {
      if (results[index]) undecoded.push(`${(image.currentSrc || image.getAttribute("src") || "(no src)").slice(0, 120)} (${results[index]})`);
    });
  }

  const pen = document.createElement("canvas").getContext("2d");
  const touching = [];
  const clipped = [];
  // Report per heading, or per the nearest display-size block, so one placard is one finding.
  const owners = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.textContent.trim() || !parent || parent.closest("script, style, svg, noscript, template")) continue;
    const heading = parent.closest("h1, h2, h3");
    if ((!heading && parseFloat(getComputedStyle(parent).fontSize) < 28) || !visible(parent)) continue;
    const owner = heading ?? parent.closest("p, blockquote, li, dd, dt, figcaption, a, span, div") ?? parent;
    owners.set(owner, [...(owners.get(owner) ?? []), node]);
  }
  // Text below a viewport capture isn't in it; text off a side is, as a cut.
  const band = { left: -Infinity, right: Infinity, top: capture.top, bottom: capture.bottom };
  for (const [owner, nodes] of owners) {
    const glyphs = [];
    for (const node of nodes) {
      const style = getComputedStyle(node.parentElement);
      const boxes = clipsOf(node.parentElement, true);
      // A clipping box under 2px is a visually hidden label: its text is not drawn.
      if (boxes.some(({ width, height }) => width < 2 || height < 2)) continue;
      // On each axis, the innermost box that scrolls makes the text beyond it reachable, so no outer box or page side cuts
      // it there. It, and a box that truncates on purpose (text-overflow: ellipsis sideways, line-clamp downwards), hides
      // what lies past it, so that text isn't judged. Any other clipping box cuts.
      const hides = [band];
      const cuts = [];
      const reachable = { x: false, y: false };
      for (const box of boxes)
        for (const axis of ["x", "y"]) {
          if (!box[axis] || reachable[axis]) continue;
          if (box[axis === "x" ? "scrollX" : "scrollY"]) reachable[axis] = true;
          if (reachable[axis] || (axis === "x" ? box.ellipsis : box.clamp)) hides.push(span(box, axis));
          else cuts.push({ axis, ...span(box, axis) });
        }
      // The page scrolls down, and right as far as its overflow reaches.
      if (!reachable.x) cuts.push({ axis: "x", left: 0, right: reach });
      const font = (size) => `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
      pen.font = font(parseFloat(style.fontSize));
      for (let index = 0; index < node.textContent.length; index += 1) {
        const character = node.textContent[index];
        if (!character.trim()) continue;
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const box = range.getBoundingClientRect();
        if (!box.width || hides.some((area) => !shows(intersect(box, area)))) continue;
        let ink = pen.measureText(character);
        // The range box is the glyph's content area, the font's ascent plus descent at the scale it is drawn, so a
        // transformed glyph is measured again at the size it is drawn. Layout rounds font metrics: under 3% is no transform.
        const content = ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent;
        const scale = content ? box.height / content : 1;
        if (Math.abs(scale - 1) >= 0.03) {
          pen.font = font(parseFloat(style.fontSize) * scale);
          ink = pen.measureText(character);
          pen.font = font(parseFloat(style.fontSize));
        }
        const baseline = box.top + ink.fontBoundingBoxAscent;
        glyphs.push({
          character,
          left: box.left,
          right: box.right,
          baseline: Math.round(baseline),
          cuts,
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
      for (const edge of glyph.cuts)
        for (const [side, by] of edge.axis === "x" ? [["left", edge.left - glyph.ink.left], ["right", glyph.ink.right - edge.right]] : [["top", edge.top - glyph.ink.top], ["bottom", glyph.ink.bottom - edge.bottom]])
          if (by > cut.by) cut = { by, character: glyph.character, side };
    if (cut.character) clipped.push(`${name} "${cut.character}" by ${cut.by.toFixed(1)}px at the ${cut.side}`);
  }
  return { undecoded, touching, clipped };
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
      const { undecoded, touching, clipped } = await page.evaluate(inspect, { whole: fullPage, media: true });
      for (const image of undecoded) problems.push(`${label}: image did not decode: ${image}`);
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
        const { touching, clipped } = await page.evaluate(inspect, { whole: fullPage, media: false });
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
