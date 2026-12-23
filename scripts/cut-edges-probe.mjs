// Regression fixture for cut-edges in right-to-left layouts (SBO-209). Renders tickets and bare cut surfaces in
// Chromium and WebKit, in direct, inherited, nested and CSS-only reversed direction, at rem and percentage notch
// positions, and reads the pixels: both notches must sit on the notch line (inline start + --notch-x) and on the
// tear line within one CSS pixel, the tear line must stop at the notches' inner rims, and no shadow may show inside a
// notch. Each case runs twice: with the stylesheet as written, and lowered by Lightning CSS for the Vite baseline
// targets the way Site Boulder's hosted build ships it (where :dir() becomes a :lang() list).
// Usage: node scripts/cut-edges-probe.mjs [--css path/to/cut-edges.css] [--browsers chromium,webkit]
// Chromium is the installed Chrome (or CHROME_PATH). Exits 1 when any case fails.
import { readFile } from "node:fs/promises";
import { browserslistToTargets, transform } from "lightningcss";
import { chromium, webkit } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const cssPath = opt("--css", new URL("../src/styles/techniques/cut-edges.css", import.meta.url));
const browsers = opt("--browsers", "chromium,webkit").split(",");
const written = await readFile(cssPath, "utf8");
const lowered = transform({
  filename: "cut-edges.css",
  code: Buffer.from(written),
  minify: true,
  targets: browserslistToTargets(["chrome 107", "edge 107", "firefox 104", "safari 16"]),
}).code.toString();

const WIDTH = 400;
const HEIGHT = 160;
const R = 14;
const DROP = 4;
// Each case: wrapper markup around one surface, the direction its notches must follow, and the notch distance in px.
const cases = [
  { id: "ltr", dir: "ltr", x: 112, html: (s) => s },
  { id: "rtl-direct", dir: "rtl", x: 112, html: (s) => s.replace('class="', 'dir="rtl" class="') },
  { id: "rtl-inherited", dir: "rtl", x: 112, html: (s) => `<div dir="rtl">${s}</div>` },
  { id: "rtl-lang-ar", dir: "rtl", x: 112, html: (s) => `<div dir="rtl" lang="ar">${s}</div>` },
  { id: "ltr-nested-in-rtl", dir: "ltr", x: 112, html: (s) => `<div dir="rtl"><div dir="ltr">${s}</div></div>` },
  { id: "ltr-nested-in-rtl-lang-ar", dir: "ltr", x: 112, html: (s) => `<div dir="rtl" lang="ar"><div dir="ltr" lang="en">${s}</div></div>` },
  { id: "rtl-nested-in-ltr-in-rtl", dir: "rtl", x: 112, html: (s) => `<div dir="rtl"><div dir="ltr"><div dir="rtl">${s}</div></div></div>` },
  { id: "rtl-css-direction", dir: "rtl", x: 112, html: (s) => `<div style="direction: rtl">${s}</div>` },
  { id: "rtl-percent", dir: "rtl", x: 0.3 * WIDTH, pct: true, html: (s) => `<div dir="rtl">${s}</div>` },
  { id: "ltr-percent", dir: "ltr", x: 0.3 * WIDTH, pct: true, html: (s) => s },
];
const surface = (kind, pct) => {
  const knobs = `--notch-x: ${pct ? "30%" : "7rem"}; --notch-r: ${R}px; --cut-drop: ${DROP}px; --cut-paper: #fff; --cut-shadow: #00f; --color-rule: #f00; --rule-weight: 2px;`;
  return kind === "ticket"
    ? `<article class="cut ticket probe" style="${knobs}"><div class="cut-stub"></div><div></div></article>`
    : `<div class="cut probe" style="${knobs}"></div>`;
};
const page = (css, kind) => `<!doctype html><html><head><style>${css}
  html, body { margin: 0; background: #f0f; }
  body { display: grid; gap: 40px; padding: 40px; justify-content: start; }
  .probe { inline-size: ${WIDTH}px; block-size: ${HEIGHT}px; }
</style></head><body>${cases.map((c) => `<section data-case="${c.id}">${c.html(surface(kind, c.pct))}</section>`).join("")}</body></html>`;

