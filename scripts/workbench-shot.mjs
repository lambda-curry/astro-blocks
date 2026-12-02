// SBO-44: quick screenshot of a workbench URL. node scripts/workbench-shot.mjs <path> <out.png> [width] [--full] [--nojs]
import { chromium } from "playwright-core";
const [path, out, width = "1440"] = process.argv.slice(2);
const full = process.argv.includes("--full");
const js = !process.argv.includes("--nojs");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 }, javaScriptEnabled: js });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(`http://localhost:4400${path}`, { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.screenshot({ path: out, fullPage: full });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log(JSON.stringify({ out, overflow, errors }));
await browser.close();
