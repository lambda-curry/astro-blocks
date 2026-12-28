// Render gallery canvases for visual review, plus the few checks a screenshot can't show.
// Usage: node scripts/screenshots.mjs [--base http://localhost:4321] [--themes default,paper,ink] [--out qa]
//          [--widths 390,1440] [--anchors] [--sheet] [--interact] [--stress] [--contrast] [--viewport]
//          [--compare <base-dir>] [--candidate <cand-dir>] [names...]
//   --widths    viewport widths to render; 390,768,1024,1440 covers the tablet steps, 320 is 1280px at 400% zoom
//   --anchors   capture the 10-block representative anchor set (navigation, openings, editorial, pricing, forms, filtering, compare, ending)
//   --sheet     one contact sheet per item (themes × widths) to look at
//   --compare   join this run's manifest (or --candidate) against a baseline manifest dir into Before | After compare.html (no pixel-diff gate)
//   --interact  at 390px: open and close popover and nav-drawer menus; at every width: keyboard focus is visible, targets are 44px
//   --stress    long real-world copy, a pasted URL and images that fail to load, then overflow, touching and clipped display text are checked and captured
//   Every capture first waits for the images it shows to decode (scrolling a full page so lazy images load), and
//   fails an image that never decodes. Display text (text in an h1–h3, and any text set at 28px or more) fails when
//   its stacked lines touch or when a glyph's ink is cut off by a clipping box or a page side. Both judge only what the
//   capture shows in the top document, and list what they can't model as "not judged" (see inspect below);
//   scripts/shots-probe.mjs proves them against a page of cases that must fire, stay silent or go unjudged.
//   --trace     print a line per inspected page (the probe uses it as a completion record)
//   --contrast  WCAG contrast of the token pairs blocks use, per theme
//   --css       extra CSS injected before capture, e.g. a site's tokens: --css ":root{--radius-sm:0px;--radius-lg:0px}"
//   --paths     check pages of any site instead of gallery canvases, e.g. an installed project: --base http://localhost:4400 --paths /,/square,/bare
// Uses installed Google Chrome (or CHROME_PATH) through playwright-core. Exits 1 when a check finds a problem.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { chromium } from "playwright-core";
import { ANCHOR_ITEMS, compareManifests } from "./screenshots-compare.mjs";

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
const compareBase = option("--compare", "");
const compareCandidate = option("--candidate", "");
const names = args.filter((arg) => !arg.startsWith("--"));

if (compareBase && compareCandidate) {
  const report = await compareManifests({ baseDir: compareBase, candidateDir: compareCandidate, outDir: out });
  console.log(`compared ${report.summary.total} cells (${report.summary.changed} visual shifts, ${report.summary.identical} identical, ${report.summary.added} new, ${report.summary.missing} missing) -> ${out}/compare.html`);
  if (report.integrityWarnings.length) {
    console.log(report.integrityWarnings.join("\n"));
    process.exitCode = 1;
  }
  process.exit();
}

const registry = JSON.parse(await readFile(new URL("../registry.json", import.meta.url), "utf8"));
const targets = paths
  ? paths.split(",")
  : flag("--anchors")
    ? ANCHOR_ITEMS
    : names.length
      ? names
      : registry.items.filter(({ categories }) => !categories?.includes("foundation")).map(({ name }) => name);
