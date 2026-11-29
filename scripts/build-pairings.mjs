// Build the type pairings in src/styles/pairings/: one self-contained CSS file per pairing, with
// its fonts embedded (Latin subset, base64 WOFF2), their copyright lines and the full SIL OFL text,
// and the type tokens the pairing sets. Embedding keeps a pairing to one text file, so it installs
// anywhere a stylesheet can go, including Site Boulder drafts that only accept text files.
//
//   node scripts/build-pairings.mjs           regenerate every pairing from the pinned packages
//   node scripts/build-pairings.mjs --check   fail if a generated file differs from what is committed
//
// Fonts come from Fontsource's npm packages at a pinned version, fetched from jsDelivr, and are
// verified against src/styles/pairings/fonts.lock.json. Changing a font file: delete its lock entry.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const version = "5.3.0";
const latin =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";

const serifFallback = `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
const sansFallback = `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;

const pairings = [
  {
    id: "editorial",
    name: "Editorial",
    summary: "A narrow, high-contrast display serif over a crisp grotesk.",
    fonts: [
      {
        role: "display",
        family: "Instrument Serif",
        pkg: "@fontsource/instrument-serif",
        // Its small x-height reads a size smaller than a grotesk; this evens part of that out wherever
        // the face is used. Its descender-to-ascender span is 0.963 em, so the adjust and the leading
        // tokens below move together: 0.963 × 1.06 = 1.02, under both leadings, so stacked lines of
        // a heading never touch. At 112% the span was 1.08 and overlapped titles set at 0.98–1.
        sizeAdjust: "106%",
        faces: [
          { file: "instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
          { file: "instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
        ],
      },
      {
        role: "body",
        family: "Instrument Sans",
        pkg: "@fontsource-variable/instrument-sans",
        faces: [{ file: "instrument-sans-latin-wght-normal.woff2", weight: "400 700", style: "normal" }],
      },
    ],
    tokens: {
      "--font-display": `"Instrument Serif", ${serifFallback}`,
      "--font-body": `"Instrument Sans", ${sansFallback}`,
      // Instrument Serif has one weight. Asking for more would make the browser fake a bold.
      "--weight-display": "400",
      "--weight-action": "550",
      "--tracking-display": "-0.012em",
      "--leading-display": "1.06",
      "--leading-tight": "1.04",
      // Bigger display steps: an editorial page leans on scale contrast.
      "--step-4": "clamp(2.6rem, 1.5rem + 4.6vw, 5.25rem)",
      "--step-5": "clamp(3.1rem, 1.6rem + 6.4vw, 7rem)",
    },
  },
  {
    id: "product",
    name: "Product",
    summary: "A compact, confident grotesk superfamily for software and services.",
    fonts: [
      {
        role: "display",
        family: "Funnel Display",
        pkg: "@fontsource-variable/funnel-display",
        // Wide at display weights; a touch smaller keeps two-word headings like "plain-language report"
        // from breaking at the hyphen in narrow cards. Display steps below still grow the hero.
        sizeAdjust: "95%",
        faces: [{ file: "funnel-display-latin-wght-normal.woff2", weight: "300 800", style: "normal" }],
      },
      {
        role: "body",
        family: "Funnel Sans",
        pkg: "@fontsource-variable/funnel-sans",
        faces: [{ file: "funnel-sans-latin-wght-normal.woff2", weight: "300 800", style: "normal" }],
      },
    ],
    tokens: {
      "--font-display": `"Funnel Display", ${sansFallback}`,
      "--font-body": `"Funnel Sans", ${sansFallback}`,
      "--weight-display": "600",
      "--weight-action": "600",
      "--tracking-display": "-0.035em",
      "--leading-display": "1.02",
      "--leading-tight": "0.98",
      "--step-4": "clamp(2.4rem, 1.5rem + 3.8vw, 4.5rem)",
      "--step-5": "clamp(2.9rem, 1.7rem + 5.4vw, 6rem)",
    },
  },
  {
    id: "warm",
    name: "Warm",
    summary: "One characterful grotesque in two optical sizes: a tight 96pt cut for headings, an open text cut for body.",
    fonts: [
      {
        role: "display and body",
        family: "Bricolage Grotesque",
        pkg: "@fontsource-variable/bricolage-grotesque",
        // Only the optical-size file has the display cut; Fontsource's static and wght files are the
        // 14pt text cut. Browsers pick the size from font-size, so one file serves both roles, and a
        // second body family would push this file past Site Boulder's 128 KiB file limit.
        faces: [{ file: "bricolage-grotesque-latin-opsz-normal.woff2", weight: "200 800", style: "normal" }],
      },
    ],
    tokens: {
      "--font-display": `"Bricolage Grotesque", ${sansFallback}`,
      "--font-body": `"Bricolage Grotesque", ${sansFallback}`,
      "--weight-display": "700",
      "--weight-action": "600",
      "--tracking-display": "-0.03em",
      "--leading-display": "1.02",
      "--leading-tight": "0.98",
      "--step-4": "clamp(2.4rem, 1.5rem + 3.8vw, 4.5rem)",
      "--step-5": "clamp(2.9rem, 1.7rem + 5.4vw, 6rem)",
    },
  },
];

// Recorded hashes of the pinned files. A mismatch means the CDN served different bytes.
const hashes = JSON.parse(await readFile(join(root, "src/styles/pairings/fonts.lock.json"), "utf8").catch(() => "{}"));

const cdn = (pkg, path) => `https://cdn.jsdelivr.net/npm/${pkg}@${version}/${path}`;
const fetchOk = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
};

async function build(pairing, lock) {
  const faces = [];
  const notices = [];
  let license = "";
  for (const font of pairing.fonts) {
    const metadata = await (await fetchOk(cdn(font.pkg, "metadata.json"))).json();
    if (metadata.license?.type !== "OFL-1.1") throw new Error(`${font.family}: expected OFL-1.1, got ${metadata.license?.type}`);
    // Fontsource joins one copyright line per source file ("… Name-Italic.ttf: Copyright …"); keep each line once.
    const lines = [...new Set(metadata.license.attribution.split(/\s+\S+\.(?:ttf|otf): /).map((line) => line.trim()))];
    notices.push(`${font.family} (${font.role}): ${lines.join(" ")}`);
    license ||= await (await fetchOk(cdn(font.pkg, "LICENSE"))).text();
    for (const face of font.faces) {
      const bytes = Buffer.from(await (await fetchOk(cdn(font.pkg, `files/${face.file}`))).arrayBuffer());
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const key = `${font.pkg}@${version}/files/${face.file}`;
      if (hashes[key] && hashes[key] !== sha256) throw new Error(`${key}: sha256 ${sha256} does not match the recorded ${hashes[key]}`);
      lock[key] = sha256;
      faces.push(
        [
          "@font-face {",
          `  font-family: "${font.family}";`,
          `  font-style: ${face.style};`,
          `  font-weight: ${face.weight};`,
          "  font-display: swap;",
          ...(font.sizeAdjust ? [`  size-adjust: ${font.sizeAdjust};`] : []),
          `  unicode-range: ${latin};`,
          `  src: url("data:font/woff2;base64,${bytes.toString("base64")}") format("woff2");`,
          "}",
        ].join("\n"),
      );
    }
  }
  // The OFL text starts after the copyright lines Fontsource puts at the top of LICENSE.
  const ofl = license.slice(license.indexOf("This Font Software is licensed")).trim();
  const family = (role) => pairing.fonts.find((font) => font.role.includes(role)).family;
  const tokens = Object.entries(pairing.tokens).map(([key, value]) => `  ${key}: ${value};`);
  return [
    // The registry's attribution line covers this file's CSS. The fonts inside keep their own license,
    // in a "/*!" legal comment that esbuild (and so Site Boulder's draft build) preserves.
    `/* Astro Blocks — pairing-${pairing.id} — MIT — https://github.com/lambda-curry/astro-blocks */`,
    `/*! Type pairing: ${pairing.name}. ${pairing.summary}`,
    `   Display: ${family("display")}. Body: ${family("body")}. Latin subset, embedded.`,
    `   Install: npx shadcn@latest add lambda-curry/astro-blocks/pairing-${pairing.id}, or registry_add on Site Boulder.`,
    `   Then import it once, after your tokens: @import "./pairings/${pairing.id}.css"; It sets only type tokens,`,
    "   so colors, space and shape stay yours. Generated by scripts/build-pairings.mjs; see docs/type-pairings.md.",
    "",
    "   This file's CSS is MIT. The embedded fonts are not: they are licensed as follows.",
    ...notices.map((line) => `   ${line}`),
    `   Source: Fontsource ${version} (https://fontsource.org). Licensed under the SIL Open Font License 1.1:`,
    "",
    ...ofl.split("\n").map((line) => `   ${line.replaceAll("*/", "* /")}`.trimEnd()),
    "*/",
    "",
    ...faces,
    "",
    ":root {",
    ...tokens,
    "}",
    "",
  ].join("\n");
}

const check = process.argv.includes("--check");
const lock = {};
let stale = 0;
for (const pairing of pairings) {
  const path = join(root, "src/styles/pairings", `${pairing.id}.css`);
  const css = await build(pairing, lock);
  // Site Boulder caps each file, and each edit_site or registry_add call in total, at 128 KiB of UTF-8.
  const size = Buffer.byteLength(css);
  if (size > 128 * 1024) throw new Error(`${pairing.id}.css is ${size} bytes, over the 128 KiB a Site Boulder file allows`);
  if (check) {
    const current = await readFile(path, "utf8").catch(() => "");
    if (current !== css) {
      console.error(`${path} is stale; run node scripts/build-pairings.mjs`);
      stale += 1;
    }
    continue;
  }
  await writeFile(path, css);
  console.log(`wrote ${path} (${Math.round(Buffer.byteLength(css) / 1024)} KB)`);
}
if (!check) await writeFile(join(root, "src/styles/pairings/fonts.lock.json"), `${JSON.stringify(lock, null, 2)}\n`);
if (stale) process.exitCode = 1;
