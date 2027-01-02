// Regression probe for SBO-272 P0/P1 polarity, contrast, token resets, and default ID uniqueness.
// Builds a temporary Astro fixture across stock, style-poster-ink, style-drafting-table, style-night-score,
// and --field-bg: #fff themes, renders in headless Chrome, and measures actual computed colors, WCAG contrast
// ratios, action-shadow / rule / field-bg resets, tone="surface" accent preservation, and DOM ID uniqueness.
// Usage: node scripts/compat-polarity-probe.mjs
import { createServer } from "node:http";
import { cp, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { chromium } from "playwright-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

const THEMES = [
  { id: "stock", htmlAttr: "", styleImport: "", extraCss: "" },
  {
    id: "poster-ink",
    htmlAttr: 'data-style="poster-ink"',
    styleImport: 'import "../styles/site-styles/poster-ink.css";',
    extraCss: "",
  },
  {
    id: "drafting-table",
    htmlAttr: 'data-style="drafting-table"',
    styleImport: 'import "../styles/site-styles/drafting-table.css";',
    extraCss: "",
  },
  {
    id: "night-score",
    htmlAttr: 'data-style="night-score"',
    styleImport: 'import "../styles/site-styles/night-score.css";',
    extraCss: "",
  },
  {
    id: "field-bg-white",
    htmlAttr: "",
    styleImport: "",
    extraCss: ":root { --field-bg: #ffffff; }",
  },
];

function themePageSource(theme) {
  return `---
import "../styles/tokens.css";
${theme.styleImport}
import "../styles/primitives/section-layout.css";
import Button from "../components/ui/Button.astro";
import Field from "../components/ui/Field.astro";
import StickyTray from "../components/ui/StickyTray.astro";
import HeaderMinimal from "../components/blocks/HeaderMinimal.astro";
import HeaderWeek from "../components/blocks/HeaderWeek.astro";
import HeaderCounter from "../components/blocks/HeaderCounter.astro";
import HeaderDock from "../components/blocks/HeaderDock.astro";
import HeroTypographic from "../components/blocks/HeroTypographic.astro";
import Schedule from "../components/blocks/Schedule.astro";

const weekDays = [
  { day: "Thu", date: "11", title: "Opening", href: "/thu", current: true },
  { day: "Fri", date: "12", title: "Quartet", href: "/fri" },
  { day: "Sat", date: "13", title: "Late set", href: "/sat" },
];
const schedDays = [
  {
    label: "Thursday 11 June",
    date: "2026-06-11",
    sessions: [{ time: "09:30", title: "Opening keynote", tag: "Main hall" }],
  },
];
const dockTasks = [
  { label: "Tickets", href: "/tickets", hint: "From $18", primary: true },
  { label: "Hours", href: "/hours", hint: "Tue–Sun" },
  { label: "Visit", href: "/visit", hint: "North quay" },
];
---
<!doctype html>
<html lang="en" ${theme.htmlAttr}>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style is:global>
    body { margin: 0; background: var(--color-bg); color: var(--color-text); font-family: var(--font-body); }
    ${theme.extraCss}
  </style>
</head>
<body>
  <main>
    <div id="case-tray-inverse">
      <StickyTray label="Inverse tray" tone="inverse">
        <span>2 items selected</span>
        <div slot="actions">
          <Button class="probe-solid" variant="solid">Compare</Button>
          <Button class="probe-outline" variant="outline">Clear</Button>
        </div>
      </StickyTray>
    </div>

    <div id="case-tray-accent">
      <StickyTray label="Accent tray" tone="accent">
        <span>2 items selected</span>
        <div slot="actions">
          <Button class="probe-solid" variant="solid">Compare</Button>
          <Button class="probe-outline" variant="outline">Clear</Button>
        </div>
      </StickyTray>
    </div>

    <section id="case-band-inverse" class="ab-band" data-tone="inverse">
      <div class="ab-rail">
        <Field label="Email" name="inv-email" id="inv-email" value="ada@example.org" />
        <div class="ab-actions">
          <Button class="probe-solid" variant="solid">Submit</Button>
          <Button class="probe-outline" variant="outline">Cancel</Button>
        </div>
        <div class="ab-row"><div class="ab-row__measure">09:00</div><div class="ab-row__main">Check-in</div></div>
      </div>
      <StickyTray id="case-direct-tray-in-band" label="Direct accent tray in inverse band" tone="accent">
        <span>Direct child tray</span>
        <div slot="actions">
          <Button class="probe-solid" variant="solid">Proceed</Button>
        </div>
      </StickyTray>
    </section>

    <section id="case-band-accent" class="ab-band" data-tone="accent">
      <div class="ab-rail">
        <Field label="Name" name="acc-name" id="acc-name" value="Ada" />
        <div class="ab-actions">
          <Button class="probe-solid" variant="solid">Reserve</Button>
          <Button class="probe-outline" variant="outline">Details</Button>
        </div>
        <div class="ab-row"><div class="ab-row__measure">10:00</div><div class="ab-row__main">Doors open</div></div>
      </div>
    </section>

    <div id="case-header-minimal-surface">
      <HeaderMinimal
        brand="North Quay"
        tone="surface"
        links={[{ label: "Home", href: "/${theme.id}" }, { label: "About", href: "/about" }]}
        action={{ label: "Book", href: "/book" }}
      />
    </div>
    <div id="case-header-minimal-inverse">
      <HeaderMinimal
        brand="North Quay"
        tone="inverse"
        links={[{ label: "Home", href: "/${theme.id}" }, { label: "About", href: "/about" }]}
        action={{ label: "Book", href: "/book" }}
      />
    </div>
    <div id="case-header-minimal-accent">
      <HeaderMinimal
        brand="North Quay"
        tone="accent"
        links={[{ label: "Home", href: "/${theme.id}" }, { label: "About", href: "/about" }]}
        action={{ label: "Book", href: "/book" }}
      />
    </div>

    <div id="case-schedule-surface">
      <Schedule id="sched-surface" title="Surface schedule" tone="surface" days={schedDays}>
        <Button slot="after" class="probe-solid" variant="solid">Register</Button>
      </Schedule>
    </div>
    <div id="case-schedule-inverse">
      <Schedule id="sched-inverse" title="Inverse schedule" tone="inverse" days={schedDays}>
        <Button slot="after" class="probe-solid" variant="solid">Register</Button>
        <Button slot="after" class="probe-outline" variant="outline">PDF</Button>
      </Schedule>
    </div>
    <div id="case-schedule-accent">
      <Schedule id="sched-accent" title="Accent schedule" tone="accent" days={schedDays}>
        <Button slot="after" class="probe-solid" variant="solid">Register</Button>
      </Schedule>
    </div>

    <div id="case-hero-surface">
      <HeroTypographic
        title="Built for clear mornings"
        tone="surface"
        actions={[{ label: "Start now", href: "/start", variant: "solid" }, { label: "Read more", href: "/more", variant: "outline" }]}
      />
    </div>
    <div id="case-hero-inverse">
      <HeroTypographic
        title="Built for dark evenings"
        tone="inverse"
        actions={[{ label: "Start now", href: "/start", variant: "solid" }, { label: "Read more", href: "/more", variant: "outline" }]}
      />
    </div>
    <div id="case-hero-accent">
      <HeroTypographic
        title="Built for bold banners"
        tone="accent"
        actions={[{ label: "Start now", href: "/start", variant: "solid" }, { label: "Read more", href: "/more", variant: "outline" }]}
      />
    </div>

    <div id="case-header-week-inverse">
      <HeaderWeek
        brand="Sound Room"
        tone="inverse"
        links={[{ label: "Calendar", href: "/cal" }]}
        action={{ label: "Tickets", href: "/tickets" }}
        days={weekDays}
      />
    </div>

    <div id="case-header-counter-inverse">
      <HeaderCounter
        brand="Cycle Shop"
        tone="inverse"
        sticky={false}
        links={[{ label: "Repairs", href: "/repairs" }]}
        phone={{ label: "(612) 555-0148", href: "tel:+16125550148" }}
        action={{ label: "Book tune-up", href: "/book" }}
      />
    </div>

    <div id="case-header-counter-accent">
      <HeaderCounter
        brand="Cycle Shop"
        tone="accent"
        sticky={false}
        links={[{ label: "Repairs", href: "/repairs" }]}
        phone={{ label: "(612) 555-0148", href: "tel:+16125550148" }}
        action={{ label: "Book tune-up", href: "/book" }}
      />
    </div>

    <div id="case-header-dock-inverse">
      <HeaderDock brand="Harbour Ferry" tone="inverse" tasks={dockTasks} />
    </div>

    <div id="case-header-dock-accent">
      <HeaderDock brand="Harbour Ferry" tone="accent" tasks={dockTasks} />
    </div>
  </main>
</body>
</html>
`;
}

const idsPageSource = `---
import "../styles/tokens.css";
import HeaderWeek from "../components/blocks/HeaderWeek.astro";
import HeaderCounter from "../components/blocks/HeaderCounter.astro";
import Schedule from "../components/blocks/Schedule.astro";

const weekDays = [{ day: "Thu", date: "11", title: "Opening", href: "/thu" }];
const schedDays = [
  { label: "Day One", date: "2026-06-11", sessions: [{ time: "09:00", title: "Start" }] },
  { label: "Day Two", date: "2026-06-12", sessions: [{ time: "10:00", title: "Next" }] },
];
---
<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body>
  <HeaderWeek brand="Venue A" days={weekDays} />
  <HeaderWeek brand="Venue B" days={weekDays} />
  <HeaderWeek brand="Venue C" menuId="explicit-week" days={weekDays} />

  <HeaderCounter brand="Shop A" phone={{ label: "555-0100", href: "tel:5550100" }} />
  <HeaderCounter brand="Shop B" phone={{ label: "555-0101", href: "tel:5550101" }} />
  <HeaderCounter brand="Shop C" menuId="explicit-counter" phone={{ label: "555-0102", href: "tel:5550102" }} />

  <Schedule title="Programme" days={schedDays} />
  <Schedule title="Programme" days={schedDays} />
  <Schedule id="explicit-sched" title="Programme" days={schedDays} />
</body>
</html>
`;

// Color helpers executed in Node on resolved rgb/rgba strings from Chromium getComputedStyle.
function parseColor(str) {
  const m = str && str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)/i);
  if (!m) return null;
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}