const slug = (name) => name.replace(/^\//, "").replace(/[^\w-]+/g, "-") || "index";
const widths = widthList.split(",").map((entry) => {
  // An empty entry (a trailing comma), a typo or an absurd number is a mistake, not a viewport.
  const width = Number(entry.trim());
  if (!/^\d+$/.test(entry.trim()) || !Number.isSafeInteger(width) || width < 1 || width > 10000) {
    console.error(`--widths takes whole pixel widths from 1 to 10000, such as 390,1440; got "${entry}"`);
    process.exit(2);
  }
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
const notes = [];
const shots = new Map();
const manifestCells = [];
const hashText = (value) => createHash("sha256").update(value).digest("hex").slice(0, 16);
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

// Two checks need the page itself. Both judge only what the capture shows (the whole scrollable page, or the first screen
// with --viewport) in the top document, in one space: viewport pixels at the top of the page.
// - An image that never decodes. Each image the capture shows, inside every box that clips it, is judged by its own
//   decode(); a full-page capture scrolls through the page first so lazy images start loading.
// - Display text (text in an h1–h3, and text at 28px or more, such as a wordmark or a quote placard) whose stacked lines
//   touch (a descender on one line against an accent or ascender on the next), or whose ink is cut off by a clipping box
//   or by a side of the page that can't be scrolled to. A canvas measures each grapheme's ink in its own font, size-adjust
//   and combining accents included, at the scale it is drawn on each axis.
// Geometry these checks don't model is reported as not judged, never guessed: a rotate, skew, flip, 3D transform or zoom
// on the element or any ancestor, clip-path or mask, vertical writing, SVG text, and iframe content.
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
  const scrollsX = !/hidden|clip/.test(viewportStyle.overflowX) && root.scrollWidth > root.clientWidth;
  const reach = scrollsX ? root.scrollWidth : root.clientWidth;
  const capture = { left: 0, top: 0, right: whole ? reach : root.clientWidth, bottom: whole ? root.scrollHeight : innerHeight };
  const everywhere = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
  const intersect = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const shows = (area) => area.right - area.left > 1 && area.bottom - area.top > 1;
  const span = (box, axis) => (axis === "x" ? { left: box.left, right: box.right, top: -Infinity, bottom: Infinity } : { left: -Infinity, right: Infinity, top: box.top, bottom: box.bottom });
  const boxOf = (element) => {
    while (element && getComputedStyle(element).display === "contents") element = element.parentElement;
    return element;
  };
  const notJudged = [];

  // The scale an element is drawn at on each axis, composed through itself and every ancestor, or the reason it can't be
  // judged: only positive, axis-aligned scale and translation (including a flat translateZ(0)) are modeled.
  const replaced = /^(IMG|VIDEO|CANVAS|IFRAME|EMBED|OBJECT|INPUT|svg)$/;
  const near = (value, target = 0) => Math.abs(value - target) < 1e-6;
  const drawn = (element) => {
    let [sx, sy] = [1, 1];
    for (let box = element; box; box = box.parentElement) {
      const style = getComputedStyle(box);
      if (style.display === "contents") continue;
      if (style.clipPath !== "none" || style.maskImage !== "none") return { reason: "clip-path or mask" };
      if (!near(parseFloat(style.zoom || "1"), 1)) return { reason: "zoom" };
      // Transforms don't apply to inline boxes.
      if (style.display === "inline" && !replaced.test(box.tagName)) continue;
      if (style.rotate !== "none") return { reason: "rotate" };
      if (style.translate !== "none" && !near(parseFloat(style.translate.split(" ")[2] ?? "0"))) return { reason: "3D transform" };
      if (style.scale !== "none") {
        const [x, y = x, z = 1] = style.scale.split(" ").map(Number);
        if (!near(z, 1)) return { reason: "3D transform" };
        if (x <= 0 || y <= 0) return { reason: "flip" };
        [sx, sy] = [sx * x, sy * y];
      }
      if (style.transform !== "none") {
        const m = new DOMMatrixReadOnly(style.transform);
        const flat = m.is2D || ([m.m13, m.m14, m.m23, m.m24, m.m31, m.m32, m.m34, m.m43].every((value) => near(value)) && near(m.m33, 1) && near(m.m44, 1));
        if (!flat) return { reason: "3D transform" };
        if (!near(m.b) || !near(m.c)) return { reason: "rotate or skew" };
        if (m.a <= 0 || m.d <= 0) return { reason: "flip" };
        [sx, sy] = [sx * m.a, sy * m.d];
      }
    }
    return { sx, sy };
  };

  // The boxes that clip an element, innermost first, as padding boxes in viewport pixels. They follow its containing
  // blocks: an absolutely positioned element escapes static boxes, and a fixed one escapes every box but one that holds
  // fixed descendants (a transform, perspective, filter, layout or paint containment, preserve-3d, or will-change of
  // those). A query container (container-type) holds neither. With self, the element's own overflow counts too, as it
  // does for its text.
  const holdsFixed = (style) =>
    style.transform !== "none" || style.translate !== "none" || style.rotate !== "none" || style.scale !== "none" || style.perspective !== "none" ||
    style.filter !== "none" || style.backdropFilter !== "none" || style.transformStyle === "preserve-3d" || /layout|paint|strict|content/.test(style.contain) ||
    /transform|translate|rotate|scale|perspective|filter/.test(style.willChange);
  const clipsOf = (element, self) => {
    const found = [];
    let position = getComputedStyle(element).position;
    for (let box = self ? element : element.parentElement; box && box !== root; box = box.parentElement) {
      const style = getComputedStyle(box);
      // A box-less element neither clips nor contains.
      if (style.display === "contents") continue;
      if (box !== element) {
        const holds = position === "fixed" ? holdsFixed(style) : position === "absolute" ? style.position !== "static" || holdsFixed(style) : true;
        if (!holds) continue;
        position = style.position;
      }
      // Overflow doesn't apply to inline boxes.
      if ((box === document.body && bodyIsViewport) || style.display === "inline") continue;
      const paint = /paint|strict|content/.test(style.contain);
      const [x, y] = [paint || style.overflowX !== "visible", paint || style.overflowY !== "visible"];
      if (!x && !y) continue;
      const { sx = 1, sy = 1 } = drawn(box);
      const rect = box.getBoundingClientRect();
      // The padding box, from the exact border box: borders, and a scrollbar gutter, which layout reports only in whole
      // pixels (an overlay scrollbar takes none).
      const [left, right, top, bottom] = ["Left", "Right", "Top", "Bottom"].map((side) => parseFloat(style[`border${side}Width`]) || 0);
      const gutter = (size) => (size > 2 ? size : 0);
      const [gutterX, gutterY] = [gutter(box.offsetWidth - box.clientWidth - left - right), gutter(box.offsetHeight - box.clientHeight - top - bottom)];
      found.push({
        x,
        y,
        // A scroll container whose content overflows it on an axis lets a visitor reach that content; one with nothing to
        // scroll clips like any other box.
        scrollX: /auto|scroll/.test(style.overflowX) && box.scrollWidth > box.clientWidth,
        scrollY: /auto|scroll/.test(style.overflowY) && box.scrollHeight > box.clientHeight,
        ellipsis: style.textOverflow === "ellipsis",
        clamp: (style.webkitLineClamp || "none") !== "none",
        width: rect.width,
        height: rect.height,
        left: rect.left + left * sx,
        top: rect.top + top * sy,
        right: rect.right - (right + gutterX) * sx,
        bottom: rect.bottom - (bottom + gutterY) * sy,
      });
    }
    return found;
  };

  for (const frame of document.querySelectorAll("iframe"))
    if (frame.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && shows(intersect(frame.getBoundingClientRect(), capture)))
      notJudged.push(`iframe content ${(frame.getAttribute("src") || frame.getAttribute("title") || "(srcdoc)").slice(0, 80)}`);

  const undecoded = [];
  let judgedImages = 0;
  if (media) {
    const images = [];
    for (const image of document.images) {
      if (!image.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true })) continue;
      let shown = intersect(image.getBoundingClientRect(), capture);
      if (!shows(shown)) continue;
      const shape = drawn(image);
      const source = (image.currentSrc || image.getAttribute("src") || "(no src)").slice(0, 120);
      if (shape.reason) {
        notJudged.push(`image ${source} (${shape.reason})`);
        continue;
      }
      for (const box of clipsOf(image, false)) for (const axis of ["x", "y"]) if (box[axis]) shown = intersect(shown, span(box, axis));
      if (shows(shown)) images.push(image);
    }
    // A decode interrupted by a source change rejects once; a broken image rejects again.
    const settle = (image) => Promise.race([image.decode().then(() => null, (error) => error.message || error.name), new Promise((resolve) => setTimeout(resolve, 10000, "no decode within 10s"))]);
    judgedImages = images.length;
    const results = await Promise.all(images.map(async (image) => (await settle(image)) && settle(image)));
    images.forEach((image, index) => {
      if (results[index]) undecoded.push(`${(image.currentSrc || image.getAttribute("src") || "(no src)").slice(0, 120)} (${results[index]})`);
    });
  }

  const pen = document.createElement("canvas").getContext("2d");
  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const touching = [];
  const clipped = [];
  // Report per heading, or per the nearest display-size block, so one placard is one finding.
  const owners = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.textContent.trim() || !parent || parent.closest("script, style, noscript, template, title")) continue;
    const style = getComputedStyle(parent);
    const heading = parent.closest("h1, h2, h3");
    if (!heading && parseFloat(style.fontSize) < 28) continue;
    // Drawn text has laid-out boxes of its own, is visible, and sits in a box that isn't transparent; a box-less
    // (display: contents) wrapper passes its text to the nearest box.
    const range = document.createRange();
    range.selectNodeContents(node);
    if (![...range.getClientRects()].some(({ width, height }) => width > 0 && height > 0) || style.visibility !== "visible") continue;
    const box = boxOf(parent);
    if (!box?.checkVisibility({ opacityProperty: true, contentVisibilityAuto: true })) continue;
    const owner = heading ?? parent.closest("p, blockquote, li, dd, dt, figcaption, a, span, div") ?? parent;
    owners.set(owner, [...(owners.get(owner) ?? []), node]);
  }
  // Text below a viewport capture isn't in it, nor is text a visitor scrolls sideways to reach; text off a side that
  // can't be scrolled to is, as a cut.
  const band = { left: -Infinity, right: !whole && scrollsX ? root.clientWidth : Infinity, top: capture.top, bottom: capture.bottom };
  for (const [owner, nodes] of owners) {
    const name = `"${(owner.innerText ?? owner.textContent).trim().replace(/\s+/g, " ").slice(0, 32)}"`;
    // A clipping box under 2px is a visually hidden label: its text is not drawn, whatever else clips it.
    const parts = nodes.map((node) => ({ node, box: boxOf(node.parentElement) })).filter(({ box }) => !clipsOf(box, true).some(({ width, height }) => width < 2 || height < 2));
    if (!parts.length) continue;
    const reason = parts
      .map(({ node, box }) => (node.parentElement.closest("svg") ? "SVG text" : getComputedStyle(node.parentElement).writingMode !== "horizontal-tb" ? "vertical writing" : drawn(box).reason))
      .find(Boolean);
    if (reason) {
      notJudged.push(`display text ${name} (${reason})`);
      continue;
    }
    const glyphs = [];
    let previous = "";
    for (const { node, box } of parts) {
      const style = getComputedStyle(node.parentElement);
      const { sx, sy } = drawn(box);
      const boxes = clipsOf(box, true);
      // A box that truncates on purpose (text-overflow: ellipsis sideways, line-clamp downwards) or that a visitor can
      // scroll hides what lies past it, so that text isn't judged. Any other clipping box, and a page side that can't be
      // scrolled to, cuts.
      const hides = [band];
      const cuts = [{ axis: "x", left: 0, right: reach, top: -Infinity, bottom: Infinity }];
      for (const clip of boxes)
        for (const axis of ["x", "y"]) {
          if (!clip[axis]) continue;
          if (clip[axis === "x" ? "scrollX" : "scrollY"] || (axis === "x" ? clip.ellipsis : clip.clamp)) hides.push(span(clip, axis));
          else cuts.push({ axis, ...span(clip, axis) });
        }
      // Where nothing around the text leaves room in the capture (a clip box below a viewport capture), it isn't shown.
      if (!shows([...hides, ...cuts].reduce(intersect, everywhere))) continue;
      const size = parseFloat(style.fontSize);
      // Measure what is painted: the canvas gets the text's font-variant-caps, font-stretch and language, and each
      // grapheme goes through the computed text-transform first (uppercase "M", not the source "m").
      const lang = node.parentElement.closest("[lang]")?.lang || undefined;
      const stretches = { "50%": "ultra-condensed", "62.5%": "extra-condensed", "75%": "condensed", "87.5%": "semi-condensed", "112.5%": "semi-expanded", "125%": "expanded", "150%": "extra-expanded", "200%": "ultra-expanded" };
      const measure = (text, px) => {
        pen.font = `${style.fontStyle} ${style.fontWeight} ${px}px ${style.fontFamily}`;
        pen.fontVariantCaps = style.fontVariantCaps;
        pen.fontStretch = stretches[style.fontStretch] ?? "normal";
        if ("lang" in pen) pen.lang = lang ?? "inherit";
        return pen.measureText(text);
      };
      const transforms = style.textTransform.split(" ");
      const painted = (segment, index) => {
        let text = segment;
        if (transforms.includes("uppercase")) text = text.toLocaleUpperCase(lang);
        else if (transforms.includes("lowercase")) text = text.toLocaleLowerCase(lang);
        // capitalize: the first letter of each word, a word starting after anything that isn't a letter or digit.
        else if (transforms.includes("capitalize") && !/[\p{L}\p{N}]/u.test(index ? node.textContent[index - 1] : previous)) text = text.toLocaleUpperCase(lang);
        if (transforms.includes("full-width")) text = [...text].map((c) => (c === " " ? "\u3000" : c > " " && c <= "~" ? String.fromCodePoint(c.codePointAt(0) + 0xfee0) : c)).join("");
        return text;
      };
      // Layout places the baseline the font's ascent below the top of the text's box, at the scale it is drawn.
      const ascent = measure("H", size).fontBoundingBoxAscent * sy;
      for (const { segment, index } of graphemes.segment(node.textContent)) {
        if (!segment.trim()) continue;
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + segment.length);
        const glyph = range.getBoundingClientRect();
        if (!glyph.width || hides.some((area) => !shows(intersect(glyph, area)))) continue;
        // Ink is measured at the size drawn on each axis, so canvas hinting matches the screen.
        const shown = painted(segment, index);
        const across = measure(shown, size * sx);
        const down = sx === sy ? across : measure(shown, size * sy);
        const baseline = glyph.top + ascent;
        glyphs.push({
          character: shown,
          left: glyph.left,
          right: glyph.right,
          baseline: Math.round(baseline),
          cuts,
          ink: { left: glyph.left - across.actualBoundingBoxLeft, right: glyph.left + across.actualBoundingBoxRight, top: baseline - down.actualBoundingBoxAscent, bottom: baseline + down.actualBoundingBoxDescent },
        });
      }
      previous = node.textContent.slice(-1);
    }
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
  const unjudgedText = notJudged.filter((note) => note.startsWith("display text")).length;
  return { undecoded, touching, clipped, notJudged, judged: `${owners.size - unjudgedText} display texts, ${judgedImages} images` };
};

