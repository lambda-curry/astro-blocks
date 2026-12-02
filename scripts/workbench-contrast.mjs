// SBO-44: WCAG text contrast of every visible text element on a page in real Chrome, against the first opaque
// background up its ancestor chain. Skips aria-hidden decoration and disabled controls (WCAG 1.4.3 exempts both).
// Also checks non-text control edges (inputs, combobox shells, segment rows) against 3:1.
import { chromium } from "playwright-core";
const pages = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome" });
for (const path of pages) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`http://localhost:4400${path}`, { waitUntil: "networkidle" });
  await page.locator("[data-part='record'] [data-part='save']").first().click();
  const out = await page.evaluate(() => {
    // Any CSS colour (oklab, color(), rgb) resolved through a 1x1 canvas.
    const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const parse = (c) => {
      if (!c || c === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const bgOf = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c && c.a > 0.5) return c;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    };
    const seen = new Set();
    const rows = [];
    const walker = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      const el = t.parentElement;
      if (!el || !t.textContent.trim() || seen.has(el)) continue;
      seen.add(el);
      if (el.closest("[aria-hidden=true], [hidden], ui-drawer-content, ui-dialog-content, .fallback, .name, .announcer, .visually-hidden")) continue;
      if (el.closest("button:disabled, input:disabled, [disabled], label:has(input:disabled)")) continue;
      if (!el.getClientRects().length || getComputedStyle(el).visibility === "hidden") continue;
      const s = getComputedStyle(el);
      const fg = parse(s.color);
      const r = ratio(fg, bgOf(el));
      const size = parseFloat(s.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
      rows.push({ text: t.textContent.trim().slice(0, 28), r: Math.round(r * 100) / 100, need: large ? 3 : 4.5 });
    }
    const edges = [...document.querySelectorAll("main .input, main .combo, main .segment-row, main .control")]
      .filter((el) => el.getClientRects().length && !el.matches(":disabled"))
      .map((el) => {
        const s = getComputedStyle(el);
        const shadow = s.boxShadow === "none" ? null : s.boxShadow.replace(/\s-?[\d.]+px.*$/, "").replace(/^inset\s*/, "");
        const edge = parse(Number.parseFloat(s.borderBottomWidth) > 0 ? s.borderBottomColor : shadow ?? s.borderBottomColor);
        return { el: el.className.split(" ")[0], r: Math.round(ratio(edge, bgOf(el.parentElement)) * 100) / 100 };
      });
    return { rows, edges };
  });
  const fails = out.rows.filter((x) => x.r < x.need);
  const min = out.rows.reduce((m, x) => Math.min(m, x.r), 99);
  const edgeMin = out.edges.reduce((m, x) => Math.min(m, x.r), 99);
  console.log(`${path}: ${out.rows.length} text elements, min ${min}:1, ${fails.length} below AA; ${out.edges.length} control edges, min ${edgeMin}:1`);
  for (const f of fails.slice(0, 10)) console.log("   FAIL", JSON.stringify(f));
  for (const e of out.edges.filter((e) => e.r < 3).slice(0, 5)) console.log("   EDGE<3", JSON.stringify(e));
  await page.close();
}
await browser.close();