function composite(fg, bg) {
  const a = fg.a;
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  };
}

function relLum({ r, g, b }) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(c1, c2) {
  const l1 = relLum(c1);
  const l2 = relLum(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function sameColor(c1, c2) {
  return c1 && c2 && Math.abs(c1.r - c2.r) <= 2 && Math.abs(c1.g - c2.g) <= 2 && Math.abs(c1.b - c2.b) <= 2;
}

const dir = await mkdtemp(join(ROOT, ".compat-polarity-tmp-"));
let server = null;
let browser = null;

try {
  await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
  await cp(join(ROOT, "src/components"), join(dir, "src/components"), { recursive: true });
  await cp(join(ROOT, "src/styles"), join(dir, "src/styles"), { recursive: true });
  await writeFile(join(dir, "astro.config.mjs"), "export default { output: 'static' };\n");
  await mkdir(join(dir, "src/pages"), { recursive: true });
  for (const theme of THEMES) {
    await writeFile(join(dir, "src/pages", `${theme.id}.astro`), themePageSource(theme));
  }
  await writeFile(join(dir, "src/pages/ids.astro"), idsPageSource);

  await build({ root: dir, logLevel: "silent" });
  const dist = join(dir, "dist");
  server = createServer(async (req, res) => {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
    const rel = pathname === "/" ? "index.html" : pathname.endsWith("/") ? `${pathname.slice(1)}index.html` : `${pathname.slice(1)}/index.html`;
    try {
      const data = await readFile(join(dist, rel));
      res.writeHead(200, { "Content-Type": MIME[extname(rel)] || "application/octet-stream" }).end(data);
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
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  browser = await chromium.launch({ channel: "chrome" });
  const failures = [];
  const results = [];

  const record = (theme, name, pass, detail) => {
    results.push({ theme, name, pass, detail });
    if (!pass) failures.push(`[${theme}] ${name}: ${detail}`);
  };

  for (const theme of THEMES) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${baseUrl}/${theme.id}/`, { waitUntil: "networkidle" });

    const data = await page.evaluate(() => {
      const toRgba = (cssColor) => {
        if (!cssColor) return "";
        const cv = document.createElement("canvas");
        cv.width = cv.height = 1;
        const ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = cssColor;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
      };
      const probe = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return {
          bg: cs.backgroundColor,
          fg: cs.color,
          borderTop: cs.borderTopColor,
          borderTopRgba: toRgba(cs.borderTopColor),
          boxShadow: cs.boxShadow,
          textDeco: cs.textDecorationColor,
          tokenAccent: cs.getPropertyValue("--color-accent").trim(),
          tokenOnAccent: cs.getPropertyValue("--color-on-accent").trim(),
          tokenRule: cs.getPropertyValue("--color-rule").trim(),
          tokenFieldBg: cs.getPropertyValue("--field-bg").trim(),
          tokenActionShadow: cs.getPropertyValue("--action-shadow").trim(),
          tokenActionOutline: cs.getPropertyValue("--action-outline-color").trim(),
        };
      };
      // Helper to resolve any CSS color token to computed rgb via a probe span inside the target container.
      const resolveTokenColor = (containerSel, expr) => {
        const host = document.querySelector(containerSel);
        if (!host) return null;
        const s = document.createElement("span");
        s.style.color = expr;
        host.appendChild(s);
        const rgb = getComputedStyle(s).color;
        s.remove();
        return rgb;
      };
      return {
        rootAccent: resolveTokenColor("html", "var(--color-accent)"),
        rootRule: resolveTokenColor("html", "var(--color-rule, transparent)"),
        trayInvBg: probe("#case-tray-inverse .ab-tray"),
        trayInvBtn: probe("#case-tray-inverse .probe-solid"),
        trayAccBg: probe("#case-tray-accent .ab-tray"),
        trayAccBtn: probe("#case-tray-accent .probe-solid"),
        directTrayBg: probe("#case-direct-tray-in-band"),
        directTrayBtn: probe("#case-direct-tray-in-band .probe-solid"),
        bandInv: probe("#case-band-inverse"),
        bandInvInput: probe("#case-band-inverse input"),
        bandInvBtn: probe("#case-band-inverse .probe-solid"),
        bandInvOutline: probe("#case-band-inverse .probe-outline"),
        bandInvRow: probe("#case-band-inverse .ab-row"),
        bandAcc: probe("#case-band-accent"),
        bandAccInput: probe("#case-band-accent input"),
        bandAccBtn: probe("#case-band-accent .probe-solid"),
        bandAccOutline: probe("#case-band-accent .probe-outline"),
        bandAccRow: probe("#case-band-accent .ab-row"),
        hmSurfaceLink: probe("#case-header-minimal-surface nav a[aria-current='page']"),
        hmSurfaceAccent: resolveTokenColor("#case-header-minimal-surface .row", "var(--color-accent)"),
        hmInvBg: probe("#case-header-minimal-inverse .header-minimal"),
        hmInvAccent: resolveTokenColor("#case-header-minimal-inverse .row", "var(--color-accent)"),
        hmInvOnAccent: resolveTokenColor("#case-header-minimal-inverse .row", "var(--color-on-accent)"),
        hmInvAction: probe("#case-header-minimal-inverse .action"),
        hmAccBg: probe("#case-header-minimal-accent .header-minimal"),
        hmAccAccent: resolveTokenColor("#case-header-minimal-accent .row", "var(--color-accent)"),
        hmAccOnAccent: resolveTokenColor("#case-header-minimal-accent .row", "var(--color-on-accent)"),
        hmAccAction: probe("#case-header-minimal-accent .action"),
        schedSurfaceBtn: probe("#case-schedule-surface .probe-solid"),
        schedInvBg: probe("#case-schedule-inverse .schedule"),
        schedInvBtn: probe("#case-schedule-inverse .probe-solid"),
        schedAccBg: probe("#case-schedule-accent .schedule"),
        schedAccBtn: probe("#case-schedule-accent .probe-solid"),
        heroSurfaceBtn: probe("#case-hero-surface .actions .ab-button.solid"),
        heroInvBg: probe("#case-hero-inverse .hero-typographic"),
        heroInvBtn: probe("#case-hero-inverse .actions .ab-button.solid"),
        heroAccBg: probe("#case-hero-accent .hero-typographic"),
        heroAccBtn: probe("#case-hero-accent .actions .ab-button.solid"),
        hwInvBg: probe("#case-header-week-inverse .header-week"),
        hwInvBtn: probe("#case-header-week-inverse .bar > .action"),
        hcInvBg: probe("#case-header-counter-inverse .header-counter"),
        hcInvBtn: probe("#case-header-counter-inverse .bar > .action"),
        hcAccBg: probe("#case-header-counter-accent .header-counter"),
        hcAccBtn: probe("#case-header-counter-accent .bar > .action"),
        hdInvBg: probe("#case-header-dock-inverse .header-dock"),
        hdInvPrimary: probe("#case-header-dock-inverse .primary a"),
        hdAccBg: probe("#case-header-dock-accent .header-dock"),
        hdAccPrimary: probe("#case-header-dock-accent .primary a"),
      };
    });

    // Also inspect HeaderCounter mobile callbar at 390px.
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileData = await page.evaluate(() => {
      const probe = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, fg: cs.color };
      };
      return {
        hcInvBook: probe("#case-header-counter-inverse .callbar .book"),
        hcAccBook: probe("#case-header-counter-accent .callbar .book"),
      };
    });
    await page.close();

    const rootAccent = parseColor(data.rootAccent);

    const checkBtn = (name, bandObj, btnObj, minBtnVsBand = 3.0, minTextVsBtn = 4.5) => {
      const bandBg = parseColor(bandObj.bg);
      const btnBg = composite(parseColor(btnObj.bg), bandBg);
      const btnFg = composite(parseColor(btnObj.fg), btnBg);
      const cBand = contrast(btnBg, bandBg);
      const cText = contrast(btnFg, btnBg);
      const noShadow = btnObj.boxShadow === "none";
      const pass = cBand >= minBtnVsBand && cText >= minTextVsBtn && noShadow;
      record(
        theme.id,
        name,
        pass,
        `btn/band=${cBand.toFixed(2)}:1 text/btn=${cText.toFixed(2)}:1 shadow=${btnObj.boxShadow}`,
      );
    };

    // #1 StickyTray
    checkBtn("StickyTray tone=inverse solid Button", data.trayInvBg, data.trayInvBtn);
    checkBtn("StickyTray tone=accent solid Button", data.trayAccBg, data.trayAccBtn);
    checkBtn("Direct StickyTray tone=accent in ab-band inverse", data.directTrayBg, data.directTrayBtn);

    // #3 section-layout.css
    for (const [label, band, input, btn, outline, row] of [
      ["ab-band inverse", data.bandInv, data.bandInvInput, data.bandInvBtn, data.bandInvOutline, data.bandInvRow],
      ["ab-band accent", data.bandAcc, data.bandAccInput, data.bandAccBtn, data.bandAccOutline, data.bandAccRow],
    ]) {
      const bandBg = parseColor(band.bg);
      const inBg = composite(parseColor(input.bg), bandBg);
      const inFg = composite(parseColor(input.fg), inBg);
      const cInput = contrast(inFg, inBg);
      record(theme.id, `${label} Field input text/bg`, cInput >= 4.5, `ratio=${cInput.toFixed(2)}:1 bg=${input.bg} fg=${input.fg}`);
      checkBtn(`${label} solid Button`, band, btn);
      record(
        theme.id,
        `${label} outline Button shadow=none`,
        outline.boxShadow === "none",
        `shadow=${outline.boxShadow} border=${outline.borderTop}`,
      );
      if (theme.id === "drafting-table") {
        // drafting-table defines fixed hex --color-rule: #7a91ad; inverse/accent band must reset it to ink-derived mix.
        const fixedRule = parseColor("rgb(122, 145, 173)");
        const rowBorder = parseColor(row.borderTopRgba);
        const resetOk = Boolean(rowBorder) && !sameColor(rowBorder, fixedRule);
        record(theme.id, `${label} resets fixed-hex --color-rule`, resetOk, `rowBorder=${row.borderTop} (${row.borderTopRgba})`);
      }
    }

    // #2 HeaderMinimal
    const hmSurfAccent = parseColor(data.hmSurfaceAccent);
    const hmSurfDeco = parseColor(data.hmSurfaceLink.textDeco);
    record(
      theme.id,
      "HeaderMinimal tone=surface preserves brand accent",
      sameColor(hmSurfAccent, rootAccent) && sameColor(hmSurfDeco, rootAccent),
      `rowAccent=${data.hmSurfaceAccent} linkDeco=${data.hmSurfaceLink.textDeco} rootAccent=${data.rootAccent}`,
    );
    for (const [label, accStr, onAccStr, actionObj] of [
      ["HeaderMinimal tone=inverse", data.hmInvAccent, data.hmInvOnAccent, data.hmInvAction],
      ["HeaderMinimal tone=accent", data.hmAccAccent, data.hmAccOnAccent, data.hmAccAction],
    ]) {
      const cPair = contrast(parseColor(accStr), parseColor(onAccStr));
      const noShadow = actionObj.boxShadow === "none";
      record(theme.id, `${label} accent/on-accent pair & shadow=none`, cPair >= 4.5 && noShadow, `pair=${cPair.toFixed(2)}:1 shadow=${actionObj.boxShadow}`);
    }

    // #2 Schedule
    record(
      theme.id,
      "Schedule tone=surface preserves brand accent CTA",
      sameColor(parseColor(data.schedSurfaceBtn.bg), rootAccent),
      `btnBg=${data.schedSurfaceBtn.bg} rootAccent=${data.rootAccent}`,
    );
    checkBtn("Schedule tone=inverse solid Button", data.schedInvBg, data.schedInvBtn);
    checkBtn("Schedule tone=accent solid Button", data.schedAccBg, data.schedAccBtn);

    // #2 HeroTypographic
    record(
      theme.id,
      "HeroTypographic tone=surface preserves brand accent CTA",
      sameColor(parseColor(data.heroSurfaceBtn.bg), rootAccent),
      `btnBg=${data.heroSurfaceBtn.bg} rootAccent=${data.rootAccent}`,
    );
    checkBtn("HeroTypographic tone=inverse solid Button", data.heroInvBg, data.heroInvBtn);
    checkBtn("HeroTypographic tone=accent solid Button", data.heroAccBg, data.heroAccBtn);

    // #2 HeaderWeek, HeaderCounter, HeaderDock
    checkBtn("HeaderWeek tone=inverse solid Button", data.hwInvBg, data.hwInvBtn);
    checkBtn("HeaderCounter tone=inverse desktop solid Button", data.hcInvBg, data.hcInvBtn);
    checkBtn("HeaderCounter tone=accent desktop solid Button", data.hcAccBg, data.hcAccBtn);

    const hcInvBand = parseColor(data.hcInvBg.bg);
    const hcInvBookBg = composite(parseColor(mobileData.hcInvBook.bg), hcInvBand);
    const hcInvBookFg = composite(parseColor(mobileData.hcInvBook.fg), hcInvBookBg);
    const hcInvBookBandC = contrast(hcInvBookBg, hcInvBand);
    const hcInvBookTextC = contrast(hcInvBookFg, hcInvBookBg);
    record(
      theme.id,
      "HeaderCounter tone=inverse mobile callbar Book",
      hcInvBookBandC >= 3.0 && hcInvBookTextC >= 4.5,
      `btn/band=${hcInvBookBandC.toFixed(2)}:1 text/btn=${hcInvBookTextC.toFixed(2)}:1`,
    );

    const hdInvBand = parseColor(data.hdInvBg.bg);
    const hdInvPrimBg = composite(parseColor(data.hdInvPrimary.bg), hdInvBand);
    const hdInvPrimFg = composite(parseColor(data.hdInvPrimary.fg), hdInvPrimBg);
    const hdInvBandC = contrast(hdInvPrimBg, hdInvBand);
    const hdInvTextC = contrast(hdInvPrimFg, hdInvPrimBg);
    record(
      theme.id,
      "HeaderDock tone=inverse primary cell",
      hdInvBandC >= 3.0 && hdInvTextC >= 4.5,
      `cell/band=${hdInvBandC.toFixed(2)}:1 text/cell=${hdInvTextC.toFixed(2)}:1`,
    );

    const hdAccBand = parseColor(data.hdAccBg.bg);
    const hdAccPrimBg = composite(parseColor(data.hdAccPrimary.bg), hdAccBand);
    const hdAccPrimFg = composite(parseColor(data.hdAccPrimary.fg), hdAccPrimBg);
    const hdAccBandC = contrast(hdAccPrimBg, hdAccBand);
    const hdAccTextC = contrast(hdAccPrimFg, hdAccPrimBg);
    record(
      theme.id,
      "HeaderDock tone=accent primary cell",
      hdAccBandC >= 3.0 && hdAccTextC >= 4.5,
      `cell/band=${hdAccBandC.toFixed(2)}:1 text/cell=${hdAccTextC.toFixed(2)}:1`,
    );
  }

  // #7 Unique default IDs + explicit ID preservation
  const idPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await idPage.goto(`${baseUrl}/ids/`, { waitUntil: "networkidle" });
  const idCheck = await idPage.evaluate(() => {
    const counts = new Map();
    for (const el of document.querySelectorAll("[id]")) {
      counts.set(el.id, (counts.get(el.id) ?? 0) + 1);
    }
    const duplicates = [...counts.entries()].filter(([, n]) => n > 1);
    return {
      totalIds: counts.size,
      duplicates,
      hasExplicitWeek: Boolean(document.getElementById("explicit-week")),
      hasExplicitCounter: Boolean(document.getElementById("explicit-counter")),
      hasExplicitSched: Boolean(document.getElementById("explicit-sched")),
      hasExplicitSchedDay: Boolean(document.getElementById("explicit-sched-2026-06-11")),
    };
  });
  await idPage.close();

  record(
    "ids",
    "Zero duplicate DOM IDs across repeated HeaderWeek, HeaderCounter, Schedule",
    idCheck.duplicates.length === 0,
    `duplicates=${JSON.stringify(idCheck.duplicates)}`,
  );
  record(
    "ids",
    "Explicit menuId and Schedule id strictly preserved",
    idCheck.hasExplicitWeek && idCheck.hasExplicitCounter && idCheck.hasExplicitSched && idCheck.hasExplicitSchedDay,
    JSON.stringify({
      week: idCheck.hasExplicitWeek,
      counter: idCheck.hasExplicitCounter,
      sched: idCheck.hasExplicitSched,
      schedDay: idCheck.hasExplicitSchedDay,
    }),
  );

  const passed = results.length - failures.length;
  console.log(`compat-polarity-probe: ${passed}/${results.length} checks passed, ${failures.length} failed.`);
  if (failures.length) {
    for (const f of failures) console.log(`  FAIL ${f}`);
    process.exitCode = 1;
  } else {
    // Print concise summary highlights for verification records.
    for (const r of results.filter((x) => x.theme === "stock" || x.theme === "poster-ink" || x.theme === "field-bg-white" || x.theme === "ids")) {
      console.log(`  PASS [${r.theme}] ${r.name} (${r.detail})`);
    }
  }
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((done) => server.close(done));
  await rm(dir, { recursive: true, force: true });
}