for (const viewport of widths) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  for (const name of targets) {
    for (const theme of themes) {
      const label = `${name} ${theme} ${viewport.width}`;
      const cellProblems = [];
      const recordProblem = (msg) => {
        problems.push(msg);
        cellProblems.push(msg);
      };
      const response = await open(page, name, theme);
      if (response?.status() !== 200) recordProblem(`${label}: HTTP ${response?.status() ?? 0}`);
      const activeTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme") || document.documentElement.getAttribute("data-style") || "default");
      if (!paths && theme !== "default" && activeTheme !== theme) recordProblem(`${label}: requested theme "${theme}" fell back to "${activeTheme}"`);
      const overflow = await overflowOf(page);
      if (overflow > 0) recordProblem(`${label}: ${overflow}px horizontal overflow`);
      for (const day of await page.evaluate(clippedDayLinks)) recordProblem(`${label}: clipped day link "${day}"`);
      const { undecoded, touching, clipped, notJudged, judged } = await page.evaluate(inspect, { whole: fullPage, media: true });
      for (const image of undecoded) recordProblem(`${label}: image did not decode: ${image}`);
      for (const note of notJudged) notes.push(`${label}: not judged: ${note}`);
      if (flag("--trace")) console.log(`${label}: inspected ${judged}, ${notJudged.length} not judged`);
      for (const touch of touching) recordProblem(`${label}: display text lines touch: ${touch}`);
      for (const cut of clipped) recordProblem(`${label}: display text clipped: ${cut}`);
      const pageText = await page.evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ").trim());
      const path = `${out}/${slug(name)}-${theme}-${viewport.width}.png`;
      await page.screenshot({ path, fullPage });
      shots.set(`${name}|${theme}|${viewport.width}`, path);
      const cellEntry = {
        item: name,
        theme,
        key: `${viewport.width}`,
        file: basename(path),
        width: viewport.width,
        activeTheme,
        httpStatus: response?.status() ?? 0,
        overflow,
        textHash: hashText(pageText),
        notJudgedCount: notJudged.length,
        problems: [...cellProblems],
      };
      manifestCells.push(cellEntry);
      const recordCellProblem = (msg) => {
        problems.push(msg);
        cellEntry.problems.push(msg);
      };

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
        for (const control of controls) recordCellProblem(`${label}: target under 44px: ${control}`);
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
          if (shown.equals(await page.screenshot())) recordCellProblem(`${label}: no visible focus on "${focused}"`);
        }
        if (viewport.width === 390 && (await page.$("[popovertarget]"))) {
          const menuProblems = [];
          await page.click("[popovertarget]");
          await page.waitForTimeout(300);
          const open = await page.evaluate(() => Boolean(document.querySelector(":popover-open")));
          if (!open) {
            problems.push(`${label}: menu did not open`);
            menuProblems.push(`${label}: menu did not open`);
          }
          const menuPath = `${out}/${slug(name)}-${theme}-390-menu-popover.png`;
          await page.screenshot({ path: menuPath });
          shots.set(`${name}|${theme}|menu-popover`, menuPath);
          const menuText = await page.evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ").trim());
          await page.keyboard.press("Escape");
          if (await page.evaluate(() => Boolean(document.querySelector(":popover-open")))) {
            problems.push(`${label}: Escape did not close the menu`);
            menuProblems.push(`${label}: Escape did not close the menu`);
          }
          manifestCells.push({
            item: name,
            theme,
            key: "menu-popover",
            file: basename(menuPath),
            width: 390,
            activeTheme,
            httpStatus: response?.status() ?? 0,
            overflow: 0,
            textHash: hashText(menuText),
            notJudgedCount: 0,
            problems: menuProblems,
          });
        }
        // nav-drawer menus (@ui-sdk/web drawer): the first visible menu button opens a modal sheet that Escape closes.
        const drawerButton = viewport.width === 390 ? await page.$(".nav-drawer .nd-trigger:visible") : null;
        if (drawerButton) {
          const menuProblems = [];
          await drawerButton.click();
          await page.waitForTimeout(700);
          const open = await page.evaluate(() => Boolean(document.querySelector("ui-drawer-content[data-open]")));
          if (!open) {
            problems.push(`${label}: drawer did not open`);
            menuProblems.push(`${label}: drawer did not open`);
          }
          const menuPath = `${out}/${slug(name)}-${theme}-390-menu-drawer.png`;
          await page.screenshot({ path: menuPath });
          shots.set(`${name}|${theme}|menu-drawer`, menuPath);
          const menuText = await page.evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ").trim());
          await page.keyboard.press("Escape");
          await page.waitForTimeout(700);
          if (await page.evaluate(() => Boolean(document.querySelector("ui-drawer-content[data-open]")))) {
            problems.push(`${label}: Escape did not close the drawer`);
            menuProblems.push(`${label}: Escape did not close the drawer`);
          }
          manifestCells.push({
            item: name,
            theme,
            key: "menu-drawer",
            file: basename(menuPath),
            width: 390,
            activeTheme,
            httpStatus: response?.status() ?? 0,
            overflow: 0,
            textHash: hashText(menuText),
            notJudgedCount: 0,
            problems: menuProblems,
          });
        }
      }

      if (flag("--stress")) {
        const stressProblems = [];
        const recordStressProblem = (msg) => {
          problems.push(msg);
          stressProblems.push(msg);
        };
        const stressResponse = await open(page, name, theme);
        if (stressResponse?.status() !== 200) recordStressProblem(`${label} (stress): HTTP ${stressResponse?.status() ?? 0}`);
        const stressActiveTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme") || document.documentElement.getAttribute("data-style") || "default");
        if (!paths && theme !== "default" && stressActiveTheme !== theme) {
          recordStressProblem(`${label} (stress): requested theme "${theme}" fell back to "${stressActiveTheme}"`);
        }
        await page.evaluate(stress);
        const stressed = await overflowOf(page);
        if (stressed > 0) recordStressProblem(`${label}: ${stressed}px horizontal overflow with long copy`);
        for (const day of await page.evaluate(clippedDayLinks)) recordStressProblem(`${label}: clipped day link with long copy "${day}"`);
        // The stress pass breaks every image on purpose, so only the text is checked here.
        const { touching, clipped, notJudged: stressNotJudged } = await page.evaluate(inspect, { whole: fullPage, media: false });
        for (const touch of touching) recordStressProblem(`${label}: display text lines touch with long copy: ${touch}`);
        for (const cut of clipped) recordStressProblem(`${label}: display text clipped with long copy: ${cut}`);
        const stressedText = await page.evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ").trim());
        const stressPath = `${out}/${slug(name)}-${theme}-${viewport.width}-stress.png`;
        await page.screenshot({ path: stressPath, fullPage });
        shots.set(`${name}|${theme}|${viewport.width}-stress`, stressPath);
        manifestCells.push({
          item: name,
          theme,
          key: `${viewport.width}-stress`,
          file: basename(stressPath),
          width: viewport.width,
          activeTheme: stressActiveTheme,
          httpStatus: stressResponse?.status() ?? 0,
          overflow: stressed,
          textHash: hashText(stressedText),
          notJudgedCount: stressNotJudged.length,
          problems: stressProblems,
        });
      }
    }
  }
  await page.close();
}

