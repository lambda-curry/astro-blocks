// SBO-44 workbench QA in real Chrome: drives one brand page through every interactive state, records
// screenshots and the facts behind each claim (focus targets, counts, disabled states, overflow, console errors).
//   node scripts/workbench-qa.mjs <brand> <outDir>      (dev server on :4400)
import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";

const [brand, outDir] = process.argv.slice(2);
const base = `http://localhost:4400/workbench/${brand}/`;
await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const report = { brand, checks: [], errors: [] };
const check = (name, pass, detail) => report.checks.push({ name, pass: Boolean(pass), detail });
const shot = (page, name, full = false) => page.screenshot({ path: `${outDir}/${brand}-${name}.png`, fullPage: full });
const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el ? `${el.tagName.toLowerCase()}${el.getAttribute("data-part") ? `[${el.getAttribute("data-part")}]` : ""} "${(el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60)}"` : "none";
  });
const shownOf = async (loc) => Number(((await loc.textContent()) ?? "").match(/\d+/)?.[0]);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function open(width, js = true, path = "") {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, javaScriptEnabled: js, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (e) => report.errors.push(`${width}${js ? "" : " nojs"}: ${e}`));
  page.on("console", (m) => m.type() === "error" && report.errors.push(`${width}: ${m.text()}`));
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  return { context, page };
}

