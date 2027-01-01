// On-demand Chromium check for the drawn arrows in Button (quiet), FormStatus, NavDrawer and Pager.
// CHROME_PATH=<chrome or headless shell> node --test scripts/shared-icons.test.mjs
// SHARED_ICONS_SHOTS=<dir> also writes the screenshots it inspects.
// SHARED_ICONS_BROWSERS=chromium,webkit adds WebKit (PLAYWRIGHT_BROWSERS_PATH=<dir> npx playwright-core install webkit).
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { chromium, webkit } from "playwright-core";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHOTS_ROOT = process.env.SHARED_ICONS_SHOTS;
const ENGINES = (process.env.SHARED_ICONS_BROWSERS ?? "chromium").split(",");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const ARROWS = /[←→↑↓↖↗↘↙]/;

function serveDir(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      let rel = url.pathname;
      if (!extname(rel)) rel = rel.endsWith("/") ? `${rel}index.html` : `${rel}/index.html`;
      try {
        const body = await readFile(join(rootDir, rel));
        res.writeHead(200, { "content-type": MIME[extname(rel)] ?? "application/octet-stream" });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end("Not found");
      }
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const page = (dir) => `---
import Button from "../components/ui/Button.astro";
import FormStatus from "../components/ui/FormStatus.astro";
import NavDrawer from "../components/ui/NavDrawer.astro";
import Pager from "../components/ui/Pager.astro";
import "../styles/tokens.css";
const links = [
  { label: "Menu of the day", href: "/menu", hint: "Served until 3 pm" },
  { label: "Book a table", href: "https://example.com/book", target: "_blank" },
];
---
<!doctype html><html lang="${dir === "rtl" ? "ar" : "en"}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Icons ${dir}</title></head>
<body style="margin:0;padding:1rem;font-family:system-ui,sans-serif;display:grid;gap:1.25rem">
  <header style="display:flex;justify-content:flex-end"><NavDrawer links={links} action={{ label: "Reserve", href: "/reserve" }} title="Menu" /></header>
  <main id="main">
    <h1>Icons</h1>
    <section id="buttons" style="display:grid;gap:0.5rem;justify-items:start">
      <Button id="q-link" variant="quiet" href="/story">Read more</Button>
      <Button id="q-button" variant="quiet" type="submit">Cancel this hold</Button>
      <Button id="q-sm" variant="quiet" size="sm" href="/story">Small quiet</Button>
      <Button id="q-lg" variant="quiet" size="lg" href="/story">Large quiet</Button>
      <Button id="q-disabled" variant="quiet" disabled>Disabled quiet</Button>
      <Button id="q-aria-disabled" variant="quiet" href="/story" aria-disabled="true">Aria-disabled quiet</Button>
      <Button id="solid" href="/story">Solid has no arrow</Button>
      <Button id="outline" variant="outline" href="/story">Outline has no arrow</Button>
      <div style="--action-icon: '↗'"><Button id="q-glyph" variant="quiet" href="/story">Custom glyph</Button></div>
      <div style="--action-icon: ''"><Button id="q-empty" variant="quiet" href="/story">Empty string</Button></div>
      <div style="--action-icon: none"><Button id="q-none" variant="quiet" href="/story">Keyword none</Button></div>
      <div style="--action-icon: '›'"><div style="--action-icon: initial"><Button id="q-initial" variant="quiet" href="/story">Initial restores</Button></div></div>
    </section>
    <section id="status" style="display:grid;gap:1rem;margin-block:1rem">
      <FormStatus id="fs-sent" state="sent" title="Request received" text="We will reply within a day." next={["We read it", "We reply"]} action={{ label: "Back to the menu", href: "/menu" }} />
      <FormStatus id="fs-invalid" state="invalid" title="Check 2 answers" errors={[{ label: "Enter an email address", href: "#email" }, { label: "Choose a date", href: "#date" }]} />
      <div style="--action-icon: '↗'"><FormStatus id="fs-glyph" state="sent" title="Sent" action={{ label: "Return", href: "/menu" }} /></div>
    </section>
    <section id="pagers" style="display:grid;gap:1rem">
      <div id="pg-numbered"><Pager current={4} total={12} href="/journal/page/{n}/" firstHref="/journal/" /></div>
      <div id="pg-sequence"><Pager previous={{ label: "Lesson 3: Folding the signatures", href: "/l3" }} next={{ label: "Lesson 5: Sewing", href: "/l5" }} /></div>
    </section>
  </main>
</body></html>`;


test("shared drawn arrows: default, RTL, hover, disabled, --action-icon override, forced colors, accessible names", async () => {
  const prevCwd = process.cwd();
  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-icons-")));
  let server;
  let browser;
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    for (const d of ["src/pages", "src/components/ui", "src/styles"]) await mkdir(join(dir, d), { recursive: true });
    await copyFile(join(ROOT, "src/styles/tokens.css"), join(dir, "src/styles/tokens.css"));
    for (const f of ["Button", "FormStatus", "NavDrawer", "Pager"]) await copyFile(join(ROOT, `src/components/ui/${f}.astro`), join(dir, `src/components/ui/${f}.astro`));
    await writeFile(join(dir, "src/pages/ltr.astro"), page("ltr"));
    await writeFile(join(dir, "src/pages/rtl.astro"), page("rtl"));
    process.chdir(dir);
    await build({ root: dir, logLevel: "silent" });
    const srv = await serveDir(join(dir, "dist"));
    server = srv.server;
    for (const engine of ENGINES) {
    browser = engine === "webkit" ? await webkit.launch() : await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
    const SHOTS = SHOTS_ROOT && (engine === "chromium" ? SHOTS_ROOT : join(SHOTS_ROOT, engine));
    if (SHOTS) await mkdir(SHOTS, { recursive: true });

    // What each quiet action draws: the SVG when its box has size, the glyph when ::after has content.
    const probe = (p, selector) =>
      p.locator(selector).evaluate((el) => {
        const arrow = el.querySelector(".ab-arrow");
        const svg = arrow?.querySelector("svg");
        const r = arrow?.getBoundingClientRect();
        const content = getComputedStyle(el, "::after").content;
        const glyph = content.match(/^"([^"]*)"/)?.[1] ?? "";
        return { drawn: Boolean(r && r.width > 0 && r.height > 0), glyph, size: r ? [r.width, r.height] : null, scale: svg ? getComputedStyle(svg).scale : null, name: el.textContent.trim() };
      });

    for (const dirName of ["ltr", "rtl"]) {
      const rtl = dirName === "rtl";
      for (const viewport of [{ width: 1280, height: 800, tag: "desktop" }, { width: 390, height: 844, tag: "mobile" }]) {
        const label = `${engine} ${dirName} ${viewport.tag}`;
        const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
        const p = await ctx.newPage();
        await p.goto(`${srv.base}/${dirName}/`, { waitUntil: "networkidle" });

        // Button: default drawn arrow, mirrored in RTL, one arrow only, name unchanged.
        for (const sel of ["#q-link", "#q-button", "#q-sm", "#q-lg", "#q-disabled", "#q-aria-disabled", "#q-initial", "#fs-sent .ab-button"]) {
          const id = sel;
          const r = await probe(p, sel);
          assert.equal(r.drawn, true, `${label} ${id}: drawn arrow has size`);
          assert.equal(r.glyph, "", `${label} ${id}: no text glyph beside the drawing`);
          assert.ok(r.size[0] > 10 && Math.abs(r.size[0] - r.size[1]) < 0.5, `${label} ${id}: arrow box is square and readable (${r.size})`);
          assert.equal(r.scale, rtl ? "-1 1" : "none", `${label} ${id}: mirrored only in rtl`);
          assert.ok(!ARROWS.test(r.name), `${label} ${id}: name carries no arrow glyph (${r.name})`);
        }
        assert.equal((await probe(p, "#q-link")).name, "Read more");
        assert.equal((await probe(p, "#q-button")).name, "Cancel this hold");

        // Overrides: a glyph replaces the drawing (never both), "" and none draw nothing.
        const glyph = await probe(p, "#q-glyph");
        assert.equal(glyph.drawn, false, `${label}: --action-icon glyph collapses the drawing`);
        assert.equal(glyph.glyph, "↗", `${label}: --action-icon glyph renders once in ::after`);
        assert.ok(!ARROWS.test(glyph.name), `${label}: glyph is not in the accessible text`);
        for (const id of ["q-empty", "q-none"]) {
          const r = await probe(p, `#${id}`);
          assert.equal(r.drawn, false, `${label} ${id}: no drawing`);
          assert.equal(r.glyph, "", `${label} ${id}: no glyph`);
        }
        // The glyph sits one gap after the label, as the drawing does (no doubled gap from the collapsed box).
        const gaps = await p.evaluate(() => {
          const gapOf = (id) => {
            const el = document.getElementById(id);
            const range = document.createRange();
            range.selectNodeContents(el.firstChild);
            const text = range.getBoundingClientRect();
            const after = el.querySelector(".ab-arrow");
            const arrow = after.getBoundingClientRect();
            const el2 = el.getBoundingClientRect();
            return { text: [text.left, text.right], arrow: [arrow.left, arrow.right], el: [el2.left, el2.right], gap: parseFloat(getComputedStyle(el).columnGap) };
          };
          return { plain: gapOf("q-link"), glyph: gapOf("q-glyph") };
        });
        const inline = (g) => (rtl ? g.text[0] - g.arrow[1] : g.arrow[0] - g.text[1]);
        assert.ok(Math.abs(inline(gaps.plain) - gaps.plain.gap) < 1, `${label}: drawn arrow sits one gap from the label`);
        // Width of the action: the glyph's is label + gap + glyph, not label + two gaps.
        const widths = await p.evaluate(() => {
          const w = (id) => document.getElementById(id).getBoundingClientRect().width;
          const range = document.createRange();
          range.selectNodeContents(document.getElementById("q-glyph").firstChild);
          return { whole: w("q-glyph"), label: range.getBoundingClientRect().width, gap: parseFloat(getComputedStyle(document.getElementById("q-glyph")).columnGap) };
        });
        assert.ok(widths.whole - widths.label - widths.gap < widths.gap * 2, `${label}: custom glyph keeps one gap (${JSON.stringify(widths)})`);

        // Solid and outline carry no drawn arrow.
        for (const id of ["solid", "outline"]) assert.equal(await p.locator(`#${id} .ab-arrow`).count(), 0, `${label} ${id}: no arrow`);

        // Position: the arrow follows the label in reading order and centres on its line.
        const geo = await p.evaluate(() => {
          const el = document.getElementById("q-link");
          const range = document.createRange();
          range.selectNodeContents(el.firstChild);
          const t = range.getBoundingClientRect();
          const a = el.querySelector(".ab-arrow").getBoundingClientRect();
          return { t: [t.left, t.top, t.width, t.height], a: [a.left, a.top, a.width, a.height] };
        });
        assert.ok(rtl ? geo.a[0] < geo.t[0] : geo.a[0] > geo.t[0], `${label}: arrow follows the label in reading order`);
        assert.ok(Math.abs(geo.a[1] + geo.a[3] / 2 - (geo.t[1] + geo.t[3] / 2)) < 2.5, `${label}: arrow centred on the label line`);

        // Hover nudges toward the reading direction; disabled does not.
        const nudge = async (selector) => {
          await p.locator(selector).hover();
          return p.locator(selector).evaluate((el) => parseFloat(getComputedStyle(el.querySelector(".ab-arrow")).translate) || 0);
        };
        if (viewport.tag === "desktop") {
          const moved = await nudge("#q-link");
          assert.ok(rtl ? moved < -1 : moved > 1, `${label}: hover nudges toward the end (${moved})`);
          const glyphMoved = await (async () => {
            await p.locator("#q-glyph").hover();
            return p.locator("#q-glyph").evaluate((el) => parseFloat(getComputedStyle(el, "::after").translate) || 0);
          })();
          assert.ok(rtl ? glyphMoved < -1 : glyphMoved > 1, `${label}: glyph nudges toward the end (${glyphMoved})`);
          const still = await nudge("#q-aria-disabled");
          assert.equal(still, 0, `${label}: aria-disabled quiet does not nudge`);
          await p.locator("#q-disabled").hover({ force: true });
          assert.equal(await p.locator("#q-disabled").evaluate((el) => parseFloat(getComputedStyle(el.querySelector(".ab-arrow")).translate) || 0), 0, `${label}: disabled quiet does not nudge`);
          await p.mouse.move(0, 0);
        }
        const disabledColor = await p.locator("#q-disabled").evaluate((el) => ({ text: getComputedStyle(el).color, stroke: getComputedStyle(el.querySelector("svg")).stroke }));
        assert.equal(disabledColor.stroke, disabledColor.text, `${label}: disabled arrow takes the muted text color`);

        // FormStatus: the receipt's quiet action inherits the drawing; the summary's links carry none; a glyph override holds.
        assert.equal(await p.locator("#fs-sent .ab-arrow").count(), 1, `${label}: sent receipt action draws one arrow`);
        assert.equal(await p.locator("#fs-invalid .ab-arrow").count(), 0, `${label}: invalid summary draws none`);
        const fsGlyph = await probe(p, "#fs-glyph .ab-button");
        assert.equal(fsGlyph.drawn, false, `${label}: FormStatus honours --action-icon (no drawing)`);
        assert.equal(fsGlyph.glyph, "↗", `${label}: FormStatus shows the glyph once`);
        for (const id of ["fs-sent", "fs-invalid", "fs-glyph"]) assert.ok(!ARROWS.test(await p.locator(`#${id}`).evaluate((el) => el.textContent)), `${label} ${id}: text carries no arrow glyph`);
        assert.equal(await p.locator("#fs-sent").getByRole("link", { name: "Back to the menu", exact: true }).count(), 1, `${label}: receipt link name unchanged`);

        // Pager: numbered and sequence, arrow points toward the edge it names, names unchanged.
        const pager = await p.evaluate(() => {
          const read = (root) =>
            [...document.querySelectorAll(`${root} a[rel]`)].map((a) => {
              const arrow = a.querySelector(".arrow");
              const svg = arrow.querySelector("svg");
              const r = svg.getBoundingClientRect();
              const text = [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim() || a.querySelector(".kicker")?.textContent.trim();
              return { rel: a.rel, name: a.textContent.replace(/\s+/g, " ").trim(), d: svg.querySelector("path").getAttribute("d"), scale: getComputedStyle(arrow).scale, hidden: arrow.getAttribute("aria-hidden"), focusable: svg.getAttribute("focusable"), w: r.width, h: r.height, text };
            });
          return { numbered: read("#pg-numbered"), sequence: read("#pg-sequence") };
        });
        for (const [kind, links] of Object.entries(pager)) {
          assert.equal(links.length, 2, `${label} pager ${kind}: previous and next`);
          for (const link of links) {
            assert.equal(link.hidden, "true", `${label} pager ${kind} ${link.rel}: aria-hidden`);
            assert.equal(link.focusable, "false", `${label} pager ${kind} ${link.rel}: not focusable`);
            assert.ok(link.w > 10 && Math.abs(link.w - link.h) < 0.5, `${label} pager ${kind} ${link.rel}: square box (${link.w}x${link.h})`);
            assert.ok(!ARROWS.test(link.name), `${label} pager ${kind} ${link.rel}: name carries no arrow (${link.name})`);
            // Drawn direction × mirroring = where it points; previous points to the inline start, next to the inline end.
            const drawn = link.d.startsWith("M13.5 8h-11") ? -1 : 1;
            const points = drawn * (link.scale === "-1 1" ? -1 : 1);
            const toEnd = rtl ? -1 : 1;
            assert.equal(points, link.rel === "prev" ? -toEnd : toEnd, `${label} pager ${kind} ${link.rel}: points toward the edge it names`);
          }
        }
        assert.equal(pager.numbered.find((l) => l.rel === "prev").name, "Previous");
        assert.equal(pager.numbered.find((l) => l.rel === "next").name, "Next");
        assert.match(pager.sequence.find((l) => l.rel === "next").name, /^Next\s?Lesson 5: Sewing$/);
        const sequenceTree = await p.locator("#pg-sequence nav").ariaSnapshot();
        assert.match(sequenceTree, /link "Previous Lesson 3: Folding the signatures"/, `${label}: sequence previous name`);
        assert.match(sequenceTree, /link "Next Lesson 5: Sewing"/, `${label}: sequence next name`);
        assert.match(await p.locator("#pg-numbered nav").ariaSnapshot(), /link "Previous"[\s\S]*link "Next"/, `${label}: pager accessibility tree`);
        if (viewport.tag === "desktop") {
          for (const [sel, rel] of [["#pg-numbered a[rel=prev]", "prev"], ["#pg-numbered a[rel=next]", "next"], ["#pg-sequence a[rel=prev]", "prev"], ["#pg-sequence a[rel=next]", "next"]]) {
            await p.locator(sel).hover();
            const moved = await p.locator(sel).evaluate((a) => parseFloat(getComputedStyle(a.querySelector(".arrow")).translate) || 0);
            const toEnd = rtl ? -1 : 1;
            assert.ok(Math.sign(moved) === (rel === "prev" ? -toEnd : toEnd) && Math.abs(moved) > 1, `${label} pager ${sel}: nudges the way it points (${moved})`);
          }
          await p.mouse.move(0, 0);
        }

        // NavDrawer: open the sheet, the internal and external arrows are drawn, mirrored in RTL, names unchanged.
        await p.locator(".nd-trigger").click();
        await p.waitForFunction(() => {
          const panel = document.querySelector(".nd-panel");
          if (!panel || panel.hidden) return false;
          const r = panel.getBoundingClientRect();
          return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1;
        });
        await p.waitForTimeout(150);
        const drawer = await p.evaluate(() =>
          [...document.querySelectorAll(".nd-link")].map((a) => {
            const arrow = a.querySelector(".nd-arrow");
            const svg = arrow.querySelector("svg");
            const r = arrow.getBoundingClientRect();
            const label = a.querySelector(".nd-label").getBoundingClientRect();
            return { target: a.target, d: svg.querySelector("path").getAttribute("d"), scale: getComputedStyle(arrow).scale, w: r.width, h: r.height, hidden: arrow.getAttribute("aria-hidden"), focusable: svg.getAttribute("focusable"), stroke: getComputedStyle(svg).stroke, color: getComputedStyle(arrow).color, arrowX: r.x + r.width / 2, labelX: label.x + label.width / 2, text: a.textContent.replace(/\s+/g, " ").trim() };
          }),
        );
        assert.equal(drawer.length, 2);
        const [internal, external] = drawer;
        assert.equal(internal.target, "", "internal link stays in this tab");
        assert.equal(external.target, "_blank", "external link opens a tab");
        assert.notEqual(internal.d, external.d, `${label}: external arrow is a different drawing`);
        for (const l of drawer) {
          assert.ok(l.w > 12 && Math.abs(l.w - l.h) < 0.5, `${label} drawer ${l.target || "internal"}: square box (${l.w}x${l.h})`);
          assert.equal(l.hidden, "true");
          assert.equal(l.focusable, "false");
          assert.equal(l.scale, rtl ? "-1 1" : "none", `${label} drawer ${l.target || "internal"}: mirrored only in rtl`);
          assert.equal(l.stroke, l.color, `${label} drawer: stroke follows currentColor`);
          assert.ok(!ARROWS.test(l.text), `${label} drawer: link text carries no arrow (${l.text})`);
          assert.ok(rtl ? l.arrowX < l.labelX : l.arrowX > l.labelX, `${label} drawer: arrow sits at the inline end`);
        }
        assert.equal(internal.text, "Menu of the dayServed until 3 pm");
        assert.equal(external.text, "Book a table");
        const navTree = await p.locator(".nd-panel nav").ariaSnapshot();
        assert.match(navTree, /link "Menu of the day Served until 3 pm"/);
        assert.match(navTree, /link "Book a table"/);
        assert.ok(!ARROWS.test(navTree), `${label}: drawer accessibility tree carries no arrow`);
        if (viewport.tag === "desktop") {
          await p.locator(".nd-link").first().hover();
          const moved = await p.locator(".nd-link").first().evaluate((a) => parseFloat(getComputedStyle(a.querySelector(".nd-arrow")).translate) || 0);
          assert.ok(rtl ? moved < -1 : moved > 1, `${label} drawer: hover nudges toward the end (${moved})`);
          await p.mouse.move(0, 0);
        }
        if (SHOTS) {
          await p.screenshot({ path: join(SHOTS, `drawer-${dirName}-${viewport.tag}.png`) });
          await p.keyboard.press("Escape");
          await p.waitForFunction(() => document.querySelector(".nd-panel")?.hidden === true);
          await p.screenshot({ path: join(SHOTS, `page-${dirName}-${viewport.tag}.png`), fullPage: true });
          for (const [name, sel] of [["buttons", "#buttons"], ["form-status", "#status"], ["pagers", "#pagers"]]) await p.locator(sel).screenshot({ path: join(SHOTS, `${name}-${dirName}-${viewport.tag}.png`) });
        }
        await ctx.close();
      }
    }

    // Forced colors: the drawing takes the system link colour and stays visible on the system canvas.
    for (const dirName of engine === "chromium" ? ["ltr", "rtl"] : []) {
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, forcedColors: "active", reducedMotion: "reduce" });
      const p = await ctx.newPage();
      await p.goto(`${srv.base}/${dirName}/`, { waitUntil: "networkidle" });
      const forced = await p.evaluate(() => {
        const sample = (sel, child) => {
          const el = document.querySelector(sel);
          const svg = el.querySelector(child);
          return { stroke: getComputedStyle(svg).stroke, color: getComputedStyle(el).color, bg: getComputedStyle(document.body).backgroundColor, w: svg.getBoundingClientRect().width };
        };
        return { quiet: sample("#q-link", "svg"), pager: sample("#pg-numbered a[rel=next]", "svg") };
      });
      for (const [kind, s] of Object.entries(forced)) {
        assert.ok(s.w > 10, `forced ${dirName} ${kind}: drawn`);
        assert.notEqual(s.stroke, "none");
        assert.notEqual(s.stroke, s.bg, `forced ${dirName} ${kind}: stroke is not the canvas colour (${s.stroke} on ${s.bg})`);
        assert.equal(s.stroke, s.color, `forced ${dirName} ${kind}: stroke follows the forced text colour`);
      }
      if (SHOTS) await p.locator("#buttons").screenshot({ path: join(SHOTS, `forced-colors-buttons-${dirName}.png`) });
      await ctx.close();
    }
    await browser.close();
    browser = undefined;
    }
  } finally {
    await browser?.close();
    await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
    process.chdir(prevCwd);
    await rm(dir, { recursive: true, force: true });
  }
});
