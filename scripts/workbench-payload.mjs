// SBO-44: client payload per workbench page from the production build (PORT 4401): every JS and CSS file Chrome
// requests, raw and gzip sizes read from dist/client.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const pages = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome" });
const rows = [];
for (const path of pages) {
  const page = await browser.newPage();
  const files = new Set();
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (/\.(js|css)$/.test(u.pathname)) files.add(u.pathname);
  });
  const res = await page.goto(`http://127.0.0.1:4401${path}`, { waitUntil: "networkidle" });
  const html = await res.text();
  const sum = { js: 0, jsGz: 0, css: 0, cssGz: 0, jsFiles: 0 };
  for (const f of files) {
    const buf = readFileSync(`dist/client${f}`);
    const gz = gzipSync(buf, { level: 9 }).length;
    if (f.endsWith(".js")) { sum.js += buf.length; sum.jsGz += gz; sum.jsFiles++; } else { sum.css += buf.length; sum.cssGz += gz; }
  }
  rows.push({ path, html: html.length, htmlGz: gzipSync(Buffer.from(html)).length, ...sum });
  await page.close();
}
await browser.close();
const kb = (n) => (n / 1024).toFixed(1);
console.log("page | HTML raw/gz KB | JS files | JS raw/gz KB | CSS raw/gz KB (includes embedded fonts)");
for (const r of rows) console.log(`${r.path} | ${kb(r.html)}/${kb(r.htmlGz)} | ${r.jsFiles} | ${kb(r.js)}/${kb(r.jsGz)} | ${kb(r.css)}/${kb(r.cssGz)}`);