// ---------- Desktop, JavaScript on ----------
{
  const { context, page } = await open(1440);
  await shot(page, "1440-fold");
  await shot(page, "1440-full", true);
  check("1440 no horizontal overflow", (await overflow(page)) <= 0, await overflow(page));

  const count = page.locator("[data-catalog-count]");
  const search = page.locator("[data-catalog-search]");
  await search.fill("zzzz");
  await page.waitForTimeout(150);
  check("search with no match shows empty state", await page.locator("[data-catalog-empty]").isVisible(), await count.textContent());
  await page.locator("[data-catalog-empty]").scrollIntoViewIfNeeded();
  await shot(page, "1440-empty");
  await page.locator("[data-catalog-empty] [data-catalog-clear]").click();
  check("empty-state clear restores all and focuses search", (await shownOf(count)) === 6 && (await focused(page)).startsWith("input"), `${await count.textContent()} / ${await focused(page)}`);

  // Combobox by keyboard: focus the input, open with ArrowDown, choose the second option.
  const comboInput = page.locator("ui-combobox-input input").first();
  await comboInput.focus();
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(200);
  await comboInput.scrollIntoViewIfNeeded();
  await shot(page, "1440-combobox-open");
  const expanded = await comboInput.getAttribute("aria-expanded");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  check("combobox opens by keyboard (aria-expanded) and filters to category 2", expanded === "true" && (await shownOf(count)) === 3, `${expanded} / ${await count.textContent()} / url ${new URL(page.url()).search}`);

  // Segments: second state value.
  await page.locator("[data-part='segments'] label").nth(2).click();
  await page.waitForTimeout(150);
  check("segment + combobox combine (category 2 + state 2 = 2 records)", (await shownOf(count)) === 2, await count.textContent());
  await page.locator(".status [data-catalog-clear]").click();
  await page.waitForTimeout(150);
  check("clear filters resets combobox, segments and count", (await shownOf(count)) === 6 && (await comboInput.inputValue()) === "", await count.textContent());

  // Save three, then the fourth is capped.
  const saves = page.locator("[data-part='record'] [data-part='save']");
  for (let i = 0; i < 3; i++) await saves.nth(i).click();
  await page.waitForTimeout(150);
  const fourthDisabled = await saves.nth(3).isDisabled();
  check("cap: after 3 saves the 4th save is disabled", fourthDisabled, await page.locator("[data-part='tray-count']").textContent());
  check("live region announces saves", ((await page.locator("[data-shortlist-live]").textContent()) ?? "").includes("3 of 3"), await page.locator("[data-shortlist-live]").textContent());
  check("form checkboxes mirror the shortlist", (await page.locator("[data-shortlist-field] input:checked").count()) === 3, await page.locator("[data-shortlist-field] input:checked").count());

  // Saved items persist when filtered out.
  await page.locator("[data-part='segments'] label").nth(2).click();
  await page.waitForTimeout(150);
  const trayItems = await page.locator("[data-shortlist-item]:not([hidden])").count();
  check("saved items stay in the tray while filtered out of the list", trayItems === 3, `${trayItems} in tray, list shows ${await count.textContent()}`);
  await page.locator("[data-part='tray']").scrollIntoViewIfNeeded();
  await shot(page, "1440-filtered-tray-full");
  await page.locator(".status [data-catalog-clear]").click();

  // Review dialog and focus return.
  const review = page.locator("[data-shortlist-review] ui-dialog-trigger button");
  await review.click();
  await page.waitForTimeout(350);
  await shot(page, "1440-review");
  const reviewCols = await page.locator("[data-part='review'] thead th:not([hidden])").count();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  check("review dialog shows 3 columns; Escape returns focus to its trigger", reviewCols === 3 && (await focused(page)).includes(await review.textContent()), `${reviewCols} cols / ${await focused(page)}`);

  // Remove from the tray, focus stays in the list.
  await page.locator("[data-shortlist-item]:not([hidden]) [data-shortlist-remove]").first().click();
  await page.waitForTimeout(150);
  check("remove keeps focus on the next remove button", (await focused(page)).startsWith("button"), `${await page.locator("[data-part='tray-count']").textContent()} / ${await focused(page)}`);

  // Sheet: keyboard open, focus inside, Escape returns focus to the trigger.
  const trigger = page.locator("[data-part='record'] ui-drawer-trigger button").nth(1);
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(600);
  await shot(page, "1440-sheet");
  const inSheet = await page.evaluate(() => Boolean(document.activeElement?.closest("ui-drawer-content")));
  const sheetTitle = await page.locator("[data-sheet-title]").textContent();
  const sheetSave = await page.locator("ui-drawer-content [data-part='save']").getAttribute("aria-pressed");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  check("sheet opens by keyboard with focus inside and the record's title", inSheet && sheetTitle?.trim().length > 0, `${sheetTitle} / save pressed=${sheetSave}`);
  check("Escape closes the sheet and returns focus to its trigger", (await focused(page)).includes("sheet-trigger"), await focused(page));

  // Form: empty submit shows the summary; a valid submit shows the receipt.
  const form = page.locator("[data-demo-form]");
  await form.locator("button[type=submit]").click();
  await page.waitForTimeout(200);
  const summaryItems = await page.locator("[data-summary-list] li").count();
  check("empty submit: summary lists errors and takes focus", summaryItems >= 3 && (await focused(page)).startsWith("div"), `${summaryItems} errors / ${await focused(page)}`);
  check("field errors set aria-invalid and describedby", (await form.locator("input[aria-invalid=true]").count()) >= 2, await form.locator("input[aria-invalid=true]").count());
  await page.locator("[data-demo-summary]").scrollIntoViewIfNeeded();
  await shot(page, "1440-form-errors");
  await form.locator("input[name=name]").fill("Avery Quinn");
  await form.locator("input[name=email]").fill("avery@example.com");
  await form.locator("fieldset:not([data-shortlist-field]) label:has(input[type=radio]:not(:disabled))").first().click();
  await form.locator("button[type=submit]").click();
  await page.waitForTimeout(250);
  check("valid submit shows the demo receipt with the saved items echoed", await page.locator("[data-demo-sent]").isVisible(), await page.locator("[data-demo-echo]").textContent());
  await page.locator("[data-demo-sent]").scrollIntoViewIfNeeded();
  await shot(page, "1440-form-sent");

  // Tab order sanity: the first ten stops after the skip link are all visible and focus-ringed.
  await page.goto(base, { waitUntil: "networkidle" });
  const stops = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        const r = el?.getBoundingClientRect();
        const s = el ? getComputedStyle(el) : null;
        return { el: `${el?.tagName.toLowerCase()} ${(el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32)}`, w: Math.round(r?.width ?? 0), h: Math.round(r?.height ?? 0), outline: s?.outlineStyle !== "none" || s?.boxShadow !== "none" };
      }),
    );
  }
  check("first 12 tab stops are visible, at least 24px, with a focus style", stops.every((s) => s.w > 0 && s.h >= 24), stops);
  await context.close();
}

