// On-demand browser check for the drawn arrows in Button (quiet), FormStatus, NavDrawer and Pager.
// CHROME_PATH=<chrome or headless shell> node --test scripts/shared-icons.test.mjs
// SHARED_ICONS_SHOTS=<dir> also writes the screenshots it inspects (a relative path is taken from where you run it).
// SHARED_ICONS_BROWSERS=chromium,webkit adds WebKit (PLAYWRIGHT_BROWSERS_PATH=<dir> npx playwright-core install webkit).
// Every case runs against the stylesheet as written and as Lightning CSS lowers it for the Vite baseline targets, the
// way Site Boulder's hosted build ships it, where :dir() becomes a :lang() list. It runs in six directions, because
// that lowering breaks a :dir() rule whenever lang and dir disagree, and nested dir attributes.
import assert from "node:assert/strict";
import { copyFile, cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { browserslistToTargets, transform } from "lightningcss";
import { chromium, webkit } from "playwright-core";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
// Resolved now: the test changes directory into a temp project, which is removed when it ends.
const SHOTS_ROOT = process.env.SHARED_ICONS_SHOTS && resolve(process.cwd(), process.env.SHARED_ICONS_SHOTS);
const ENGINES = (process.env.SHARED_ICONS_BROWSERS ?? "chromium").split(",");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const ARROWS = /[←→↑↓↖↗↘↙]/;
const TARGETS = browserslistToTargets(["chrome 107", "edge 107", "firefox 104", "safari 16"]);
const lowerCss = (css) => transform({ filename: "lowered.css", code: Buffer.from(css), minify: true, targets: TARGETS }).code.toString();

// `rtl` is the used direction of everything inside: the variant's innermost dir attribute.
const VARIANTS = [
  { id: "ltr", html: 'lang="en" dir="ltr"', rtl: false },
  { id: "rtl", html: 'lang="ar" dir="rtl"', rtl: true },
  { id: "en-rtl", html: 'lang="en" dir="rtl"', rtl: true },
  { id: "ar-ltr", html: 'lang="ar" dir="ltr"', rtl: false },
  { id: "nested-rtl-ltr", html: 'lang="ar" dir="rtl"', wrap: 'lang="en" dir="ltr"', rtl: false },
  { id: "nested-ltr-rtl", html: 'lang="en" dir="ltr"', wrap: 'lang="ar" dir="rtl"', rtl: true },
];
const VIEWPORTS = [
  { width: 1280, height: 800, tag: "desktop" },
  { width: 390, height: 844, tag: "mobile" },
];

function serveDir(rootDir) {
  return new Promise((done) => {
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
    server.listen(0, "127.0.0.1", () => done({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const page = (variant) => `---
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
<!doctype html><html ${variant.html}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Icons ${variant.id}</title>
<style is:global>.sentinel:dir(rtl) { color: rgb(255, 0, 0); }</style></head>
<body style="margin:0;padding:1rem;font-family:system-ui,sans-serif">
<div ${variant.wrap ?? ""} style="display:grid;gap:1.25rem">
  <header style="display:flex;justify-content:flex-end"><NavDrawer links={links} action={{ label: "Reserve", href: "/reserve" }} title="Menu" /></header>
  <main id="main">
    <h1>Icons</h1>
    <p id="sentinel" class="sentinel">Direction sentinel</p>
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
      <div style="--action-icon: none"><Button id="q-read-none" variant="quiet" href="/story">Read more</Button></div>
      <div style="--action-icon: ''"><Button id="q-read-empty" variant="quiet" href="/story">Read more</Button></div>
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
</div>
</body></html>`;

// A copy of the build whose stylesheets went through Lightning CSS, inline <style> blocks included.
async function lowerDist(from, to) {
  await cp(from, to, { recursive: true });
  let lowered = 0;
  for (const rel of await readdir(to, { recursive: true })) {
    const file = join(to, rel);
    if (extname(rel) === ".css") {
      await writeFile(file, lowerCss(await readFile(file, "utf8")));
      lowered++;
    } else if (extname(rel) === ".html") {
      const html = await readFile(file, "utf8");
      const next = html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (_, attrs, css) => `<style${attrs}>${lowerCss(css)}</style>`);
      if (next !== html) lowered++;
      await writeFile(file, next);
    }
  }
  assert.ok(lowered > 0, "Lightning CSS lowered at least one stylesheet");
}

// Which of an arrow's drawings shows in its window, and which way it is drawn.
const DIRECTIONS = { "M2.5 8h11": 1, "M13.5 8h-11": -1, "M4.5 11.5": 1, "M11.5 11.5": -1 };
const windowOf = (root, selector) =>
  root.evaluate((el, sel) => {
    const win = el.matches(sel) ? el : el.querySelector(sel);
    const box = win.getBoundingClientRect();
    const shown = [...win.querySelectorAll("svg")].filter((svg) => {
      const r = svg.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left)) * Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top));
      return overlap > 0.5 * r.width * r.height;
    });
    return { rects: [...win.querySelectorAll("svg")].map((svg) => JSON.stringify(svg.getBoundingClientRect())), box: { left: box.left, width: box.width, height: box.height }, drawings: shown.map((svg) => svg.querySelector("path").getAttribute("d")), svgs: win.querySelectorAll("svg").length };
  }, selector);
const pointing = (d) => DIRECTIONS[Object.keys(DIRECTIONS).find((k) => d.startsWith(k))];

const settle = (p) =>
  p.evaluate(async () => {
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });

test("shared drawn arrows: default, RTL in six directions, hover, disabled, --action-icon override, spacing, forced colors, accessible names", async () => {
  const prevCwd = process.cwd();
  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-icons-")));
  const servers = [];
  let browser;
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    for (const d of ["src/pages", "src/components/ui", "src/styles"]) await mkdir(join(dir, d), { recursive: true });
    await copyFile(join(ROOT, "src/styles/tokens.css"), join(dir, "src/styles/tokens.css"));
    for (const f of ["Button", "FormStatus", "NavDrawer", "Pager"]) await copyFile(join(ROOT, `src/components/ui/${f}.astro`), join(dir, `src/components/ui/${f}.astro`));
    for (const v of VARIANTS) await writeFile(join(dir, `src/pages/${v.id}.astro`), page(v));
    process.chdir(dir);
    await build({ root: dir, logLevel: "silent" });
    await lowerDist(join(dir, "dist"), join(dir, "dist-lowered"));
    const builds = [];
    for (const [id, root] of [["written", join(dir, "dist")], ["lowered", join(dir, "dist-lowered")]]) {
      const srv = await serveDir(root);
      servers.push(srv.server);
      builds.push({ id, base: srv.base });
    }

    for (const engine of ENGINES) {
      browser = engine === "webkit" ? await webkit.launch() : await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
      const SHOTS = SHOTS_ROOT && (engine === "chromium" ? SHOTS_ROOT : join(SHOTS_ROOT, engine));
      if (SHOTS) await mkdir(SHOTS, { recursive: true });

      for (const { id: buildId, base } of builds) {
        for (const variant of VARIANTS) {
          const { rtl } = variant;
          const end = rtl ? -1 : 1;
          for (const viewport of VIEWPORTS) {
            const label = `${engine} ${buildId} ${variant.id} ${viewport.tag}`;
            const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
            const p = await ctx.newPage();
            await p.goto(`${base}/${variant.id}/`, { waitUntil: "networkidle" });
            const desktop = viewport.tag === "desktop";

            // The lowering is really in effect: the :dir(rtl) sentinel follows lang, not dir, once lowered.
            const sentinel = await p.locator("#sentinel").evaluate((el) => getComputedStyle(el).color);
            const lang = await p.evaluate(() => getComputedStyle(document.getElementById("sentinel")).direction);
            assert.equal(lang, rtl ? "rtl" : "ltr", `${label}: used direction`);
            if (buildId === "written") assert.equal(sentinel === "rgb(255, 0, 0)", rtl, `${label}: written :dir(rtl) follows dir`);
            if (buildId === "lowered" && variant.id === "en-rtl") assert.notEqual(sentinel, "rgb(255, 0, 0)", `${label}: lowered :dir(rtl) really follows lang (so the arrows must not rely on it)`);
            if (buildId === "lowered" && variant.id === "ar-ltr") assert.equal(sentinel, "rgb(255, 0, 0)", `${label}: lowered :dir(rtl) matches lang="ar" even when ltr`);

            // Quiet buttons: the drawing shows one arrow, pointing to the inline end, and no text glyph beside it.
            for (const sel of ["#q-link", "#q-button", "#q-sm", "#q-lg", "#q-disabled", "#q-aria-disabled", "#q-initial", "#fs-sent .ab-button"]) {
              const arrow = await windowOf(p.locator(sel), ".ab-arrow-draw");
              const glyph = await p.locator(sel).evaluate((el) => getComputedStyle(el, "::after").content.match(/^"([^"]*)"/)?.[1] ?? "");
              assert.equal(glyph, "", `${label} ${sel}: no text glyph beside the drawing`);
              assert.equal(arrow.svgs, 2, `${label} ${sel}: two drawings in the window`);
              assert.equal(arrow.drawings.length, 1, `${label} ${sel}: exactly one drawing shows (${arrow.drawings}) ${JSON.stringify(arrow)}`);
              assert.equal(pointing(arrow.drawings[0]), end, `${label} ${sel}: points to the inline end`);
              assert.ok(arrow.box.width > 10 && Math.abs(arrow.box.width - arrow.box.height) < 0.5, `${label} ${sel}: square and readable (${arrow.box.width}x${arrow.box.height})`);
              const name = await p.locator(sel).evaluate((el) => el.textContent.trim());
              assert.ok(!ARROWS.test(name), `${label} ${sel}: name carries no arrow glyph (${name})`);
            }
            assert.equal(await p.locator("#q-link").evaluate((el) => el.textContent.trim()), "Read more");

            // Overrides: a glyph replaces the drawing (never both); "" and none draw nothing.
            const override = (sel) =>
              p.locator(sel).evaluate((el) => {
                const win = el.querySelector(".ab-arrow-draw").getBoundingClientRect();
                const content = getComputedStyle(el, "::after").content;
                return { drawn: win.width > 0 && win.height > 0, glyph: content.match(/^"([^"]*)"/)?.[1] ?? "", name: el.textContent.trim() };
              });
            const glyph = await override("#q-glyph");
            assert.equal(glyph.drawn, false, `${label}: --action-icon glyph collapses the drawing`);
            assert.equal(glyph.glyph, "↗", `${label}: --action-icon glyph renders once in ::after`);
            assert.ok(!ARROWS.test(glyph.name), `${label}: glyph is not in the accessible text`);
            for (const id of ["q-empty", "q-none"]) {
              const r = await override(`#${id}`);
              assert.equal(r.drawn, false, `${label} ${id}: no drawing`);
              assert.equal(r.glyph, "", `${label} ${id}: no glyph`);
            }

            // Spacing: the drawing sits one gap after the label, a glyph one gap after it, and "" and none add nothing.
            const width = (id) =>
              p.locator(`#${id}`).evaluate((el) => {
                const range = document.createRange();
                range.selectNodeContents(el.firstChild);
                const text = range.getBoundingClientRect();
                const box = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return { label: text.width, box: box.width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), height: box.height, gap: parseFloat(cs.columnGap), em: parseFloat(cs.fontSize) };
              });
            const plain = await width("q-link");
            assert.ok(Math.abs(plain.box - (plain.label + plain.gap + plain.em)) < 1, `${label}: drawn arrow adds one gap and 1em (${JSON.stringify(plain)})`);
            const custom = await width("q-glyph");
            const extra = custom.box - custom.label - custom.gap;
            assert.ok(extra > 4 && extra < custom.em * 1.5, `${label}: glyph adds one gap and its own width (${JSON.stringify(custom)})`);
            for (const id of ["q-none", "q-empty", "q-read-none", "q-read-empty"]) {
              const w = await width(id);
              assert.ok(Math.abs(w.box - w.label) < 0.5, `${label} ${id}: adds no space beside the label (${JSON.stringify(w)})`);
            }
            // A container exactly as wide as the text keeps "Read more" on one line when the arrow is turned off.
            for (const id of ["q-read-none", "q-read-empty"]) {
              const wrapped = await p.locator(`#${id}`).evaluate((el, name) => {
                const before = el.getBoundingClientRect().height;
                const range = document.createRange();
                range.selectNodeContents(el.firstChild);
                const holder = el.parentElement;
                holder.style.display = "block";
                const cs = getComputedStyle(el);
                holder.style.inlineSize = `${Math.ceil(range.getBoundingClientRect().width) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) + 1}px`;
                const after = el.getBoundingClientRect().height;
                holder.removeAttribute("style");
                holder.style.setProperty("--action-icon", name.endsWith("none") ? "none" : "''");
                return { before, after };
              }, id);
              assert.equal(wrapped.after, wrapped.before, `${label} ${id}: stays on one line in a container as wide as its text (${JSON.stringify(wrapped)})`);
            }

            // Solid and outline carry no drawn arrow.
            for (const id of ["solid", "outline"]) assert.equal(await p.locator(`#${id} .ab-arrow`).count(), 0, `${label} ${id}: no arrow`);

            // Position: the arrow follows the label in reading order and centres on its line.
            const geo = await p.locator("#q-link").evaluate((el) => {
              const range = document.createRange();
              range.selectNodeContents(el.firstChild);
              const t = range.getBoundingClientRect();
              const a = el.querySelector(".ab-arrow-draw").getBoundingClientRect();
              return { t: [t.left, t.top, t.width, t.height], a: [a.left, a.top, a.width, a.height] };
            });
            assert.ok(rtl ? geo.a[0] < geo.t[0] : geo.a[0] > geo.t[0], `${label}: arrow follows the label in reading order`);
            assert.ok(Math.abs(geo.a[1] + geo.a[3] / 2 - (geo.t[1] + geo.t[3] / 2)) < 2.5, `${label}: arrow centred on the label line`);

            // Hover nudges toward the inline end; disabled does not.
            if (desktop) {
              const left = (sel) => p.locator(sel).evaluate((el) => el.querySelector(".ab-arrow-draw").getBoundingClientRect().left);
              const rest = await left("#q-link");
              await p.locator("#q-link").hover();
              const moved = (await left("#q-link")) - rest;
              assert.ok(moved * end > 1, `${label}: hover nudges toward the inline end (${moved})`);
              await p.locator("#q-glyph").hover();
              const glyphMoved = await p.locator("#q-glyph").evaluate((el) => {
                const s = getComputedStyle(el, "::after");
                return parseFloat(s.left) || -parseFloat(s.right) || 0;
              });
              assert.ok(glyphMoved * end > 1, `${label}: glyph nudges toward the inline end (${glyphMoved})`);
              const disabledRest = await left("#q-aria-disabled");
              await p.locator("#q-aria-disabled").hover();
              assert.equal((await left("#q-aria-disabled")) - disabledRest, 0, `${label}: aria-disabled quiet does not nudge`);
              const buttonRest = await left("#q-disabled");
              await p.locator("#q-disabled").hover({ force: true });
              assert.equal((await left("#q-disabled")) - buttonRest, 0, `${label}: disabled quiet does not nudge`);
              await p.mouse.move(0, 0);
            }
            const disabledColor = await p.locator("#q-disabled").evaluate((el) => ({ text: getComputedStyle(el).color, stroke: getComputedStyle(el.querySelector("svg")).stroke }));
            assert.equal(disabledColor.stroke, disabledColor.text, `${label}: disabled arrow takes the muted text color`);

            // FormStatus: the receipt's quiet action inherits the drawing; the summary's links carry none; a glyph override holds.
            assert.equal(await p.locator("#fs-sent .ab-arrow").count(), 1, `${label}: sent receipt action draws one arrow`);
            assert.equal(await p.locator("#fs-invalid .ab-arrow").count(), 0, `${label}: invalid summary draws none`);
            const fsGlyph = await override("#fs-glyph .ab-button");
            assert.equal(fsGlyph.drawn, false, `${label}: FormStatus honours --action-icon (no drawing)`);
            assert.equal(fsGlyph.glyph, "↗", `${label}: FormStatus shows the glyph once`);
            for (const id of ["fs-sent", "fs-invalid", "fs-glyph"]) assert.ok(!ARROWS.test(await p.locator(`#${id}`).evaluate((el) => el.textContent)), `${label} ${id}: text carries no arrow glyph`);
            assert.equal(await p.locator("#fs-sent").getByRole("link", { name: "Back to the menu", exact: true }).count(), 1, `${label}: receipt link name unchanged`);

            // Pager: numbered and sequence; each arrow points toward the edge it names; names unchanged.
            for (const root of ["#pg-numbered", "#pg-sequence"]) {
              for (const rel of ["prev", "next"]) {
                const link = p.locator(`${root} a[rel=${rel}]`);
                const arrow = await windowOf(link, ".arrow");
                assert.equal(arrow.drawings.length, 1, `${label} pager ${root} ${rel}: one drawing shows`);
                assert.equal(pointing(arrow.drawings[0]), rel === "prev" ? -end : end, `${label} pager ${root} ${rel}: points toward the edge it names`);
                assert.ok(arrow.box.width > 10 && Math.abs(arrow.box.width - arrow.box.height) < 0.5, `${label} pager ${root} ${rel}: square box`);
                const props = await link.evaluate((a) => ({ hidden: a.querySelector(".arrow").getAttribute("aria-hidden"), focusable: [...a.querySelectorAll("svg")].map((s) => s.getAttribute("focusable")), name: a.textContent.replace(/\s+/g, " ").trim() }));
                assert.equal(props.hidden, "true", `${label} pager ${root} ${rel}: aria-hidden`);
                assert.deepEqual(props.focusable, ["false", "false"], `${label} pager ${root} ${rel}: not focusable`);
                assert.ok(!ARROWS.test(props.name), `${label} pager ${root} ${rel}: name carries no arrow (${props.name})`);
                if (desktop) {
                  const left = () => link.evaluate((a) => a.querySelector(".arrow").getBoundingClientRect().left);
                  const rest = await left();
                  await link.hover();
                  const moved = (await left()) - rest;
                  assert.ok(moved * (rel === "prev" ? -end : end) > 1, `${label} pager ${root} ${rel}: nudges the way it points (${moved})`);
                  await p.mouse.move(0, 0);
                }
              }
            }
            assert.match(await p.locator("#pg-numbered nav").ariaSnapshot(), /link "Previous"[\s\S]*link "Next"/, `${label}: numbered pager accessibility tree`);
            const sequenceTree = await p.locator("#pg-sequence nav").ariaSnapshot();
            assert.match(sequenceTree, /link "Previous Lesson 3: Folding the signatures"/, `${label}: sequence previous name`);
            assert.match(sequenceTree, /link "Next Lesson 5: Sewing"/, `${label}: sequence next name`);

            // NavDrawer: the internal and external arrows point to the inline end (↗ becomes ↖ in rtl); names unchanged.
            await p.locator(".nd-trigger").click();
            await p.waitForFunction(() => {
              const panel = document.querySelector(".nd-panel");
              if (!panel || panel.hidden) return false;
              const r = panel.getBoundingClientRect();
              return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1;
            });
            await settle(p);
            const links = p.locator(".nd-link");
            assert.equal(await links.count(), 2);
            const kinds = [];
            for (const [i, target] of [[0, ""], [1, "_blank"]]) {
              const link = links.nth(i);
              const arrow = await windowOf(link, ".nd-arrow");
              assert.equal(arrow.drawings.length, 1, `${label} drawer ${target || "internal"}: one drawing shows`);
              assert.equal(pointing(arrow.drawings[0]), end, `${label} drawer ${target || "internal"}: points to the inline end`);
              kinds.push(arrow.drawings[0]);
              assert.ok(arrow.box.width > 12 && Math.abs(arrow.box.width - arrow.box.height) < 0.5, `${label} drawer ${target || "internal"}: square box`);
              const info = await link.evaluate((a) => {
                const win = a.querySelector(".nd-arrow");
                const label = a.querySelector(".nd-label").getBoundingClientRect();
                const r = win.getBoundingClientRect();
                return { target: a.target, hidden: win.getAttribute("aria-hidden"), focusable: [...win.querySelectorAll("svg")].map((s) => s.getAttribute("focusable")), stroke: getComputedStyle(win.querySelector("svg")).stroke, color: getComputedStyle(win).color, arrowX: r.x + r.width / 2, labelX: label.x + label.width / 2, text: a.textContent.replace(/\s+/g, " ").trim() };
              });
              assert.equal(info.target, target);
              assert.equal(info.hidden, "true");
              assert.deepEqual(info.focusable, ["false", "false"]);
              assert.equal(info.stroke, info.color, `${label} drawer: stroke follows currentColor`);
              assert.ok(!ARROWS.test(info.text), `${label} drawer: link text carries no arrow (${info.text})`);
              assert.ok(rtl ? info.arrowX < info.labelX : info.arrowX > info.labelX, `${label} drawer: arrow sits at the inline end`);
            }
            assert.notEqual(kinds[0].slice(0, 8), kinds[1].slice(0, 8), `${label}: external arrow is a different drawing`);
            const navTree = await p.locator(".nd-panel nav").ariaSnapshot();
            assert.match(navTree, /link "Menu of the day Served until 3 pm"/);
            assert.match(navTree, /link "Book a table"/);
            assert.ok(!ARROWS.test(navTree), `${label}: drawer accessibility tree carries no arrow`);
            if (desktop) {
              const left = () => links.first().evaluate((a) => a.querySelector(".nd-arrow").getBoundingClientRect().left);
              const rest = await left();
              await links.first().hover();
              const moved = (await left()) - rest;
              assert.ok(moved * end > 1, `${label} drawer: hover nudges toward the inline end (${moved})`);
              await p.mouse.move(0, 0);
            }
            const shoot = SHOTS && ((buildId === "written" && ["ltr", "rtl"].includes(variant.id)) || (buildId === "lowered" && variant.id === "en-rtl"));
            if (shoot) {
              await settle(p);
              await p.screenshot({ path: join(SHOTS, `drawer-${buildId}-${variant.id}-${viewport.tag}.png`) });
              await p.keyboard.press("Escape");
              await p.waitForFunction(() => document.querySelector(".nd-panel")?.hidden === true);
              await settle(p);
              for (const [name, sel] of [["buttons", "#buttons"], ["form-status", "#status"], ["pagers", "#pagers"]]) await p.locator(sel).screenshot({ path: join(SHOTS, `${name}-${buildId}-${variant.id}-${viewport.tag}.png`) });
            }
            await ctx.close();
          }
        }
      }

      // Forced colors: the drawing takes the system link colour and stays visible on the system canvas.
      for (const dirName of engine === "chromium" ? ["ltr", "rtl"] : []) {
        const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, forcedColors: "active", reducedMotion: "reduce" });
        const p = await ctx.newPage();
        await p.goto(`${builds[0].base}/${dirName}/`, { waitUntil: "networkidle" });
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
    await Promise.all(servers.map((server) => new Promise((done) => server.close(done))));
    process.chdir(prevCwd);
    await rm(dir, { recursive: true, force: true });
  }
});