const globalProblems = [];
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
    const contrastResponse = await open(page, targets[0], theme);
    if (contrastResponse?.status() !== 200) {
      const msg = `contrast ${theme}: HTTP ${contrastResponse?.status() ?? 0}`;
      problems.push(msg);
      globalProblems.push(msg);
    }
    const contrastActiveTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme") || document.documentElement.getAttribute("data-style") || "default");
    if (!paths && theme !== "default" && contrastActiveTheme !== theme) {
      const msg = `contrast ${theme}: requested theme "${theme}" fell back to "${contrastActiveTheme}"`;
      problems.push(msg);
      globalProblems.push(msg);
    }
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
    for (const { pair, ratio, minimum } of ratios) {
      if (ratio < minimum) {
        const msg = `contrast ${theme}: ${pair} is ${ratio}, needs ${minimum}`;
        problems.push(msg);
        globalProblems.push(msg);
      }
    }
  }
  await page.close();
}

if (flag("--sheet")) {
  // One image per item: a row per theme, phone beside desktop (and the open menu, long copy when captured).
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  for (const name of targets) {
    const cells = [];
    for (const theme of themes)
      for (const key of [...widths.map(({ width }) => `${width}`), "menu-popover", "menu-drawer", ...widths.map(({ width }) => `${width}-stress`)]) {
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
await writeFile(
  `${out}/manifest.json`,
  JSON.stringify(
    {
      schemaVersion: 1,
      capturedAt: new Date().toISOString(),
      base,
      isPathsMode: Boolean(paths),
      themes,
      widths: widths.map(({ width }) => width),
      anchors: flag("--anchors"),
      items: targets,
      globalProblems,
      problems: [...problems],
      cells: manifestCells,
    },
    null,
    2,
  ) + "\n",
);
if (compareBase) {
  const report = await compareManifests({ baseDir: compareBase, candidateDir: out, outDir: out });
  console.log(`compared ${report.summary.total} cells (${report.summary.changed} visual shifts, ${report.summary.identical} identical, ${report.summary.added} new, ${report.summary.missing} missing) -> ${out}/compare.html`);
  for (const warning of report.integrityWarnings) problems.push(`compare: ${warning}`);
}
console.log(`captured ${shots.size} screenshots in ${out}/${flag("--sheet") ? ` and ${targets.length} contact sheets` : ""}`);
// Geometry the image and display-text checks don't model is listed, never guessed; it doesn't fail the run.
if (notes.length) console.log(`${notes.join("\n")}\nnot judged: ${notes.length}`);
if (problems.length) {
  console.log(problems.join("\n"));
  process.exitCode = 1;
}
