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

async function extractDocumentedPopoverSnippet() {
  const md = await readFile(join(ROOT, "docs/header-compositions.md"), "utf8");
  const section = md.split("### Light non-modal custom menu")[1];
  assert.ok(section, "docs/header-compositions.md must include Light non-modal custom menu section");
  const match = section.match(/```astro\n([\s\S]*?)\n```/);
  assert.ok(match, "docs/header-compositions.md must include an astro code fence for the popover nav example");
  return match[1];
}

test("NavDrawer headers (modal) and documented light popover custom menu dismiss cleanly without affecting unrelated details", async () => {
  const prevCwd = process.cwd();
  const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-nav-dismiss-")));
  let server;
  let browser;
  try {
    const documentedSnippet = await extractDocumentedPopoverSnippet();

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

    await writeFile(
      join(dir, "src/pages/other.astro"),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Other</title></head><body><h1>Other Page</h1></body></html>`,
    );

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

    // Exact documented example from docs/header-compositions.md with outside controls + unrelated details
    await writeFile(
      join(dir, "src/pages/custom-popover-nav.astro"),
      `---
import "../styles/tokens.css";
---
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Custom Popover Nav</title></head>
<body style="margin:0">
${documentedSnippet}
${bodySections}
</body></html>`,
    );

    // Exact documented example with NO subsequent focusable controls (tests Tab leaving end of document)
    await writeFile(
      join(dir, "src/pages/custom-popover-end.astro"),
      `---
import "../styles/tokens.css";
---
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Custom Popover End</title></head>
<body style="margin:0">
${documentedSnippet}
<main style="padding:2rem 1.25rem"><h1>End Of Document</h1><p>No focusable controls follow the header.</p></main>
</body></html>`,
    );

    process.chdir(dir);
    await build({ root: dir, logLevel: "silent" });
    const srv = await serveDir(join(dir, "dist"));
    server = srv.server;
    browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });

    const waitDrawerState = (page, open) =>
      page.waitForFunction(
        (expected) => {
          const d = document.querySelector("ui-drawer");
          const panel = document.querySelector(".nd-panel");
          if (!d || !panel) return false;
          if (Boolean(d.open) !== expected || panel.hidden !== !expected) return false;
          if (panel.hasAttribute("data-starting-style") || panel.hasAttribute("data-ending-style")) return false;
          if (expected) {
            const t = getComputedStyle(panel).transform;
            const r = panel.getBoundingClientRect();
            const link = panel.querySelector("a[href]");
            const lr = link?.getBoundingClientRect();
            return (
              (t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)") &&
              r.width > 0 &&
              r.height > 0 &&
              r.left >= 0 &&
              r.top >= 0 &&
              r.right <= window.innerWidth + 1 &&
              r.bottom <= window.innerHeight + 1 &&
              Boolean(lr && lr.width > 0 && lr.height > 0 && lr.left >= 0 && lr.top >= 0 && lr.right <= window.innerWidth + 1 && lr.bottom <= window.innerHeight + 1)
            );
          }
          return getComputedStyle(document.documentElement).overflow === "visible" && document.querySelectorAll("[inert]").length === 0;
        },
        open,
        { timeout: 5000 },
      );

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
      await waitDrawerState(page, true);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), true, `${slug}: opens on tap`);
      const box = await panel.boundingBox();
      const tapX = box.x > 20 ? Math.floor(box.x / 2) : 195;
      const tapY = box.x > 20 ? 400 : Math.floor(box.y / 2);
      await page.touchscreen.tap(tapX, tapY);
      await waitDrawerState(page, false);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on outside tap`);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "visible", `${slug}: scroll lock cleared`);
      assert.equal(await page.evaluate(() => document.querySelectorAll("[inert]").length), 0, `${slug}: inert cleared`);

      // Keyboard Enter open + modal focus trap + Escape with focus return
      await trigger.focus();
      await page.keyboard.press("Enter");
      await waitDrawerState(page, true);
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest(".nd-panel"))), true, `${slug}: modal focus trapped`);
      }
      await page.keyboard.press("Escape");
      await waitDrawerState(page, false);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on Escape`);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("nd-trigger")), true, `${slug}: Escape returns focus to trigger`);

      // Same-page #anchor closes drawer and hands focus to target
      await trigger.click();
      await waitDrawerState(page, true);
      await page.locator('.nd-panel a[href="#cuts"]').first().click();
      await waitDrawerState(page, false);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on #anchor`);
      assert.equal(await page.evaluate(() => location.hash), "#cuts", `${slug}: updates hash`);
      assert.equal(await page.evaluate(() => document.activeElement?.id), "cuts", `${slug}: focuses #anchor target`);

      // Resize across breakpoint closes drawer, cleans up scroll lock/inert, and allows reopen at narrow width
      await trigger.click();
      await waitDrawerState(page, true);
      await page.setViewportSize({ width: 1440, height: 900 });
      await waitDrawerState(page, false);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), false, `${slug}: closes on resize to wide`);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "visible", `${slug}: scroll lock cleared on resize`);
      assert.equal(await page.evaluate(() => document.querySelectorAll("[inert]").length), 0, `${slug}: inert cleared on resize`);
      await page.setViewportSize({ width: 390, height: 844 });
      await trigger.waitFor({ state: "visible" });
      await trigger.click();
      await waitDrawerState(page, true);
      assert.equal(await drawer.evaluate((el) => Boolean(el.open)), true, `${slug}: reopens after resize`);

      // Normal link navigation works
      await Promise.all([
        page.waitForURL("**/other"),
        page.locator('.nd-panel a[href="/other"]').first().click(),
      ]);
      assert.equal(new URL(page.url()).pathname, "/other", `${slug}: normal link navigates`);
      await ctx.close();
    }

    const waitPopoverState = (page, open) =>
      page.waitForFunction(
        (expected) => {
          const menu = document.getElementById("site-nav-menu");
          const trigger = document.querySelector(".menu-trigger");
          return Boolean(menu?.matches(":popover-open")) === expected && trigger?.getAttribute("aria-expanded") === String(expected);
        },
        open,
        { timeout: 5000 },
      );

    // 2. Exact documented light non-modal popover example (with outside controls & unrelated details)
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await page.goto(`${srv.base}/custom-popover-nav`, { waitUntil: "networkidle" });

      const trigger = page.locator(".menu-trigger");
      const menu = page.locator("#site-nav-menu");
      const isOpen = () => menu.evaluate((el) => el.matches(":popover-open"));

      // Verify documented CSS delivers 44px+ touch targets and top-anchored positioning (not viewport-centered)
      const triggerBox = await trigger.boundingBox();
      assert.ok(triggerBox && triggerBox.height >= 44 && triggerBox.width >= 44, `popover: trigger target >= 44px (got ${JSON.stringify(triggerBox)})`);

      // Cancelling beforetoggle must NOT flip aria-expanded to true
      await page.evaluate(() => {
        const m = document.getElementById("site-nav-menu");
        m.addEventListener("beforetoggle", (e) => e.preventDefault(), { once: true });
      });
      await trigger.click();
      assert.equal(await isOpen(), false, "popover: cancelled beforetoggle keeps menu closed");
      assert.equal(await trigger.getAttribute("aria-expanded"), "false", "popover: cancelled beforetoggle keeps aria-expanded false");

      // Unrelated FAQ & cut details remain open when opened and after outside clicks
      await page.locator("#faq-details summary").click();
      await page.locator("#cut-details summary").click();

      // Mouse outside click + target/anchor geometry verification
      await trigger.click();
      await waitPopoverState(page, true);
      const panelBox = await menu.boundingBox();
      assert.ok(panelBox && panelBox.y < 140, `popover: panel anchored near header (got y=${panelBox?.y})`);
      for (const link of await menu.locator("a").all()) {
        const linkBox = await link.boundingBox();
        assert.ok(linkBox && linkBox.height >= 44, `popover: link target >= 44px (got ${JSON.stringify(linkBox)})`);
      }

      // Clicking inside non-focusable panel padding must keep the menu open
      await page.mouse.click(panelBox.x + 6, panelBox.y + 4);
      assert.equal(await isOpen(), true, "popover: clicking inside panel padding keeps menu open");

      await page.mouse.click(20, 600);
      await waitPopoverState(page, false);
      assert.equal(await page.evaluate(() => document.getElementById("faq-details").open), true, "popover: FAQ details untouched");
      assert.equal(await page.evaluate(() => document.getElementById("cut-details").open), true, "popover: cut details untouched");

      // Mobile touch tap open + outside tap dismiss + reopen
      await trigger.tap();
      await waitPopoverState(page, true);
      await page.touchscreen.tap(40, 600);
      await waitPopoverState(page, false);
      await trigger.tap();
      await waitPopoverState(page, true);

      // Keyboard Escape returns focus to trigger
      await page.locator('#site-nav-menu a[href="/other"]').focus();
      await page.keyboard.press("Escape");
      await waitPopoverState(page, false);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("menu-trigger")), true, "popover: Escape returns focus to trigger");

      // Non-modal Tab out onto subsequent focusable page control
      await trigger.focus();
      await page.keyboard.press("Enter");
      await waitPopoverState(page, true);
      // Tab through the 2 links + 1 more Tab to #outside-btn
      for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
      await waitPopoverState(page, false);
      assert.equal(await page.evaluate(() => document.activeElement?.id), "outside-btn", "popover: Tab out lands on next page control");

      // Same-page #anchor closes menu and hands focus to target
      await trigger.click();
      await waitPopoverState(page, true);
      await page.locator('#site-nav-menu a[href="#cuts"]').click();
      await waitPopoverState(page, false);
      assert.equal(await page.evaluate(() => location.hash), "#cuts", "popover: #anchor updates hash");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "cuts", "popover: #anchor focuses target");

      // Resize across breakpoint closes menu cleanly and reopens at narrow width
      await trigger.click();
      await waitPopoverState(page, true);
      await page.setViewportSize({ width: 1200, height: 844 });
      await waitPopoverState(page, false);
      await page.setViewportSize({ width: 390, height: 844 });
      await trigger.waitFor({ state: "visible" });
      await trigger.click();
      await waitPopoverState(page, true);

      // Normal link navigation works
      await Promise.all([
        page.waitForURL("**/other"),
        page.locator('#site-nav-menu a[href="/other"]').click(),
      ]);
      assert.equal(new URL(page.url()).pathname, "/other", "popover: normal link navigates");
      await ctx.close();
    }

    // 3. Exact documented snippet with NO subsequent focusable controls (Tab past end of document)
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await page.goto(`${srv.base}/custom-popover-end`, { waitUntil: "networkidle" });

      const trigger = page.locator(".menu-trigger");
      await trigger.focus();
      await page.keyboard.press("Enter");
      await waitPopoverState(page, true);
      // Tab across the 2 links, then Tab one more time past the end of the document
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      assert.equal(await page.locator("#site-nav-menu").evaluate((el) => el.matches(":popover-open")), true, "popover-end: still open on last link");
      await page.keyboard.press("Tab");
      await waitPopoverState(page, false);
      await ctx.close();
    }
  } finally {
    process.chdir(prevCwd);
    if (browser) await browser.close();
    if (server) server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
