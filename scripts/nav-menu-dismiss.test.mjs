import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { chromium } from "playwright-core";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

function serveDir(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      let rel = url.pathname === "/" ? "/index.html" : url.pathname;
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

test("NavDrawer headers (modal) and light popover custom menu dismiss on outside click/tap, Escape, link/#anchor, Tab out (non-modal), and resize without affecting unrelated details", async () => {
  const prevCwd = process.cwd();
  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-nav-dismiss-")));
  let server;
  let browser;
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await mkdir(join(dir, "src/pages"), { recursive: true });
    await mkdir(join(dir, "src/components/ui"), { recursive: true });
    await mkdir(join(dir, "src/components/blocks"), { recursive: true });
    await mkdir(join(dir, "src/styles"), { recursive: true });

    await copyFile(join(ROOT, "src/styles/tokens.css"), join(dir, "src/styles/tokens.css"));
    await copyFile(join(ROOT, "src/components/ui/Button.astro"), join(dir, "src/components/ui/Button.astro"));
    await copyFile(join(ROOT, "src/components/ui/NavDrawer.astro"), join(dir, "src/components/ui/NavDrawer.astro"));
    for (const file of ["HeaderFloating.astro", "HeaderCounter.astro", "HeaderMinimal.astro"]) {
      await copyFile(join(ROOT, "src/components/blocks", file), join(dir, "src/components/blocks", file));
    }

    const bodySections = `
<main id="main" style="min-height:180vh;padding:2rem 1.25rem">
  <h1>Demo Page</h1>
  <p id="outside-copy">Outside content area.</p>
  <button id="outside-btn" type="button" style="min-height:44px;padding:0.5rem 1rem">Outside Action</button>
  <details id="faq-details" style="margin-top:1rem"><summary>FAQ Question</summary><p>FAQ answer remains open.</p></details>
  <details id="cut-details" style="margin-top:1rem"><summary>Cut Breakdown</summary><p>Cut details remain open.</p></details>
  <div style="height:100vh"></div>
  <section id="cuts"><h2>Cut Guide</h2><p>Reached anchor.</p></section>
</main>`;

    await writeFile(join(dir, "src/pages/other.astro"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Other</title></head><body><h1>Other Page</h1></body></html>`);

    await writeFile(
      join(dir, "src/pages/header-floating.astro"),
      `---
import HeaderFloating from "../components/blocks/HeaderFloating.astro";
import "../styles/tokens.css";
const links = [{ label: "Beef", href: "/other" }, { label: "Cuts", href: "#cuts" }, { label: "Ranch", href: "/other?r=1" }];
---
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Floating</title></head>
<body style="margin:0"><HeaderFloating brand="DGF Ranch" links={links} action={{ label: "Inquire", href: "/other?i=1" }} />${bodySections}</body></html>`,
    );

    await writeFile(
      join(dir, "src/pages/header-counter.astro"),
      `---
import HeaderCounter from "../components/blocks/HeaderCounter.astro";
import "../styles/tokens.css";
const links = [{ label: "Beef", href: "/other" }, { label: "Cuts", href: "#cuts" }];
---
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Counter</title></head>
<body style="margin:0"><HeaderCounter brand="Northgate" links={links} phone={{ label: "(555) 010-0148", href: "tel:+15550100148" }} hours={["Tue-Fri 10-7"]} action={{ label: "Book", href: "/other?b=1" }} />${bodySections}</body></html>`,
    );

    // Reusable custom light non-modal navigation example using native popover="auto"
    await writeFile(
      join(dir, "src/pages/custom-popover-nav.astro"),
      `---
import "../styles/tokens.css";
---
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Custom Popover Nav</title>
<style>
  .site-bar{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:0.75rem 1.25rem;border-bottom:1px solid #d5d7da;background:#fff}
  .brand{display:inline-flex;align-items:center;min-height:44px;color:inherit;text-decoration:none;font-weight:700}
  .inline-nav{display:flex;gap:1rem}
  .inline-nav a{display:inline-flex;align-items:center;min-height:44px;color:inherit;text-decoration:none}
  .menu-trigger{display:none;min-height:44px;min-width:44px;padding:0 0.875rem;border:1px solid #1b1f22;border-radius:6px;background:transparent;font:inherit;cursor:pointer;anchor-name:--nav-menu-trigger}
  .menu-panel{inset:auto;inset-block-start:4rem;inset-inline-end:1rem;margin:0;padding:0.5rem 1rem;inline-size:min(18rem,calc(100vw - 2rem));border:1px solid #1b1f22;border-radius:8px;background:#fff;box-shadow:0 12px 28px rgb(0 0 0 / 0.16)}
  @supports (anchor-name: --a) {
    .menu-panel{position-anchor:--nav-menu-trigger;inset-block-start:calc(anchor(bottom) + 0.5rem);inset-inline-end:anchor(right)}
  }
  .menu-panel nav{display:grid}
  .menu-panel a{display:flex;align-items:center;min-height:44px;color:inherit;text-decoration:none;border-bottom:1px solid #eee}
  .menu-panel a:last-child{border-bottom:0}
  @media (max-width: 48rem) {
    .inline-nav{display:none}
    .menu-trigger{display:inline-flex;align-items:center;justify-content:center}
  }
</style></head>
<body style="margin:0">
<header class="site-bar">
  <a class="brand" href="/">DGF Ranch</a>
  <nav class="inline-nav" aria-label="Primary">
    <a href="/other">Beef</a>
    <a href="#cuts">Cuts</a>
    <a href="/other?p=ranch">Our ranch</a>
  </nav>
  <button class="menu-trigger" type="button" popovertarget="site-nav-menu" aria-controls="site-nav-menu" aria-expanded="false">Menu</button>
  <div id="site-nav-menu" class="menu-panel" popover="auto" data-nav-popover>
    <nav aria-label="Primary">
      <a href="/other">Beef</a>
      <a href="#cuts">Cuts</a>
      <a href="/other?p=ranch">Our ranch</a>
    </nav>
  </div>
</header>
${bodySections}
<script>
  for (const menu of document.querySelectorAll<HTMLElement>("[popover][data-nav-popover]")) {
    const trigger = menu.id ? document.querySelector<HTMLButtonElement>(\`button[popovertarget="\${CSS.escape(menu.id)}"]\`) : null;
    if (!trigger) continue;
    const close = () => { if (menu.matches(":popover-open")) menu.hidePopover(); };
    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof Node && !menu.contains(e.target) && !trigger.contains(e.target)) close();
    };
    const watch = new ResizeObserver(() => {
      const box = trigger.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) close();
    });
    const sync = (open: boolean) => {
      trigger.setAttribute("aria-expanded", String(open));
      if (open) { document.addEventListener("focusin", onFocusIn); watch.observe(trigger); }
      else { document.removeEventListener("focusin", onFocusIn); watch.unobserve(trigger); }
    };
    menu.addEventListener("beforetoggle", (e) => sync((e as ToggleEvent).newState === "open"));
    menu.addEventListener("toggle", () => sync(menu.matches(":popover-open")));
    menu.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href, location.href);
      close();
      if (url.hash && url.origin === location.origin && url.pathname === location.pathname && url.search === location.search) {
        let id = url.hash.slice(1);
        try { id = decodeURIComponent(id); } catch {}
        const target = document.getElementById(id);
        if (target) {
          if (!target.matches("a[href], button, input, select, textarea, [tabindex]")) target.setAttribute("tabindex", "-1");
          queueMicrotask(() => target.focus());
        }
      }
    });
    window.addEventListener("pageshow", (e) => { if (e.persisted) close(); });
  }
</script>
</body></html>`,
    );

    process.chdir(dir);
    await build({ root: dir, logLevel: "silent" });
    const srv = await serveDir(join(dir, "dist"));
    server = srv.server;
    browser = await chromium.launch({ channel: "chrome" });

    // 1. Existing modal NavDrawer headers (HeaderFloating side sheet + HeaderCounter bottom-to-side sheet)
    for (const slug of ["header-floating", "header-counter"]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await page.goto(`${srv.base}/${slug}`, { waitUntil: "networkidle" });

      // Unrelated details stay open across outside taps and drawer open/close
      await page.locator("#faq-details summary").click();
      await page.locator("#cut-details summary").click();
      await page.locator("#outside-copy").click();
      assert.equal(await page.evaluate(() => document.getElementById("faq-details").open), true, `${slug}: FAQ stays open`);
      assert.equal(await page.evaluate(() => document.getElementById("cut-details").open), true, `${slug}: cut stays open`);

      const trigger = page.locator(".nd-trigger").first();
      const drawer = page.locator("ui-drawer").first();
      const panel = page.locator(".nd-panel").first();

      // Mobile touch open + outside tap dismiss + full scroll/inert cleanup
      await trigger.tap();
      await page.waitForTimeout(300);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), true, `${slug}: opens on tap`);
      const box = await panel.boundingBox();
      const tapX = box.x > 20 ? Math.floor(box.x / 2) : 195;
      const tapY = box.x > 20 ? 400 : Math.floor(box.y / 2);
      await page.touchscreen.tap(tapX, tapY);
      await page.waitForTimeout(650);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on outside tap`);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "visible", `${slug}: scroll lock cleared`);
      assert.equal(await page.evaluate(() => document.querySelectorAll("[inert]").length), 0, `${slug}: inert cleared`);

      // Keyboard Enter open + modal focus trap + Escape with focus return
      await trigger.focus();
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest(".nd-panel"))), true, `${slug}: modal focus trapped`);
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(650);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on Escape`);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("nd-trigger")), true, `${slug}: Escape returns focus to trigger`);

      // Same-page #anchor closes drawer and hands focus to target
      await trigger.click();
      await page.waitForTimeout(300);
      await page.locator('.nd-panel a[href="#cuts"]').first().click();
      await page.waitForTimeout(650);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on #anchor`);
      assert.equal(await page.evaluate(() => location.hash), "#cuts", `${slug}: updates hash`);
      assert.equal(await page.evaluate(() => document.activeElement?.id), "cuts", `${slug}: focuses #anchor target`);

      // Resize across breakpoint closes drawer, cleans up scroll lock/inert, and allows reopen at narrow width
      await trigger.click();
      await page.waitForTimeout(300);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(650);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on resize to wide`);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "visible", `${slug}: scroll lock cleared on resize`);
      assert.equal(await page.evaluate(() => document.querySelectorAll("[inert]").length), 0, `${slug}: inert cleared on resize`);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(250);
      await trigger.click();
      await page.waitForTimeout(300);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), true, `${slug}: reopens after resize`);

      // Normal link navigation works
      await Promise.all([
        page.waitForURL("**/other"),
        page.locator('.nd-panel a[href="/other"]').first().click(),
      ]);
      assert.equal(new URL(page.url()).pathname, "/other", `${slug}: normal link navigates`);
      await ctx.close();
    }

    // 2. Reusable custom light non-modal popover navigation (DGF-style bespoke header)
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await page.goto(`${srv.base}/custom-popover-nav`, { waitUntil: "networkidle" });

      const trigger = page.locator(".menu-trigger");
      const menu = page.locator("#site-nav-menu");
      const isOpen = () => menu.evaluate((el) => el.matches(":popover-open"));

      // Unrelated FAQ & cut details remain open when opened and after outside clicks
      await page.locator("#faq-details summary").click();
      await page.locator("#cut-details summary").click();

      // Mouse outside click
      await trigger.click();
      assert.equal(await isOpen(), true, "popover: opens on click");
      await page.waitForFunction(() => document.querySelector(".menu-trigger")?.getAttribute("aria-expanded") === "true");
      assert.equal(await trigger.getAttribute("aria-expanded"), "true", "popover: aria-expanded true when open");
      await page.mouse.click(20, 600);
      assert.equal(await isOpen(), false, "popover: closes on outside mouse click");
      await page.waitForFunction(() => document.querySelector(".menu-trigger")?.getAttribute("aria-expanded") === "false");
      assert.equal(await trigger.getAttribute("aria-expanded"), "false", "popover: aria-expanded false when closed");
      assert.equal(await page.evaluate(() => document.getElementById("faq-details").open), true, "popover: FAQ details untouched");
      assert.equal(await page.evaluate(() => document.getElementById("cut-details").open), true, "popover: cut details untouched");

      // Mobile touch tap open + outside tap dismiss + reopen
      await trigger.tap();
      assert.equal(await isOpen(), true, "popover: opens on mobile tap");
      await page.touchscreen.tap(40, 600);
      assert.equal(await isOpen(), false, "popover: closes on outside mobile tap");
      await trigger.tap();
      assert.equal(await isOpen(), true, "popover: reopens on mobile tap");

      // Keyboard Escape returns focus to trigger
      await page.locator('#site-nav-menu a[href="/other"]').focus();
      await page.keyboard.press("Escape");
      assert.equal(await isOpen(), false, "popover: closes on Escape");
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("menu-trigger")), true, "popover: Escape returns focus to trigger");

      // Non-modal Tab out (forward past last link closes menu without trapping focus)
      await trigger.focus();
      await page.keyboard.press("Enter");
      assert.equal(await isOpen(), true, "popover: opens via Enter");
      // Tab through the 3 links + 1 more Tab to #outside-btn
      for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
      assert.equal(await isOpen(), false, "popover: closes on Tab out");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "outside-btn", "popover: Tab out lands on next page control");

      // Same-page #anchor closes menu and hands focus to target
      await trigger.click();
      await page.locator('#site-nav-menu a[href="#cuts"]').click();
      await page.waitForTimeout(50);
      assert.equal(await isOpen(), false, "popover: closes on #anchor");
      assert.equal(await page.evaluate(() => location.hash), "#cuts", "popover: #anchor updates hash");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "cuts", "popover: #anchor focuses target");

      // Resize across breakpoint closes menu cleanly and reopens at narrow width
      await trigger.click();
      assert.equal(await isOpen(), true, "popover: open before resize");
      await page.setViewportSize({ width: 1200, height: 844 });
      await page.waitForTimeout(100);
      assert.equal(await isOpen(), false, "popover: closes on resize to wide");
      assert.equal(await trigger.getAttribute("aria-expanded"), "false", "popover: aria-expanded false after resize close");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(100);
      await trigger.click();
      assert.equal(await isOpen(), true, "popover: reopens after resize back to narrow");

      // Normal link navigation works
      await Promise.all([
        page.waitForURL("**/other"),
        page.locator('#site-nav-menu a[href="/other"]').click(),
      ]);
      assert.equal(new URL(page.url()).pathname, "/other", "popover: normal link navigates");
      await ctx.close();
    }
  } finally {
    process.chdir(prevCwd);
    if (browser) await browser.close();
    if (server) server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