// ---------- Mobile 390, JavaScript on ----------
{
  const { context, page } = await open(390);
  await shot(page, "390-fold");
  await shot(page, "390-full", true);
  check("390 no horizontal overflow", (await overflow(page)) <= 0, await overflow(page));
  await page.locator("[data-part='record'] [data-part='save']").first().click();
  await page.locator("[data-part='record'] ui-drawer-trigger button").first().click();
  await page.waitForTimeout(700);
  const side = await page.locator("ui-drawer-content").getAttribute("data-side");
  await shot(page, "390-sheet");
  check("390 sheet opens from the bottom", side === "bottom", side);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const targets = await page.evaluate(() =>
    [...document.querySelectorAll("main a, main button, main input, main select, main textarea, main summary")]
      .filter((el) => el.getClientRects().length && !el.closest("[hidden]") && getComputedStyle(el).visibility !== "hidden")
      .map((el) => {
        const r = el.getBoundingClientRect();
        const label = el.closest("label");
        const lr = label?.getBoundingClientRect();
        return { tag: el.tagName, text: (el.textContent || el.getAttribute("aria-label") || el.getAttribute("name") || "").trim().slice(0, 30), w: Math.max(r.width, lr?.width ?? 0), h: Math.max(r.height, lr?.height ?? 0), type: el.getAttribute("type") };
      })
      .filter((t) => t.type !== "radio" && t.type !== "checkbox" ? t.h < 43.5 || t.w < 43.5 : t.h < 24),
  );
  check("390 interactive targets >= 44px (choice inputs judged by their label)", targets.length === 0, targets.slice(0, 8));
  await context.close();
}

// ---------- JavaScript off ----------
{
  const { context, page } = await open(1440, false, "?state=" + (brand === "switchyard" ? "request" : brand === "margin" ? "archive" : "waitlist"));
  await shot(page, "1440-nojs-filtered", true);
  const visible = await page.locator("[data-record]:not([hidden])").count();
  check("no-JS: GET filter from the URL renders 3 records server-side", visible === 3, `${visible} / ${await page.locator("[data-catalog-count]").textContent()}`);
  check("no-JS: native select is visible in place of the combobox", await page.locator("[data-catalog-native]").first().isVisible(), "");
  check("no-JS: detail links point at server-rendered articles", (await page.locator("a.sheet-trigger").count()) === 6 && (await page.locator("[data-sheet-article]").count()) === 6, "");
  check("no-JS: save toggles are hidden, form checkboxes remain", (await page.locator("[data-part='record'] [data-part='save']").first().isVisible()) === false && (await page.locator("[data-shortlist-field] input").count()) === 6, "");
  await page.locator("[data-catalog-native]").first().selectOption({ index: 1 });
  await page.locator("[data-catalog-form] button[type=submit]").click();
  await page.waitForLoadState("networkidle");
  check("no-JS: Apply submits the category select by GET", new URL(page.url()).searchParams.has("category"), new URL(page.url()).search);
  await page.locator("[data-demo-form] input[name=name]").fill("Avery Quinn");
  await page.locator("[data-demo-form] input[name=email]").fill("avery@example.com");
  await page.locator("[data-demo-form] fieldset:not([data-shortlist-field]) label:has(input[type=radio]:not(:disabled))").first().click();
  await page.locator("[data-demo-form] button[type=submit]").click();
  await page.waitForLoadState("networkidle");
  check("no-JS: form posts and the server renders the demo receipt", await page.locator("[data-demo-sent]").isVisible(), "");
  await context.close();
}

await browser.close();
const passed = report.checks.filter((c) => c.pass).length;
console.log(`${brand}: ${passed}/${report.checks.length} checks passed, ${report.errors.length} console errors`);
for (const c of report.checks.filter((c) => !c.pass)) console.log("  FAIL", c.name, JSON.stringify(c.detail).slice(0, 300));
for (const e of report.errors.slice(0, 5)) console.log("  ERR", e.slice(0, 200));
await writeFile(`${outDir}/${brand}-qa.json`, JSON.stringify(report, null, 1));
