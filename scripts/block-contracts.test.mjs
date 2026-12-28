// Compiled Astro + Chromium behavioral contract proofs for Astro Blocks release evaluation:
// 1) Portable CMS edit attributes & media slot composition (without hardwiring EmDash into blocks)
// 2) Interactive section contracts (CompareChoices, InquiryForm, ProgramList + ChoiceRow + StickyTray)
// 3) Synthetic e-commerce interaction coverage on current blocks (mocked catalog/variants/cart only; zero payments)
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { cp, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "astro";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };

async function buildAndServe(t, pages) {
  // Place temporary Astro build root beside repo so rename() never crosses filesystems (avoids EXDEV on external workdrives).
  const dir = await mkdtemp(join(ROOT, ".contracts-tmp-"));
  let server = null;
  const cleanup = async () => {
    if (server) {
      const s = server;
      server = null;
      await new Promise((done) => s.close(done));
    }
    await rm(dir, { recursive: true, force: true });
  };
  t.after(cleanup);
  try {
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    await cp(join(ROOT, "src/components"), join(dir, "src/components"), { recursive: true });
    await cp(join(ROOT, "src/styles"), join(dir, "src/styles"), { recursive: true });
    await writeFile(join(dir, "astro.config.mjs"), "export default { output: 'static' };\n");
    for (const [rel, content] of Object.entries(pages)) {
      const target = join(dir, "src/pages", rel);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    await build({ root: dir, logLevel: "silent" });
    const dist = join(dir, "dist");
    server = createServer(async (req, res) => {
      const pathname = new URL(req.url, "http://127.0.0.1").pathname;
      const rel = pathname === "/" ? "index.html" : pathname.endsWith("/") ? `${pathname.slice(1)}index.html` : `${pathname.slice(1)}/index.html`;
      const file = join(dist, rel);
      try {
        const data = await readFile(file);
        res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" }).end(data);
      } catch {
        try {
          const direct = await readFile(join(dist, pathname.slice(1)));
          res.writeHead(200, { "Content-Type": MIME[extname(pathname)] || "application/octet-stream" }).end(direct);
        } catch {
          res.writeHead(404).end("Not found");
        }
      }
    });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    return { baseUrl: `http://127.0.0.1:${server.address().port}` };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

async function openBrowser(t) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  return browser;
}

const layoutHead = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>`;
const svgData = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect width="600" height="400" fill="#2c4f43"/></svg>');

test("portable CMS edit attributes and media slots survive compilation on Article, ReadingArticle, and HeroDispatch", async (t) => {
  const harness = await buildAndServe(t, {
    "cms-reading.astro": `---
import "../styles/tokens.css";
import ReadingArticle from "../components/blocks/ReadingArticle.astro";
const editTitle = { "data-emdash-edit": "posts:post-1:title" };
const editDek = { "data-emdash-edit": "posts:post-1:excerpt" };
const editMedia = { "data-emdash-edit": "posts:post-1:featured_image" };
---
${layoutHead}
<main>
  <ReadingArticle
    title="Peat shelf erosion beside the north sluice"
    dek="A 12cm slump along the tidal creek bank."
    headingAttrs={editTitle}
    dekAttrs={editDek}
    headings={[{ depth: 2, slug: "measured-shift", text: "Measured shift" }, { depth: 2, slug: "next-check", text: "Next check" }]}
  >
    <div slot="media" {...editMedia}><img src="${svgData}" alt="Original botanical field illustration" width="600" height="400" /></div>
    <h2 id="measured-shift">Measured shift</h2>
    <p>Observed after spring tide.</p>
    <h2 id="next-check">Next check</h2>
    <p>Scheduled for next neap tide.</p>
    <details slot="after"><summary>Report a factual correction</summary><p>Logged at the monthly tide walk.</p></details>
  </ReadingArticle>
</main></body></html>`,
    "cms-no-media.astro": `---
import "../styles/tokens.css";
import Article from "../components/blocks/Article.astro";
import HeroDispatch from "../components/blocks/HeroDispatch.astro";
const editTitle = { "data-emdash-edit": "posts:post-2:title" };
const editLead = { "data-emdash-edit": "posts:post-2:hero_title" };
---
${layoutHead}
<main>
  <HeroDispatch layout="masthead" eyebrow="Field note">
    <h1 slot="heading" {...editLead}>Curlew roost counts below the old breakwater</h1>
  </HeroDispatch>
  <Article title="Curlew roost counts" headingAttrs={editTitle} headingLevel={2}>
    <p>Eighteen curlews at high water with no media plate attached.</p>
  </Article>
</main></body></html>`,
  });

  const browser = await openBrowser(t);
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.goto(`${harness.baseUrl}/cms-reading`, { waitUntil: "networkidle" });
    const reading = await page.evaluate(() => ({
      h1Edit: document.querySelector("h1")?.getAttribute("data-emdash-edit"),
      dekEdit: document.querySelector("[data-emdash-edit='posts:post-1:excerpt']")?.textContent?.trim(),
      mediaEdit: document.querySelector("[data-emdash-edit='posts:post-1:featured_image'] img")?.getAttribute("alt"),
      tocLinks: [...document.querySelectorAll("a[href='#measured-shift'], a[href='#next-check']")].length,
      summaries: [...document.querySelectorAll("details summary")].map((s) => s.textContent?.trim()),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    assert.equal(reading.h1Edit, "posts:post-1:title");
    assert.match(reading.dekEdit ?? "", /12cm slump/);
    assert.equal(reading.mediaEdit, "Original botanical field illustration");
    assert.ok(reading.tocLinks >= 2, `expected TOC links at ${width}px`);
    assert.ok(reading.summaries.includes("Report a factual correction"), `expected after-slot summary at ${width}px`);
    assert.equal(reading.overflow, 0, `no overflow at ${width}px`);

    await page.goto(`${harness.baseUrl}/cms-no-media`, { waitUntil: "networkidle" });
    const noMedia = await page.evaluate(() => ({
      leadEdit: document.querySelector("h1")?.getAttribute("data-emdash-edit"),
      articleEdit: document.querySelector("h2")?.getAttribute("data-emdash-edit"),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    assert.equal(noMedia.leadEdit, "posts:post-2:hero_title");
    assert.equal(noMedia.articleEdit, "posts:post-2:title");
    assert.equal(noMedia.overflow, 0, `no overflow without media at ${width}px`);
    await page.close();
  }
});

test("CompareChoices, InquiryForm (local-draft + no-JS), and ProgramList satisfy full behavioral contracts", async (t) => {
  const harness = await buildAndServe(t, {
    "compare.astro": `---
import "../styles/tokens.css";
import CompareChoices from "../components/blocks/CompareChoices.astro";
const columns = [
  { key: "weight", label: "Weight" },
  { key: "finish", label: "Finish" },
];
const items = [
  { id: "folio", title: "Folio", category: "Flat", subtitle: "$95", specs: { weight: "420g", finish: "Matte" } },
  { id: "long", title: "Long", category: "Object", subtitle: "$140", specs: { weight: null, finish: "Raw" } },
  { id: "crate", title: "Crate", category: "Object", subtitle: "$210", specs: { weight: "1.1kg", finish: "Waxed" } },
];
---
${layoutHead}<main><CompareChoices title="Compare cases" caption="Case comparison" columns={columns} items={items} max={2} /></main></body></html>`,
    "inquiry.astro": `---
import "../styles/tokens.css";
import InquiryForm from "../components/blocks/InquiryForm.astro";
---
${layoutHead}<main><InquiryForm title="Request a quote" storageMode="local-draft" storageKey="test-inquiry-draft" notice="Saved only on this device." /></main></body></html>`,
    "program.astro": `---
import "../styles/tokens.css";
import ProgramList from "../components/blocks/ProgramList.astro";
import ProgramRow from "../components/blocks/ProgramRow.astro";
import ChoiceRow from "../components/ui/ChoiceRow.astro";
import StickyTray from "../components/ui/StickyTray.astro";
---
${layoutHead}<main>
  <ProgramList title="Screenings">
    <ProgramRow time="19:00" title="The Long Water" href="#detail-long-water" meta="The Regal · £9">
      <ChoiceRow slot="control" name="pick" value="long-water" label="Select The Long Water" price="£9" />
    </ProgramRow>
  </ProgramList>
  <div id="detail-long-water" tabindex="-1">Film details</div>
  <StickyTray id="plan-tray" label="Screening plan" hidden>
    <span id="tray-count" aria-live="polite">0 selected</span>
    <button type="button" id="tray-clear">Clear</button>
  </StickyTray>
  <script is:inline>
    const boxes = [...document.querySelectorAll('input[name="pick"]')];
    const tray = document.getElementById('plan-tray');
    const count = document.getElementById('tray-count');
    const clear = document.getElementById('tray-clear');
    const sync = () => {
      const n = boxes.filter((b) => b.checked).length;
      tray.hidden = n === 0;
      count.textContent = n + ' selected';
    };
    boxes.forEach((b) => b.addEventListener('change', sync));
    clear.addEventListener('click', () => { boxes.forEach((b) => (b.checked = false)); sync(); boxes[0].focus(); });
  </script>
</main></body></html>`,
  });

  const browser = await openBrowser(t);
  // 1. CompareChoices contract (assert visible table, scoped headers, Unknown preserved, and Clear hides table + restores focus)
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${harness.baseUrl}/compare`, { waitUntil: "networkidle" });
  const checks = page.locator('input[type="checkbox"]');
  assert.equal(await checks.count(), 3);
  await checks.nth(0).check();
  await checks.nth(1).check();
  assert.equal(await checks.nth(2).isDisabled(), true, "3rd option disabled at cap=2");
  const table = page.locator("table");
  assert.equal(await table.isVisible(), true, "comparison table must be visibly rendered");
  const tableInfo = await page.evaluate(() => ({
    scopedHeaders: document.querySelectorAll("table th[scope]").length,
    text: document.querySelector("table")?.innerText ?? "",
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  assert.ok(tableInfo.scopedHeaders >= 2, "table uses scoped headers");
  assert.match(tableInfo.text, /Folio/);
  assert.match(tableInfo.text, /Long/);
  assert.match(tableInfo.text, /Unknown/, "Unknown value visibly rendered");
  assert.equal(tableInfo.overflow, 0);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  assert.equal(await checks.nth(0).isChecked(), false);
  assert.equal(await checks.nth(2).isDisabled(), false);
  assert.equal(await table.isVisible(), false, "Clear must hide comparison table");
  const activeTag = await page.evaluate(() => document.activeElement?.tagName);
  assert.notEqual(activeTag, "BODY", "Clear restores focus off BODY");

  // 2. InquiryForm local-draft validation, real localStorage persistence, visible receipt/edit, and visible storage error
  await page.goto(`${harness.baseUrl}/inquiry`, { waitUntil: "networkidle" });
  await page.locator('button[type="submit"]').click();
  const visibleAlert = page.locator('[role="alert"]:visible').first();
  assert.equal(await visibleAlert.isVisible(), true, "empty submit renders visible alert");
  assert.ok(((await visibleAlert.innerText()) || "").trim().length > 0, "visible alert carries non-empty validation text");
  await page.locator('input[name="name"]').fill("Mara Lind");
  await page.locator('input[name="email"]').fill("mara@example.test");
  await page.locator('textarea[name="message"]').fill("250 letterpress cards");
  await page.locator('button[type="submit"]').click();
  const persisted = JSON.parse((await page.evaluate(() => localStorage.getItem("test-inquiry-draft"))) ?? "null");
  assert.deepEqual(
    persisted?.fields,
    { name: "Mara Lind", email: "mara@example.test", message: "250 letterpress cards" },
    "all submitted fields including message must persist in localStorage",
  );
  assert.equal(await page.locator("form").isVisible(), false, "saved form collapses behind receipt");
  const receiptBox = page.locator("[data-if-receipt]");
  assert.equal(await receiptBox.isVisible(), true, "receipt container itself must be visible after save");
  const visibleReceipt = await receiptBox.innerText();
  assert.match(visibleReceipt, /saved on this device only/i);
  assert.match(visibleReceipt, /nothing was sent/i);
  await page.getByRole("button", { name: /edit/i }).click();
  assert.equal(await page.locator("form").isVisible(), true, "Edit restores visible form");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("name")), "name");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("QuotaExceededError");
    };
  });
  await page.locator('button[type="submit"]').click();
  const storageAlert = page.locator('[role="alert"]:visible').first();
  assert.equal(await storageAlert.isVisible(), true, "storage failure renders visible accessible alert");
  assert.match((await storageAlert.innerText()) ?? "", /storage|save|device/i);

  // 3. ProgramList independent link vs checkbox
  await page.goto(`${harness.baseUrl}/program`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "The Long Water" }).click();
  assert.equal(await page.locator('input[name="pick"]').isChecked(), false, "title link never toggles sibling checkbox");
  await page.locator('input[name="pick"]').check();
  assert.equal(await page.locator("#tray-count").isVisible(), true);
  assert.equal(await page.locator("#tray-count").innerText(), "1 selected");
  await page.locator("#tray-clear").click();
  assert.equal(await page.locator('input[name="pick"]').isChecked(), false);
  await page.close();

  // 4. InquiryForm no-JS safety (must never transmit local-draft data)
  const noJsContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const noJsPage = await noJsContext.newPage();
  await noJsPage.goto(`${harness.baseUrl}/inquiry`, { waitUntil: "load" });
  const noJs = await noJsPage.evaluate(() => ({
    disabledSubmit: document.querySelector('button[type="submit"]')?.matches(":disabled"),
    noscriptVisible: Boolean(document.querySelector("noscript")),
  }));
  assert.equal(noJs.disabledSubmit, true, "local-draft submit disabled without JS");
  assert.equal(noJs.noscriptVisible, true, "noscript notice present");
  await noJsContext.close();
});