// One character per pixel: h hole (the page shows through), r tear line, s shadow, p paper, e anything else.
async function measure(tab) {
  const png = await tab.screenshot({ fullPage: true });
  return tab.evaluate(
    async ({ data }) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      const pixels = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
      const kind = (x, y) => {
        const [r, g, b] = pixels.slice((y * bitmap.width + x) * 4, (y * bitmap.width + x) * 4 + 3);
        if (r > 200 && g < 70) return b > 200 ? "h" : b < 70 ? "r" : "e";
        if (r < 70 && g < 70 && b > 200) return "s";
        return r > 200 && g > 200 && b > 200 ? "p" : "e";
      };
      return [...document.querySelectorAll(".probe")].map((el) => {
        const box = el.getBoundingClientRect();
        const left = Math.round(box.left + scrollX);
        const top = Math.round(box.top + scrollY);
        // Rows inside the surface, two pixels in from each side, so the page beside it never reads as a hole.
        const grid = Array.from({ length: Math.round(box.height) }, (_, dy) =>
          Array.from({ length: Math.round(box.width) - 4 }, (_, i) => kind(left + 2 + i, top + dy)).join(""),
        );
        return { id: el.closest("[data-case]").dataset.case, grid };
      });
    },
    { data: png.toString("base64") },
  );
}

// Positions are in CSS px from the surface's left edge.
function judge(sample, spec, kind, weight = 2) {
  const failures = [];
  const xsOf = (row, ch) => [...row].flatMap((c, i) => (c === ch ? [i + 2] : []));
  const expected = spec.dir === "rtl" ? WIDTH - spec.x : spec.x;
  const centres = {};
  for (const [name, y] of [["top", 4], ["bottom", HEIGHT - 5]]) {
    const holes = xsOf(sample.grid[y], "h");
    const shadow = xsOf(sample.grid[y], "s").filter((x) => Math.abs(x - expected) <= R).length;
    if (!holes.length) {
      failures.push(`${name} notch: no hole in the paper`);
      continue;
    }
    centres[name] = (Math.min(...holes) + Math.max(...holes) + 1) / 2;
    if (Math.abs(centres[name] - expected) > 1) failures.push(`${name} notch centre ${centres[name]}px, expected ${expected}px`);
    if (holes.length > 2 * R + 2) failures.push(`${name} notch is ${holes.length}px wide: a second notch or a gap`);
    if (shadow) failures.push(`${name} notch shows ${shadow}px of shadow`);
  }
  if (kind === "ticket") {
    const rule = sample.grid.flatMap((row, y) => xsOf(row, "r").map((x) => ({ x, y })));
    if (!rule.length) failures.push("no tear line");
    else {
      const xs = rule.map((p) => p.x);
      const centre = (Math.min(...xs) + Math.max(...xs) + 1) / 2;
      for (const [name, c] of Object.entries(centres)) if (Math.abs(c - centre) > 1) failures.push(`${name} notch ${c}px vs tear line ${centre}px`);
      const across = Math.max(...xs) - Math.min(...xs) + 1;
      if (Math.abs(across - weight) > (weight === 1 ? 0 : 1)) failures.push(`tear line is ${across}px across, expected ${weight}px`);
      const ys = rule.map((p) => p.y);
      if (Math.min(...ys) < R - 1 || Math.max(...ys) > HEIGHT - R) failures.push(`tear line runs ${Math.min(...ys)}–${Math.max(...ys)}px, into the notches (rims at ${R} and ${HEIGHT - R}px)`);
    }
  }
  return failures;
}

