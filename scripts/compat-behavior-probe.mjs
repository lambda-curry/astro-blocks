#!/usr/bin/env node
// Mixed-page browser verification probe for SBO-272 #6, #7, and #8:
// - #6: InquiryForm error labels for wrapped ChoiceRow checkboxes alongside ChoiceGroup
// - #7: Unique per-instance DOM IDs (forms, drawers, headers, heroes, compare, seal)
//       with label->input focus isolation, explicit ID preservation, and isolated local-draft persistence
// - #8: Detached CompareTray (cards={false}) non-overlapping stacking and coordinated scrollPaddingBottom
//
// Usage: node scripts/compat-behavior-probe.mjs
// Exits 0 when every check passes, 1 otherwise.
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { chromium } from "playwright-core";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEFAULT_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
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
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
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

const mixedPageSource = `---
import "../styles/tokens.css";
import HeaderFloating from "../components/blocks/HeaderFloating.astro";
import HeaderTransparent from "../components/blocks/HeaderTransparent.astro";
import HeaderCatalog from "../components/blocks/HeaderCatalog.astro";
import HeaderEditorial from "../components/blocks/HeaderEditorial.astro";
import HeaderStudio from "../components/blocks/HeaderStudio.astro";
import HeaderPhotoRail from "../components/blocks/HeaderPhotoRail.astro";
import NavDrawer from "../components/ui/NavDrawer.astro";
import InquiryForm from "../components/blocks/InquiryForm.astro";
import Field from "../components/ui/Field.astro";
import SelectField from "../components/ui/SelectField.astro";
import ChoiceGroup from "../components/ui/ChoiceGroup.astro";
import ChoiceRow from "../components/ui/ChoiceRow.astro";
import InputGroup from "../components/ui/InputGroup.astro";
import HeroFrontDesk from "../components/blocks/HeroFrontDesk.astro";
import HeroProgram from "../components/blocks/HeroProgram.astro";
import Compare from "../components/blocks/Compare.astro";
import Schedule from "../components/blocks/Schedule.astro";
import Seal from "../components/ui/Seal.astro";
import FilterCollection from "../components/blocks/FilterCollection.astro";
import CompareTray from "../components/blocks/CompareTray.astro";

const navLinks = [
  { label: "Forms", href: "#forms-area" },
  { label: "Catalog", href: "#det-fc-1" },
  { label: "Compare", href: "#compare-area" },
];

const itemsA = [
  { id: "a1", title: "Alpine Press", summary: "Letterpress studio." },
  { id: "a2", title: "Basin Foundry", summary: "Metal type workshop." },
];
const itemsB = [
  { id: "b1", title: "Delta Loom", summary: "Textile sampling loom." },
  { id: "b2", title: "Echo Kiln", summary: "Ceramic studio." },
];
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Compat Behavior Probe</title>
    <style is:global>
      body { margin: 0; font-family: system-ui, sans-serif; }
      main { max-width: 72rem; margin: 0 auto; padding: 1.5rem 1rem 8rem; display: grid; gap: 2rem; }
      .panel { border: 1px solid #cbd5e1; padding: 1rem; display: grid; gap: 1rem; }
      .row { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; }
    </style>
  </head>
  <body>
    <HeaderFloating brand="Floating One" sticky={false} links={navLinks} />
    <HeaderFloating brand="Floating Collide" sticky={false} links={navLinks} menuId="site-menu" />
    <HeaderFloating id="site-menu" brand="Floating Root Collide" sticky={false} links={navLinks} />
    <div style="position: relative; min-height: 5rem; background: #1f4f5f;">
      <HeaderTransparent brand="Transparent Two" solidOnScroll={false} links={navLinks} />
    </div>
    <HeaderCatalog brand="Catalog One" departments={navLinks}><span slot="mark">A</span></HeaderCatalog>
    <HeaderCatalog brand="Catalog Two" departments={navLinks}><span slot="mark">B</span></HeaderCatalog>
    <HeaderEditorial layout="edition" brand="Edition One" links={navLinks} />
    <HeaderEditorial layout="edition" brand="Edition Two" links={navLinks} />
    <HeaderStudio brand="Studio One" links={navLinks} />
    <HeaderStudio brand="Studio Two" links={navLinks} />
    <HeaderPhotoRail brand="Rail One" links={navLinks} />
    <HeaderPhotoRail brand="Rail Two" links={navLinks} />

    <main id="main">
      <h1>Compat Behavior Probe</h1>

      <div class="row">
        <Field label="SDK Drawer Content Collision Pre" name="nav-drawer-content" />
        <Field label="SDK Drawer Description Collision Pre" name="nav-drawer-description" />
        <NavDrawer triggerLabel="Drawer One" description="Drawer one desc" links={navLinks} />
        <NavDrawer triggerLabel="Drawer Two" description="Drawer two desc" links={navLinks} />
        <Field label="SDK Drawer Content Collision Post" name="nav-drawer-2-content" />
        <NavDrawer menuId="explicit-drawer" triggerLabel="Explicit Drawer" links={navLinks} />
      </div>

      <section id="forms-area" class="panel">
        <InquiryForm title="Default Draft 1" storageMode="local-draft" submitLabel="Save Draft 1" data-probe-draft="1" />
        <InquiryForm id="name" title="Root Collides Default Field" storageMode="local-draft" submitLabel="Save Root Collide" data-probe-draft="rootcollide" />
        <InquiryForm title="Default Draft 2" storageMode="local-draft" submitLabel="Save Draft 2" data-probe-draft="2" />
        <InquiryForm title="Colliding Explicit Key" storageMode="local-draft" storageKey="inquiry-draft" submitLabel="Save Collide" data-probe-draft="collide" />
        <InquiryForm title="Empty Key" storageMode="local-draft" storageKey="" submitLabel="Save Empty" data-probe-draft="empty" />
        <InquiryForm
          id="explicit-inquiry"
          title="Explicit Draft"
          storageMode="local-draft"
          storageKey="explicit-custom-storage-key"
          submitLabel="Save Explicit"
          data-probe-draft="explicit"
        />

        <InquiryForm
          id="choice-row-inquiry"
          title="ChoiceRow Label Test"
          storageMode="local-draft"
          submitLabel="Validate ChoiceRow"
        >
          <div slot="fields" style="display: grid; gap: 1rem;">
            <Field label="Contact name" name="contact_name" required />
            <ChoiceGroup
              legend="Preferred window"
              name="window"
              type="radio"
              required
              options={[
                { label: "Morning", value: "morning" },
                { label: "Afternoon", value: "afternoon" },
              ]}
            />
            <ChoiceRow type="checkbox" name="terms_ok" value="yes" required id="custom-terms">
              I confirm this is a local browser draft only.
              <span slot="aside">Required</span>
            </ChoiceRow>
          </div>
        </InquiryForm>

        <InquiryForm
          title="Server Default 1"
          storageMode="server"
          errors={[{ field: "email", label: "Enter default email 1." }]}
          data-probe-srv-default="1"
        />
        <InquiryForm
          title="Server Default 2"
          storageMode="server"
          errors={[{ field: "email", label: "Enter default email 2." }]}
          data-probe-srv-default="2"
        />
        <Field id="email-6" name="signup" label="Newsletter" />
        <InquiryForm
          title="Receipt Form"
          storageMode="server"
          receipt={{ title: "Sent", text: "Received." }}
        />
        <InquiryForm
          title="Server Custom 1"
          storageMode="server"
          errors={[{ field: "phone", label: "Enter phone for form 1." }, { field: "mobile", label: "Enter mobile 1." }]}
          data-probe-server="1"
        >
          <div slot="fields">
            <Field label="Phone 1" name="phone" required />
            <Field label="Mobile 1" name="mobile" required />
          </div>
        </InquiryForm>
        <InquiryForm
          title="Server Custom 2"
          storageMode="server"
          errors={[
            { field: "phone", label: "Enter phone for form 2." },
            { field: "mobile", label: "Enter mobile 2." },
            { field: "quantity", label: "Enter quantity." },
          ]}
          data-probe-server="2"
        >
          <div slot="fields">
            <Field label="Phone 2" name="phone" data-id="tracking-id" required />
            <Field label="Mobile 2" name="mobile" data-id="mobile" required />
            <Field label="Quantity 1" id="quantity-1" name="quantity" />
            <Field label="Quantity 2" id="quantity" name="quantity" title="Quantity > 0" required />
          </div>
        </InquiryForm>

        <form class="panel" data-custom-form="1">
          <h2>Custom Form 1</h2>
          <Field label="Stock" name="stock" hint="Forward derived-id collision check" />
          <Field label="Stock hint" name="stock-hint" />
          <Field label="Reverse hint" name="rev-hint" />
          <Field label="Reverse" name="rev" hint="Reverse derived-id collision check" />
          <Field label="SDK Trigger Pre" name="sdk-sel-trigger" />
          <SelectField
            label="SDK Select Pre"
            name="sdk-sel"
            options={[{ label: "Choose…", value: "" }, { label: "One", value: "one" }]}
          />
          <SelectField
            label="SDK Select Post"
            name="sdk-sel-post"
            options={[{ label: "Choose…", value: "" }, { label: "Two", value: "two" }]}
          />
          <Field label="SDK Trigger Post" name="sdk-sel-post-trigger" />
          <Field label="Color Value Pre" name="color-value" />
          <SelectField
            label="Color Pre"
            name="color"
            options={[{ label: "Choose…", value: "" }, { label: "Red", value: "red" }]}
          />
          <SelectField
            label="Color Post"
            name="color2"
            options={[{ label: "Choose…", value: "" }, { label: "Blue", value: "blue" }]}
          />
          <Field label="Color Value Post" name="color2-value" />
          <Field label="Email (Form 1)" name="email" type="email" hint="Hint 1" />
          <SelectField
            label="Topic (Form 1)"
            name="topic"
            hint="Topic hint 1"
            options={[{ label: "Choose…", value: "" }, { label: "Print", value: "print" }]}
          />
          <ChoiceGroup
            legend="Plan (Form 1)"
            name="plan"
            options={[{ label: "Starter 1", value: "starter" }, { label: "Studio 1", value: "studio" }]}
          />
          <InputGroup label="Quick Email (Form 1)" name="subscribe" type="email" action="Join 1" />
        </form>

        <form class="panel" data-custom-form="2">
          <h2>Custom Form 2</h2>
          <Field label="Email (Form 2)" name="email" type="email" hint="Hint 2" />
          <SelectField
            label="Topic (Form 2)"
            name="topic"
            hint="Topic hint 2"
            options={[{ label: "Choose…", value: "" }, { label: "Bindery", value: "bindery" }]}
          />
          <ChoiceGroup
            legend="Plan (Form 2)"
            name="plan"
            options={[{ label: "Starter 2", value: "starter" }, { label: "Studio 2", value: "studio" }]}
          />
          <InputGroup label="Quick Email (Form 2)" name="subscribe" type="email" action="Join 2" />
          <Field id="explicit-email-id" label="Explicit Email" name="email" type="email" />
        </form>
      </section>

      <section id="compare-area" class="panel">
        <HeroFrontDesk title="Desk 1" tasks={[{ label: "Task A", href: "#main" }]} />
        <HeroFrontDesk title="Desk 2" tasks={[{ label: "Task B", href: "#main" }]} />
        <HeroFrontDesk id="explicit-desk" title="Explicit Desk" tasks={[{ label: "Task C", href: "#main" }]} />

        <HeroProgram title="Program 1" sessions={[{ day: "Fri", date: "12 Jun", title: "Talk 1" }]} />
        <HeroProgram title="Program 2" sessions={[{ day: "Sat", date: "13 Jun", title: "Talk 2" }]} />
        <HeroProgram id="explicit-program" title="Explicit Program" sessions={[{ day: "Sun", date: "14 Jun", title: "Talk 3" }]} />

        <Compare
          caption="Spec Comparison"
          options={[{ name: "A" }, { name: "B" }]}
          groups={[{ rows: [{ label: "Weight", values: ["100g", "200g"], note: 1 }] }]}
          notes={["Measured dry."]}
        />
        <Compare
          caption="Spec Comparison"
          options={[{ name: "C" }, { name: "D" }]}
          groups={[{ rows: [{ label: "Weight", values: ["300g", "400g"], note: 1 }] }]}
          notes={["Measured wet."]}
        />
        <Compare
          id="explicit-compare"
          caption="Spec Comparison"
          options={[{ name: "E" }, { name: "F" }]}
          groups={[{ rows: [{ label: "Weight", values: ["500g", "600g"], note: 1 }] }]}
          notes={["Measured packed."]}
        />

        <div class="row">
          <Seal text="STUDIO EDITION" center="2026" />
          <Seal text="STUDIO EDITION" center="2026" />
          <Seal id="explicit-seal" text="STUDIO EDITION" center="2026" />
        </div>

        <Schedule
          title="Workshop"
          days={[{ label: "Monday", sessions: [{ time: "09:00", title: "Opening" }] }]}
        />
        <Schedule
          id="workshop-monday"
          title="Follow-up"
          days={[{ label: "Tuesday", sessions: [{ time: "10:00", title: "Closing" }] }]}
        />
      </section>

      <FilterCollection id="det-fc-1" idPrefix="det1" title="Detached Scope 1" toggleLabel="Pick A" items={itemsA} />
      <CompareTray
        id="det-ct-1"
        cards={false}
        for="det-fc-1"
        max={2}
        columns={[{ key: "k", label: "K" }]}
        items={itemsA.map((x) => ({ id: x.id, title: x.title, specs: { k: "1" } }))}
      />

      <FilterCollection id="det-fc-2" idPrefix="det2" title="Detached Scope 2" toggleLabel="Pick B" items={itemsB} />
      <CompareTray
        id="det-ct-2"
        cards={false}
        for="det-fc-2"
        max={2}
        columns={[{ key: "k", label: "K" }]}
        items={itemsB.map((x) => ({ id: x.id, title: x.title, specs: { k: "2" } }))}
      />
    </main>
  </body>
</html>
`;