test("synthetic commerce interaction coverage on FilterCollection + ChoiceRow + StickyTray (mocked data only, no payments)", async (t) => {
  const harness = await buildAndServe(t, {
    "shop-synth.astro": `---
import "../styles/tokens.css";
import FilterCollection from "../components/blocks/FilterCollection.astro";
import ChoiceRow from "../components/ui/ChoiceRow.astro";
import StickyTray from "../components/ui/StickyTray.astro";
const filters = [
  {
    name: "collection",
    label: "Collection",
    options: [
      { value: "pour-over", label: "Pour-Over" },
      { value: "mugs", label: "Mugs" },
      { value: "platters", label: "Platters" },
    ],
  },
];
const products = [
  { id: "ash", title: "Ash Glaze Pour-Over", summary: "Stoneware dripper in speckled ash.", meta: "$48 · In stock", filters: { collection: "pour-over" }, href: "#p-ash" },
  { id: "mug", title: "Kiln Mug — Cobalt", summary: "Wheel-thrown 10oz mug.", meta: "$32 · Low stock (2 left)", filters: { collection: "mugs" }, href: "#p-mug" },
  { id: "platter", title: "Salt Serving Platter", summary: "Discontinued seasonal run.", meta: "$96 · Sold out", filters: { collection: "platters" }, href: "#p-platter" },
];
---
${layoutHead}<main>
  <FilterCollection title="Ceramics Collection (Synthetic Fixture)" filters={filters} items={products} emptyTitle="No matching pieces" emptyText="Try clearing your search or collection filter." />
  <section aria-labelledby="variants-h">
    <h2 id="variants-h">Synthetic Variant &amp; Bag Demo</h2>
    <ChoiceRow name="bag" value="ash:4800" label="Ash Glaze Pour-Over — Matte Ash ($48, In stock)" price="$48" />
    <ChoiceRow name="bag" value="mug:3200" label="Kiln Mug — Cobalt ($32, Low stock)" price="$32" />
    <ChoiceRow name="bag" value="platter:9600" label="Salt Serving Platter — Sold out" price="Sold out" disabled />
    <p id="bag-status" role="status" aria-live="polite">Bag empty</p>
  </section>
  <StickyTray id="bag-tray" label="Synthetic bag" hidden>
    <span id="bag-total">$0.00</span>
    <button type="button" id="bag-remove">Clear bag</button>
    <button type="button" id="demo-handoff">Demo checkout handoff (no payment)</button>
  </StickyTray>
  <p id="handoff-msg" role="status" aria-live="polite"></p>
  <script is:inline>
    const boxes = [...document.querySelectorAll('input[name="bag"]')];
    const tray = document.getElementById('bag-tray');
    const totalEl = document.getElementById('bag-total');
    const statusEl = document.getElementById('bag-status');
    const handoffEl = document.getElementById('handoff-msg');
    const sync = () => {
      const picked = boxes.filter((b) => b.checked);
      const cents = picked.reduce((sum, b) => sum + Number(b.value.split(':')[1]), 0);
      tray.hidden = picked.length === 0;
      totalEl.textContent = '$' + (cents / 100).toFixed(2);
      statusEl.textContent = picked.length ? picked.length + ' items in synthetic bag (' + totalEl.textContent + ')' : 'Bag empty';
    };
    boxes.forEach((b) => b.addEventListener('change', sync));
    document.getElementById('bag-remove').addEventListener('click', () => {
      boxes.forEach((b) => (b.checked = false));
      sync();
      document.getElementById('variants-h').setAttribute('tabindex', '-1');
      document.getElementById('variants-h').focus();
    });
    document.getElementById('demo-handoff').addEventListener('click', () => {
      handoffEl.textContent = 'Synthetic handoff recorded locally only. No payment or order was created.';
    });
  </script>
</main></body></html>`,
  });

  const browser = await openBrowser(t);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${harness.baseUrl}/shop-synth`, { waitUntil: "networkidle" });
  const emptyHeading = page.getByText("No matching pieces");
  assert.equal(await emptyHeading.isVisible(), false, "empty state hidden while products match");
  // Filter via accessible combobox, verify VISIBLE zero-match empty state, and recover cleanly
  await page.getByRole("button", { name: "Show Collection options" }).click();
  await page.getByRole("option", { name: "Mugs" }).click();
  assert.equal(await page.locator(".filter-collection .fc-card:visible, .filter-collection li:visible").count(), 1);
  const searchInput = page.locator('.filter-collection input[type="search"]');
  await searchInput.fill("nonexistent-glaze-xyz");
  assert.equal(await emptyHeading.isVisible(), true, "empty state must be visibly displayed on zero results");
  await searchInput.fill("");
  await page.getByRole("button", { name: "Clear Collection" }).click();
  assert.equal(await emptyHeading.isVisible(), false, "empty state hides again after clearing filters");
  assert.equal(await page.locator(".filter-collection .fc-card:visible, .filter-collection li:visible").count(), 3);

  // Sold-out variant is disabled; selecting 2 valid variants computes exact minor-unit total
  const bagChecks = page.locator('input[name="bag"]');
  assert.equal(await bagChecks.nth(2).isDisabled(), true, "sold-out variant disabled");
  await bagChecks.nth(0).check();
  await bagChecks.nth(1).check();
  assert.equal(await page.locator("#bag-total").isVisible(), true);
  assert.equal(await page.locator("#bag-total").innerText(), "$80.00");
  assert.match((await page.locator("#bag-status").innerText()) ?? "", /2 items/);

  // Demo checkout handoff is honest & local-only (zero payment inputs or navigation)
  assert.equal(await page.locator('input[autocomplete*="cc-"]').count(), 0, "no real payment fields");
  await page.locator("#demo-handoff").click();
  assert.equal(await page.locator("#handoff-msg").isVisible(), true);
  assert.match((await page.locator("#handoff-msg").innerText()) ?? "", /No payment or order/);

  // Clear restores focus to heading cleanly and zero overflow at 390px
  await page.locator("#bag-remove").click();
  assert.equal(await page.evaluate(() => document.activeElement?.id), "variants-h");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await page.close();
});