let failed = 0;
for (const name of browsers) {
  const type = name === "webkit" ? webkit : chromium;
  const browser = await type.launch(name === "webkit" ? {} : process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  const tab = await browser.newPage({ viewport: { width: 560, height: 900 }, deviceScaleFactor: 1 });
  for (const [build, css] of [["as written", written], ["lowered", lowered]]) {
    for (const kind of ["ticket", "bare"]) {
      await tab.setContent(page(css, kind));
      const samples = await measure(tab);
      for (const sample of samples) {
        const spec = cases.find((c) => c.id === sample.id);
        const failures = judge(sample, spec, kind);
        failed += failures.length ? 1 : 0;
        console.log(`${failures.length ? "FAIL" : "ok  "} ${name} ${build} ${kind} ${sample.id}${failures.length ? `: ${failures.join("; ")}` : ""}`);
      }
    }
    // Edge cases from review: keyword rule weights, a 1px rule that must paint solid (a line smeared across two device
    // pixels reads as no rule at all here), a hidden tear line, a strip wider than any viewport tile, and a
    // notch distance wider than its surface, which must not widen what the page can scroll: the notch line stays one
    // radius inside the far edge, so a stub never fills its ticket and its tear line never pokes past it.
    const ruled = (weight, dir) =>
      `<section data-case="weight-${weight}-${dir}"><article dir="${dir}" class="cut ticket probe" style="--notch-x: 7rem; --notch-r: ${R}px; --cut-drop: ${DROP}px; --cut-paper: #fff; --cut-shadow: #00f; --color-rule: #f00; --rule-weight: ${weight};"><div class="cut-stub"></div><div></div></article></section>`;
    await tab.setContent(page(css, "ticket").replace(/<body>.*<\/body>/s, `<body>${["thick", "medium", "1px", "0"].flatMap((w) => ["ltr", "rtl"].map((d) => ruled(w, d))).join("")}</body>`));
    for (const sample of await measure(tab)) {
      const [, weight, dir] = sample.id.split("-");
      const failures = weight === "0"
        ? judge(sample, { dir, x: 112 }, "bare").concat(sample.grid.some((row) => row.includes("r")) ? ["--rule-weight: 0 still draws a tear line"] : [])
        : judge(sample, { dir, x: 112 }, "ticket", { thick: 5, medium: 3, "1px": 1 }[weight]);
      failed += failures.length ? 1 : 0;
      console.log(`${failures.length ? "FAIL" : "ok  "} ${name} ${build} ticket --rule-weight: ${weight} ${dir}${failures.length ? `: ${failures.join("; ")}` : ""}`);
    }
    // Short surfaces, where the top and bottom circles (and the shadow's wider ones) overlap: the notch column must
    // stay a hole through both circles, with no paper or shadow restored where they meet.
    await tab.setContent(`<!doctype html><style>${css} html,body{margin:0;background:#f0f}</style><body style="padding:40px;display:grid;gap:40px;justify-content:start">${[24, 34].map((h) => `<section data-case="short-${h}"><div class="cut probe" style="inline-size:200px;block-size:${h}px;--notch-x:100px;--notch-r:16px;--cut-drop:4px;--cut-paper:#fff;--cut-shadow:#00f"></div></section>`).join("")}</body>`);
    for (const { grid } of await measure(tab)) {
      const h = grid.length;
      const bad = grid.flatMap((row, y) => {
        const c = row[100 - 2];
        const inCircle = y < 16 || y >= h - 16;
        return (inCircle && c !== "h") || c === "s" ? [`${y}:${c}`] : [];
      });
      failed += bad.length ? 1 : 0;
      console.log(`${bad.length ? "FAIL" : "ok  "} ${name} ${build} ${h}px-high surface keeps both notches cut${bad.length ? `: rows ${bad.slice(0, 6).join(" ")}` : ""}`);
    }
    await tab.setContent(`<!doctype html><style>${css} html,body{margin:0;background:#f0f}</style><body style="padding:40px"><section data-case="strip"><div class="cut probe" style="inline-size:3300px;block-size:80px;--notch-x:90%;--notch-r:${R}px;--cut-paper:#fff;--cut-shadow:#00f"></div></section></body>`);
    {
      const [{ grid }] = await measure(tab);
      const runs = (grid[4].match(/h+/g) ?? []).length;
      const at = grid[4].indexOf("h") + 2;
      const ok = runs === 1 && Math.abs(at + R - 2970) <= 2;
      failed += ok ? 0 : 1;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} ${build} 3300px strip at --notch-x: 90% has one top notch at 2970px${ok ? "" : `: ${runs} hole run(s), first at ${at}px`}`);
    }
    // A ticket whose stub fills it puts the tear line on its outer edge, where the line must not widen the scroll area.
    // A surface narrower than its notch radius must not widen it either.
    await tab.setContent(`<!doctype html><style>${css}</style><body style="margin:0;padding:40px">${["cut", "cut pinked", "cut scalloped", "cut ticket"].map((c) => `<div class="box" style="inline-size:90px;overflow:auto"><div class="${c}" style="--notch-x:7rem;block-size:60px">${c === "cut ticket" ? '<div class="cut-stub"></div><div></div>' : ""}</div></div>`).join("")}${["cut", "cut pinked", "cut scalloped"].map((c) => `<div class="box" style="inline-size:8px;overflow:auto"><div class="${c}" style="block-size:60px"></div></div>`).join("")}${["ltr", "rtl"].map((d) => `<div class="box" dir="${d}" style="inline-size:112px;overflow:auto"><article class="cut ticket" style="--notch-x:7rem;--rule-weight:thick;block-size:60px"><div class="cut-stub"></div><div></div></article></div>`).join("")}</body>`);
    for (const [c, scroll, width] of (await tab.evaluate(() => [...document.querySelectorAll(".box")].map((b) => [`${b.firstElementChild.className} ${b.dir || "ltr"}`, b.scrollWidth, b.clientWidth])))) {
      const ok = scroll === width;
      failed += ok ? 0 : 1;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} ${build} ${width}px class="${c}" with --notch-x: 7rem scrolls ${scroll}px`);
    }
    // A shrink-wrapped ticket sizes from its stub's notch distance plus its body's content, as 0.1.1 did, and the body's
    // text stays inside it.
    await tab.setContent(`<!doctype html><style>${css}</style><body style="margin:0;padding:40px">${["ltr", "rtl"].map((d) => `<div dir="${d}" style="margin-block-end:40px"><article class="cut ticket fit" style="inline-size:fit-content;--notch-x:7rem;block-size:60px"><div class="cut-stub"></div><div style="padding-inline:12px;white-space:nowrap"><span>Book now</span></div></article></div>`).join("")}</body>`);
    for (const [dir, stub, body, text] of await tab.evaluate(() => [...document.querySelectorAll(".fit")].map((t) => [t.parentElement.dir, t.children[0].getBoundingClientRect().width, t.children[1].getBoundingClientRect().width, t.querySelector("span").getBoundingClientRect().width + 24]))) {
      const ok = Math.abs(stub - 112) <= 0.5 && body + 0.5 >= text;
      failed += ok ? 0 : 1;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} ${build} fit-content ticket ${dir} keeps a 112px stub and its body text (stub ${stub}px, body ${body}px for ${text}px)`);
    }
    // A ticket in an auto column (as hero-playbill's is) sizes from its body: a wide stub word must not push it past
    // the column. And a ticket shrunk to its min-content in a flex row keeps its stub on the notch line.
    await tab.setContent(`<!doctype html><style>${css}</style><body style="margin:0;padding:40px;font:16px system-ui">${["ltr", "rtl"].map((d) => `<div dir="${d}" data-ctx="auto column" style="inline-size:240px;display:grid;grid-template-columns:minmax(0,1fr);margin-block-end:20px"><div style="display:grid"><article class="cut ticket mc" style="block-size:80px"><div class="cut-stub" style="padding:0 4px"><span style="font:700 48px system-ui">FRI</span></div><div style="padding-inline:12px"><span style="font:700 36px system-ui">DRIFTLESS</span></div></article></div></div><div dir="${d}" data-ctx="shrinking flex row" style="display:flex;inline-size:60px;margin-block-end:20px"><article class="cut ticket mc" style="--notch-x:7rem;block-size:60px"><div class="cut-stub"><span>21:00</span></div><div style="padding-inline:12px">Book now</div></article><div style="flex:0 0 400px"></div></div>`).join("")}</body>`);
    for (const [ctx, dir, ticket, host, stub, text, line] of await tab.evaluate(() => [...document.querySelectorAll(".mc")].map((t) => {
      const h = t.closest("[data-ctx]");
      return [h.dataset.ctx, h.dir, t.getBoundingClientRect().width, h.getBoundingClientRect().width, t.children[0].getBoundingClientRect().width, t.querySelector("span").getBoundingClientRect().width, parseFloat(getComputedStyle(t, "::before")[h.dir === "rtl" ? "paddingRight" : "paddingLeft"])];
    }))) {
      const ok = ctx === "auto column" ? ticket <= host + 0.5 : Math.abs(stub - line) <= 0.5 && stub + 0.5 >= text;
      failed += ok ? 0 : 1;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} ${build} ticket in a ${ctx} ${dir} ${ctx === "auto column" ? `stays in its ${host}px column (${ticket.toFixed(1)}px)` : `keeps its stub on the notch line (stub ${stub.toFixed(1)}px, line ${line.toFixed(1)}px, text ${text.toFixed(1)}px)`}`);
    }
    // The edge classes are decoration only: adding one to an existing layout must not move or resize anything in it.
    const layout = (classes, dir) =>
      `<div dir="${dir}" style="inline-size:320px;margin-block-end:40px"><div class="${classes} layout" style="display:flex;gap:12px;padding:20px 16px 24px"><b style="flex:0 0 60px">21:00</b><span>Standards, slowly, at the piano</span></div></div>`;
    const pairs = ["cut", "cut pinked", "cut scalloped"].flatMap((classes) => ["ltr", "rtl"].map((dir) => ({ classes, dir })));
    await tab.setContent(`<!doctype html><style>${css}</style><body style="margin:0;padding:40px">${pairs.map(({ classes, dir }) => layout("", dir) + layout(classes, dir)).join("")}</body>`);
    const boxes = await tab.evaluate(() =>
      [...document.querySelectorAll(".layout")].map((el) => {
        const outer = el.getBoundingClientRect();
        return [outer, ...[...el.children].map((child) => child.getBoundingClientRect())].map((r) => [r.left - outer.left, r.top - outer.top, r.width, r.height].map(Math.round).join(","));
      }),
    );
    pairs.forEach(({ classes, dir }, i) => {
      const [plain, cut] = [boxes[2 * i].join(" "), boxes[2 * i + 1].join(" ")];
      failed += plain === cut ? 0 : 1;
      console.log(`${plain === cut ? "ok  " : "FAIL"} ${name} ${build} layout unchanged by class="${classes}" ${dir}${plain === cut ? "" : `: ${plain} became ${cut}`}`);
    });
  }
  await browser.close();
}
console.log(failed ? `${failed} case(s) failed` : "all cases passed");
process.exit(failed ? 1 : 0);