const checks = [];
function record(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const prevCwd = process.cwd();
const dir = await realpath(await mkdtemp(join(tmpdir(), "astro-blocks-compat-probe-")));
let server;
let browser;
try {
  await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
  await mkdir(join(dir, "src/pages"), { recursive: true });
  await cp(join(ROOT, "src/components"), join(dir, "src/components"), { recursive: true });
  await cp(join(ROOT, "src/styles"), join(dir, "src/styles"), { recursive: true });
  await writeFile(
    join(dir, "astro.config.mjs"),
    `import { defineConfig } from "astro/config";\nexport default defineConfig({ output: "static", devToolbar: { enabled: false } });\n`,
  );
  await writeFile(join(dir, "src/pages/index.astro"), mixedPageSource);
  await writeFile(
    join(dir, "src/components/AsyncDelay.astro"),
    `---\nconst { ms = 0 } = Astro.props;\nawait new Promise((r) => setTimeout(r, ms));\n---\n<slot />\n`,
  );
  const asyncOrderPage = (salesMs, supportMs) => `---
import "../styles/tokens.css";
import AsyncDelay from "../components/AsyncDelay.astro";
import Field from "../components/ui/Field.astro";
import InquiryForm from "../components/blocks/InquiryForm.astro";
---
<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Async Order</title></head>
  <body>
    <Field label="Contact Pre" name="contact" />
    <AsyncDelay ms={${salesMs}}><InquiryForm title="Sales" storageMode="local-draft" data-async-form="sales" /></AsyncDelay>
    <AsyncDelay ms={${supportMs}}><InquiryForm title="Support" storageMode="local-draft" data-async-form="support" /></AsyncDelay>
    <AsyncDelay ms={${salesMs}}><InquiryForm id="contact" title="Id Sales" storageMode="local-draft" data-async-id="sales" /></AsyncDelay>
    <AsyncDelay ms={${supportMs}}><InquiryForm id="contact-2" title="Id Support" storageMode="local-draft" data-async-id="support" /></AsyncDelay>
  </body>
</html>
`;
  await writeFile(join(dir, "src/pages/async-order-1.astro"), asyncOrderPage(5, 40));
  await writeFile(join(dir, "src/pages/async-order-2.astro"), asyncOrderPage(40, 5));

  process.chdir(dir);
  await build({ root: dir, logLevel: "silent" });
  const srv = await serveDir(join(dir, "dist"));
  server = srv.server;

  const executablePath = process.env.CHROME_PATH || (existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  page.on("pageerror", (err) => consoleErrors.push(String(err)));

  await page.goto(srv.base, { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(customElements.get("ui-select") && customElements.get("ui-drawer") && customElements.get("ab-compare-tray")), {
    timeout: 5000,
  });

  // 1. Duplicate DOM ID audit across the entire upgraded page
  const idAudit = await page.evaluate(() => {
    const counts = new Map();
    for (const el of document.querySelectorAll("[id]")) {
      const id = el.id;
      if (!id) continue;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const duplicates = [...counts.entries()].filter(([, c]) => c > 1).map(([id, count]) => `${id}×${count}`);
    const explicit = {
      drawer: Boolean(document.getElementById("explicit-drawer")),
      email: Boolean(document.getElementById("explicit-email-id")),
      desk: Boolean(document.getElementById("explicit-desk-tasks")),
      program: Boolean(document.getElementById("explicit-program-next")),
      compare: Boolean(document.getElementById("explicit-compare-caption")),
      seal: Boolean(document.getElementById("explicit-seal-arc")),
      inquiryKey: document.querySelector('[data-probe-draft="explicit"]')?.getAttribute("data-storage-key"),
      inquiryName: Boolean(document.getElementById("explicit-inquiry-name")),
    };
    return { totalIds: counts.size, duplicates, explicit };
  });

  record(
    "zero-duplicate-dom-ids",
    idAudit.duplicates.length === 0,
    idAudit.duplicates.length === 0 ? `${idAudit.totalIds} unique IDs` : `${idAudit.duplicates.length} duplicate IDs: ${idAudit.duplicates.slice(0, 12).join(", ")}`,
  );

  const explicitOk =
    idAudit.explicit.drawer &&
    idAudit.explicit.email &&
    idAudit.explicit.desk &&
    idAudit.explicit.program &&
    idAudit.explicit.compare &&
    idAudit.explicit.seal &&
    idAudit.explicit.inquiryKey === "explicit-custom-storage-key" &&
    idAudit.explicit.inquiryName;
  record("explicit-ids-and-storageKey-honored", explicitOk, JSON.stringify(idAudit.explicit));

  // 2. Clicking Form 2's labels focuses Form 2's own inputs (not Form 1's), and ARIA wiring stays scoped
  const form2FieldLabel = page.locator('[data-custom-form="2"] .field:not(.select-field) label').first();
  await form2FieldLabel.click();
  const focusAfterField = await page.evaluate(() => {
    const el = document.querySelector('[data-custom-form="2"] .field:not(.select-field) input');
    const hintId = el?.getAttribute("aria-describedby")?.split(/\s+/)[0];
    const hintEl = hintId ? document.getElementById(hintId) : null;
    return {
      isOwnInput: Boolean(el && document.activeElement === el),
      activeId: document.activeElement?.id ?? "",
      describedByMatchesOwnHint: Boolean(hintEl && hintEl.closest('[data-custom-form="2"]') && hintEl.textContent?.includes("Hint 2")),
    };
  });
  record(
    "form2-field-label-focus-and-hint",
    focusAfterField.isOwnInput && focusAfterField.describedByMatchesOwnHint,
    JSON.stringify(focusAfterField),
  );

  const form2SelectLabel = page.locator('[data-custom-form="2"] .select-field label').first();
  await form2SelectLabel.click();
  const focusAfterSelect = await page.evaluate(() => ({
    inForm2: Boolean(document.activeElement?.closest('[data-custom-form="2"]')),
    tag: document.activeElement?.tagName ?? "",
  }));
  record("form2-select-label-focus", focusAfterSelect.inForm2 && focusAfterSelect.tag === "BUTTON", JSON.stringify(focusAfterSelect));

  const form2InputGroupLabel = page.locator('[data-custom-form="2"] .input-group label').first();
  await form2InputGroupLabel.click();
  const focusAfterInputGroup = await page.evaluate(() => {
    const el = document.querySelector('[data-custom-form="2"] .input-group input');
    return {
      isOwnInput: Boolean(el && document.activeElement === el),
      activeId: document.activeElement?.id ?? "",
    };
  });
  record("form2-input-group-label-focus", focusAfterInputGroup.isOwnInput, JSON.stringify(focusAfterInputGroup));

  const choiceGroupWiring = await page.evaluate(() => {
    const input = document.querySelector('[data-custom-form="2"] .choice-group input[type="radio"]');
    const labelId = input?.getAttribute("aria-labelledby");
    const labelEl = labelId ? document.getElementById(labelId) : null;
    return {
      labelId,
      inForm2: Boolean(labelEl?.closest('[data-custom-form="2"]')),
      text: labelEl?.textContent?.trim() ?? "",
    };
  });
  record(
    "form2-choice-group-aria-labelledby",
    choiceGroupWiring.inForm2 && choiceGroupWiring.text === "Starter 2",
    JSON.stringify(choiceGroupWiring),
  );

  // 3. SBO-272 #6: InquiryForm + required ChoiceRow reports checkbox's own label, NOT ChoiceGroup legend
  await page.locator('#choice-row-inquiry button[type="submit"]').click();
  const choiceRowErrors = await page.evaluate(() => {
    const links = [...document.querySelectorAll("#choice-row-inquiry [data-if-alert] a")].map((a) => ({
      href: a.getAttribute("href"),
      text: a.textContent?.trim() ?? "",
    }));
    return links;
  });
  const checkboxErr = choiceRowErrors.find((e) => e.href === "#custom-terms");
  const radioErr = choiceRowErrors.find((e) => e.text.toLowerCase().includes("preferred window"));
  const choiceRowOk =
    Boolean(checkboxErr) &&
    checkboxErr.text.toLowerCase().includes("i confirm this is a local browser draft only") &&
    !checkboxErr.text.toLowerCase().includes("preferred window") &&
    !checkboxErr.text.toLowerCase().includes("required") &&
    Boolean(radioErr) &&
    radioErr.text.toLowerCase().startsWith("select preferred window");
  record("inquiry-form-choice-row-error-label", choiceRowOk, JSON.stringify(choiceRowErrors));

  // 3b. Server-mode default & custom-field InquiryForm error links point to each form's own rendered control (ignoring data-id)
  const serverErrLinks = await page.evaluate(() => {
    const d1 = document.querySelector('[data-probe-srv-default="1"]');
    const d2 = document.querySelector('[data-probe-srv-default="2"]');
    const da1 = d1?.querySelector('a[href^="#"]')?.getAttribute("href") ?? "";
    const da2 = d2?.querySelector('a[href^="#"]')?.getAttribute("href") ?? "";
    const di1 = d1?.querySelector('input[name="email"]')?.id ?? "";
    const di2 = d2?.querySelector('input[name="email"]')?.id ?? "";
    const f1 = document.querySelector('[data-probe-server="1"]');
    const f2 = document.querySelector('[data-probe-server="2"]');
    const f1Links = [...(f1?.querySelectorAll('a[href^="#"]') ?? [])].map((a) => a.getAttribute("href"));
    const f2Links = [...(f2?.querySelectorAll('a[href^="#"]') ?? [])].map((a) => a.getAttribute("href"));
    const p1 = f1?.querySelector('input[name="phone"]')?.id ?? "";
    const p2 = f2?.querySelector('input[name="phone"]')?.id ?? "";
    const m1 = f1?.querySelector('input[name="mobile"]')?.id ?? "";
    const m2 = f2?.querySelector('input[name="mobile"]')?.id ?? "";
    const qTarget = f2?.querySelector('input[id="quantity"]')?.getAttribute("title") ?? "";
    const newsletterId = document.querySelector('input[name="signup"]')?.id ?? "";
    const leakedClaimAttr = Boolean(document.querySelector("[data-ab-claim]"));
    return {
      defaultScoped: da1 === `#${di1}` && da2 === `#${di2}` && di1 !== di2 && newsletterId !== di2 && !leakedClaimAttr,
      phoneScoped: f1Links[0] === `#${p1}` && f2Links[0] === `#${p2}` && p1 !== p2,
      mobileScoped: f1Links[1] === `#${m1}` && f2Links[1] === `#${m2}` && m1 !== m2,
      quotedGtScoped: f2Links[2] === "#quantity" && qTarget === "Quantity > 0",
      da1, di1, da2, di2, newsletterId, leakedClaimAttr, f1Links, f2Links, p1, p2, m1, m2,
    };
  });
  record(
    "server-custom-field-error-links-scoped",
    serverErrLinks.defaultScoped && serverErrLinks.phoneScoped && serverErrLinks.mobileScoped && serverErrLinks.quotedGtScoped,
    JSON.stringify(serverErrLinks),
  );

  // 3c. Clicking color-value / color2-value Field labels focuses their own inputs (no SDK -value collision)
  await page.locator('[data-custom-form="1"] label', { hasText: "Color Value Pre" }).click();
  const colorPreFocused = await page.evaluate(() => document.activeElement?.getAttribute("name") === "color-value");
  await page.locator('[data-custom-form="1"] label', { hasText: "Color Value Post" }).click();
  const colorPostFocused = await page.evaluate(() => document.activeElement?.getAttribute("name") === "color2-value");
  record("select-sdk-value-id-no-collision", colorPreFocused && colorPostFocused, JSON.stringify({ colorPreFocused, colorPostFocused }));

  // 4. SBO-272 #7: Two default local-draft InquiryForms persist distinct values across reload without cross-talk
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });

  await page.locator('[data-probe-draft="1"] input[name="name"]').fill("Alice Form One");
  await page.locator('[data-probe-draft="1"] input[name="email"]').fill("alice@example.com");
  await page.locator('[data-probe-draft="1"] textarea[name="message"]').fill("Message strictly for form one");
  await page.locator('[data-probe-draft="1"] button[type="submit"]').click();

  await page.locator('[data-probe-draft="2"] input[name="name"]').fill("Bob Form Two");
  await page.locator('[data-probe-draft="2"] input[name="email"]').fill("bob@example.com");
  await page.locator('[data-probe-draft="2"] textarea[name="message"]').fill("Message strictly for form two");
  await page.locator('[data-probe-draft="2"] button[type="submit"]').click();

  await page.locator('[data-probe-draft="explicit"] input[name="name"]').fill("Carol Explicit");
  await page.locator('[data-probe-draft="explicit"] input[name="email"]').fill("carol@example.com");
  await page.locator('[data-probe-draft="explicit"] textarea[name="message"]').fill("Explicit key draft");
  await page.locator('[data-probe-draft="explicit"] button[type="submit"]').click();

  await page.locator('[data-probe-draft="collide"] input[name="name"]').fill("Dan Collide");
  await page.locator('[data-probe-draft="collide"] input[name="email"]').fill("dan@example.com");
  await page.locator('[data-probe-draft="collide"] textarea[name="message"]').fill("Colliding explicit key draft");
  await page.locator('[data-probe-draft="collide"] button[type="submit"]').click();

  await page.locator('[data-probe-draft="empty"] input[name="name"]').fill("Eve Empty");
  await page.locator('[data-probe-draft="empty"] input[name="email"]').fill("eve@example.com");
  await page.locator('[data-probe-draft="empty"] textarea[name="message"]').fill("Empty key draft");
  await page.locator('[data-probe-draft="empty"] button[type="submit"]').click();

  await page.reload({ waitUntil: "networkidle" });
  const reloadedDrafts = await page.evaluate(() => ({
    key1: document.querySelector('[data-probe-draft="1"]')?.getAttribute("data-storage-key"),
    key2: document.querySelector('[data-probe-draft="2"]')?.getAttribute("data-storage-key"),
    keyCollide: document.querySelector('[data-probe-draft="collide"]')?.getAttribute("data-storage-key"),
    keyEmpty: document.querySelector('[data-probe-draft="empty"]')?.getAttribute("data-storage-key"),
    keyExplicit: document.querySelector('[data-probe-draft="explicit"]')?.getAttribute("data-storage-key"),
    name1: document.querySelector('[data-probe-draft="1"] input[name="name"]')?.value,
    msg1: document.querySelector('[data-probe-draft="1"] textarea[name="message"]')?.value,
    name2: document.querySelector('[data-probe-draft="2"] input[name="name"]')?.value,
    msg2: document.querySelector('[data-probe-draft="2"] textarea[name="message"]')?.value,
    nameCollide: document.querySelector('[data-probe-draft="collide"] input[name="name"]')?.value,
    nameEmpty: document.querySelector('[data-probe-draft="empty"] input[name="name"]')?.value,
    nameExplicit: document.querySelector('[data-probe-draft="explicit"] input[name="name"]')?.value,
    rawExplicitStored: Boolean(window.localStorage.getItem("explicit-custom-storage-key")),
  }));
  const distinctKeys = new Set([
    reloadedDrafts.key1,
    reloadedDrafts.key2,
    reloadedDrafts.keyCollide,
    reloadedDrafts.keyEmpty,
    reloadedDrafts.keyExplicit,
  ]);
  const draftsOk =
    distinctKeys.size === 5 &&
    reloadedDrafts.keyCollide === "inquiry-draft" &&
    reloadedDrafts.name1 === "Alice Form One" &&
    reloadedDrafts.msg1 === "Message strictly for form one" &&
    reloadedDrafts.name2 === "Bob Form Two" &&
    reloadedDrafts.msg2 === "Message strictly for form two" &&
    reloadedDrafts.nameCollide === "Dan Collide" &&
    reloadedDrafts.nameEmpty === "Eve Empty" &&
    reloadedDrafts.nameExplicit === "Carol Explicit" &&
    reloadedDrafts.rawExplicitStored;
  record("local-draft-isolated-persistence-across-reload", draftsOk, JSON.stringify(reloadedDrafts));

  // 5. SBO-272 #8: Two open detached CompareTrays do not overlap & coordinate scrollPaddingBottom
  await page.locator('#det-fc-1 [data-ct-toggle][data-id="a1"]').click();
  await page.locator('#det-fc-2 [data-ct-toggle][data-id="b1"]').click();

  const bothOpen = await page.evaluate(() => {
    const bar1 = document.querySelector("#det-ct-1 [data-ct-bar]");
    const bar2 = document.querySelector("#det-ct-2 [data-ct-bar]");
    const r1 = bar1.getBoundingClientRect();
    const r2 = bar2.getBoundingClientRect();
    const clear1 = document.querySelector("#det-ct-1 [data-ct-clear]");
    const c1 = clear1.getBoundingClientRect();
    const hit = document.elementFromPoint(c1.left + c1.width / 2, c1.top + c1.height / 2);
    const spb = document.documentElement.style.scrollPaddingBottom;
    return {
      bar1Hidden: bar1.hidden,
      bar2Hidden: bar2.hidden,
      r1: { top: Math.round(r1.top), bottom: Math.round(r1.bottom), height: Math.round(r1.height) },
      r2: { top: Math.round(r2.top), bottom: Math.round(r2.bottom), height: Math.round(r2.height) },
      nonOverlapping: r1.bottom <= r2.top || r2.bottom <= r1.top,
      clear1Reachable: Boolean(hit && (hit === clear1 || clear1.contains(hit))),
      scrollPaddingBottom: spb,
      scrollPaddingPx: Number.parseFloat(spb) || 0,
    };
  });
  const stackedOk =
    !bothOpen.bar1Hidden &&
    !bothOpen.bar2Hidden &&
    bothOpen.nonOverlapping &&
    bothOpen.clear1Reachable &&
    bothOpen.scrollPaddingPx >= bothOpen.r1.height + bothOpen.r2.height;
  record("detached-compare-trays-no-overlap", stackedOk, JSON.stringify(bothOpen));

  // Content-only height growth of lower tray without window resize (ResizeObserver)
  await page.evaluate(() => {
    const bar1 = document.querySelector("#det-ct-1 [data-ct-bar]");
    bar1.style.minHeight = `${Math.ceil(bar1.getBoundingClientRect().height) + 36}px`;
  });
  await page.waitForTimeout(100);
  const afterContentGrowth = await page.evaluate(() => {
    const bar1 = document.querySelector("#det-ct-1 [data-ct-bar]");
    const bar2 = document.querySelector("#det-ct-2 [data-ct-bar]");
    const r1 = bar1.getBoundingClientRect();
    const r2 = bar2.getBoundingClientRect();
    const spb = document.documentElement.style.scrollPaddingBottom;
    return {
      r1: { top: Math.round(r1.top), bottom: Math.round(r1.bottom), height: Math.round(r1.height) },
      r2: { top: Math.round(r2.top), bottom: Math.round(r2.bottom), height: Math.round(r2.height) },
      nonOverlapping: r2.bottom <= r1.top,
      scrollPaddingPx: Number.parseFloat(spb) || 0,
    };
  });
  record(
    "detached-compare-trays-resize-observer-no-overlap",
    afterContentGrowth.nonOverlapping && afterContentGrowth.scrollPaddingPx >= afterContentGrowth.r1.height + afterContentGrowth.r2.height,
    JSON.stringify(afterContentGrowth),
  );
  await page.evaluate(() => {
    const bar1 = document.querySelector("#det-ct-1 [data-ct-bar]");
    bar1.style.minHeight = "";
  });

  // Clear Tray 1 (click directly if reachable, otherwise fall back to toggle so we still test scrollPaddingBottom)
  if (bothOpen.clear1Reachable) {
    await page.locator("#det-ct-1 [data-ct-clear]").click();
  } else {
    await page.locator('#det-fc-1 [data-ct-toggle][data-id="a1"]').click();
  }

  const afterClear1 = await page.evaluate(() => ({
    bar1Hidden: document.querySelector("#det-ct-1 [data-ct-bar]")?.hidden,
    bar2Hidden: document.querySelector("#det-ct-2 [data-ct-bar]")?.hidden,
    scrollPaddingBottom: document.documentElement.style.scrollPaddingBottom,
    scrollPaddingPx: Number.parseFloat(document.documentElement.style.scrollPaddingBottom) || 0,
  }));
  record(
    "detached-compare-tray-scroll-padding-retained-while-tray2-open",
    afterClear1.bar1Hidden === true && afterClear1.bar2Hidden === false && afterClear1.scrollPaddingPx > 0,
    JSON.stringify(afterClear1),
  );

  // Clear Tray 2 -> scrollPaddingBottom must clear completely
  await page.locator("#det-ct-2 [data-ct-clear]").click();
  const afterClear2 = await page.evaluate(() => ({
    bar1Hidden: document.querySelector("#det-ct-1 [data-ct-bar]")?.hidden,
    bar2Hidden: document.querySelector("#det-ct-2 [data-ct-bar]")?.hidden,
    scrollPaddingBottom: document.documentElement.style.scrollPaddingBottom,
  }));
  record(
    "detached-compare-tray-scroll-padding-cleared-when-all-closed",
    afterClear2.bar1Hidden === true && afterClear2.bar2Hidden === true && afterClear2.scrollPaddingBottom === "",
    JSON.stringify(afterClear2),
  );

  // Reverse close order: open both, clear Tray 2 first, verify Tray 1 retains scrollPaddingBottom, then clear Tray 1
  await page.locator('#det-fc-1 [data-ct-toggle][data-id="a1"]').click();
  await page.locator('#det-fc-2 [data-ct-toggle][data-id="b1"]').click();
  await page.locator("#det-ct-2 [data-ct-clear]").click();
  const afterReverseClear2 = await page.evaluate(() => ({
    bar1Hidden: document.querySelector("#det-ct-1 [data-ct-bar]")?.hidden,
    bar2Hidden: document.querySelector("#det-ct-2 [data-ct-bar]")?.hidden,
    scrollPaddingPx: Number.parseFloat(document.documentElement.style.scrollPaddingBottom) || 0,
  }));
  await page.locator("#det-ct-1 [data-ct-clear]").click();
  const afterReverseClear1 = await page.evaluate(() => ({
    bar1Hidden: document.querySelector("#det-ct-1 [data-ct-bar]")?.hidden,
    scrollPaddingBottom: document.documentElement.style.scrollPaddingBottom,
  }));
  record(
    "detached-compare-tray-reverse-close-order",
    afterReverseClear2.bar1Hidden === false &&
      afterReverseClear2.bar2Hidden === true &&
      afterReverseClear2.scrollPaddingPx > 0 &&
      afterReverseClear1.bar1Hidden === true &&
      afterReverseClear1.scrollPaddingBottom === "",
    JSON.stringify({ afterReverseClear2, afterReverseClear1 }),
  );

  // 6. Async parent completion-order reversal must NEVER swap local-draft keys between Sales and Support
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(`${srv.base}/async-order-1`, { waitUntil: "networkidle" });
  await page.locator('[data-async-form="sales"] input[name="name"]').fill("Sales Lead");
  await page.locator('[data-async-form="sales"] input[name="email"]').fill("sales@example.com");
  await page.locator('[data-async-form="sales"] textarea[name="message"]').fill("Quote for 50 units");
  await page.locator('[data-async-form="sales"] button[type="submit"]').click();
  await page.locator('[data-async-form="support"] input[name="name"]').fill("Support Ticket");
  await page.locator('[data-async-form="support"] input[name="email"]').fill("support@example.com");
  await page.locator('[data-async-form="support"] textarea[name="message"]').fill("Broken hinge on order 9");
  await page.locator('[data-async-form="support"] button[type="submit"]').click();
  await page.locator('[data-async-id="sales"] input[name="name"]').fill("Id Sales Lead");
  await page.locator('[data-async-id="sales"] input[name="email"]').fill("idsales@example.com");
  await page.locator('[data-async-id="sales"] textarea[name="message"]').fill("Id sales message");
  await page.locator('[data-async-id="sales"] button[type="submit"]').click();
  await page.locator('[data-async-id="support"] input[name="name"]').fill("Id Support Lead");
  await page.locator('[data-async-id="support"] input[name="email"]').fill("idsupport@example.com");
  await page.locator('[data-async-id="support"] textarea[name="message"]').fill("Id support message");
  await page.locator('[data-async-id="support"] button[type="submit"]').click();

  await page.goto(`${srv.base}/async-order-2`, { waitUntil: "networkidle" });
  const asyncRestored = await page.evaluate(() => ({
    salesKey: document.querySelector('[data-async-form="sales"]')?.getAttribute("data-storage-key"),
    supportKey: document.querySelector('[data-async-form="support"]')?.getAttribute("data-storage-key"),
    salesName: document.querySelector('[data-async-form="sales"] input[name="name"]')?.value,
    salesMsg: document.querySelector('[data-async-form="sales"] textarea[name="message"]')?.value,
    supportName: document.querySelector('[data-async-form="support"] input[name="name"]')?.value,
    supportMsg: document.querySelector('[data-async-form="support"] textarea[name="message"]')?.value,
    idSalesKey: document.querySelector('[data-async-id="sales"]')?.getAttribute("data-storage-key"),
    idSupportKey: document.querySelector('[data-async-id="support"]')?.getAttribute("data-storage-key"),
    idSalesName: document.querySelector('[data-async-id="sales"] input[name="name"]')?.value,
    idSupportName: document.querySelector('[data-async-id="support"] input[name="name"]')?.value,
  }));
  const asyncOk =
    asyncRestored.salesKey === "inquiry-draft" &&
    asyncRestored.supportKey === "inquiry-draft-2" &&
    asyncRestored.salesName === "Sales Lead" &&
    asyncRestored.salesMsg === "Quote for 50 units" &&
    asyncRestored.supportName === "Support Ticket" &&
    asyncRestored.supportMsg === "Broken hinge on order 9" &&
    asyncRestored.idSalesKey === "inquiry-draft:contact" &&
    asyncRestored.idSupportKey === "inquiry-draft:contact-2" &&
    asyncRestored.idSalesName === "Id Sales Lead" &&
    asyncRestored.idSupportName === "Id Support Lead";
  record("local-draft-stable-under-reversed-async-server-order", asyncOk, JSON.stringify(asyncRestored));

  record("zero-page-errors", consoleErrors.length === 0, consoleErrors.join(" | "));
} finally {
  process.chdir(prevCwd);
  if (browser) await browser.close();
  if (server) server.close();
  await rm(dir, { recursive: true, force: true });
}

const failed = checks.filter((c) => !c.ok);
console.log(`\nSummary: ${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length > 0) process.exit(1);
