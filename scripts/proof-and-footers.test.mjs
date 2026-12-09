import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const reg = JSON.parse(read("registry.json"));
const item = (name) => reg.items.find((entry) => entry.name === name);

test("SBO-84 Facts: rescopes --_rule on dark bands and balances 4-group ledgers 2x2", () => {
  const src = read("src/components/blocks/Facts.astro");
  assert.match(src, /\.tone-inverse,\s*\.tone-accent\s*\{[^}]*--_rule:\s*color-mix\(in oklab,\s*var\(--_ink\)\s*28%,\s*transparent\)/s);
  assert.match(src, /pairs:\s*variant === "ledger" && !part\.key && part\.groups\.length === 4/);
  assert.match(src, /\.variant-ledger \.groups\.pairs:not\(\.key\)\s*\{[^}]*\(100% - clamp\(/s);
});

test("SBO-84 IndexRegister: optional attributed entry.quote requires by+role, uses figcaption outside blockquote, avoids swatch figure bleed, and stacks numeral below 17rem", () => {
  const src = read("src/components/blocks/IndexRegister.astro");
  assert.match(src, /interface Quote\s*\{[^}]*text:\s*string;[^}]*by:\s*string;[^}]*role:\s*string;[^}]*date\?:\s*string;[^}]*datetime\?:\s*string;/s);
  assert.match(src, /<figure class="quote">\s*<blockquote>\s*<p>“\{entry\.quote\.text\}”<\/p>\s*<\/blockquote>\s*<figcaption>/s);
  assert.match(src, /\.quote\s*\{[^}]*position:\s*relative;[^}]*box-sizing:\s*border-box;[^}]*inline-size:\s*auto;/s);
  assert.doesNotMatch(src, /\.index-register:not\(\.late\)\s+figure\s*\{/);
  assert.doesNotMatch(src, /\.late\s+figure\s*\{/);
  assert.match(src, /\.index-register:not\(\.late\)\s+\.swatch\s+figure\s*\{/);
  assert.match(src, /\.late\s+\.swatch\s+figure\s*\{/);
  assert.match(src, /@container\s*\(max-width:\s*17rem\)\s*\{\s*\.row\s*\{[^}]*grid-template-areas:\s*"num"\s*"main"\s*"facts"\s*"swatch"/s);
});

test("SBO-84 manifest routing: facts names credentials/equipment/scope, index-register documents entry.quote, hero-quote points to index-register", () => {
  const facts = item("facts");
  const ir = item("index-register");
  const hq = item("hero-quote");
  assert.match(facts.meta.useWhen, /equipment, materials and their source/i);
  assert.match(facts.meta.avoidWhen, /Never fill it with figures the owner didn't give/i);
  assert.match(ir.meta.useWhen, /Attach a quote only where the owner supplied one/i);
  assert.match(ir.meta.summary, /quote\?/);
  assert.doesNotMatch(hq.meta.avoidWhen, /section further down/i);
  assert.match(hq.meta.avoidWhen, /index-register/i);
});

test("SBO-85 FooterCta: full band ink on accent tone, resets light-page rule token, and uses full band ink for outline button border", () => {
  const src = read("src/components/blocks/FooterCta.astro");
  assert.match(src, /\.tone-accent\s*\{[^}]*--_muted:\s*var\(--_ink\)/s);
  assert.match(src, /\.tone-inverse,\s*\.tone-accent\s*\{[^}]*--color-rule:\s*initial;/s);
  assert.match(src, /\.tone-inverse \.actions,\s*\.tone-accent \.actions\s*\{[^}]*--action-outline-color:\s*var\(--_ink\);/s);
});

test("SBO-85 FooterColumns: supports optional legalName, pairs 4 groups 2x2, and keeps 12rem min track for phone readability", () => {
  const src = read("src/components/blocks/FooterColumns.astro");
  assert.match(src, /legalName\?:\s*string;/);
  assert.match(src, /© \{year\} \{legalName \?\? name\}/);
  assert.match(src, /pairs:\s*columns\.length === 4/);
  assert.match(src, /minmax\(min\(100%,\s*12rem\),\s*1fr\)/);
  assert.match(src, /\.pairs\s*\{[^}]*max\(12rem,\s*\(100% - 1\.5rem\) \/ 2\)/s);
  assert.match(item("footer-columns").meta.summary, /legalName\?/);
});

test("SBO-85 FooterWordmark: supports optional legalName in copyright while keeping short display name", () => {
  const src = read("src/components/blocks/FooterWordmark.astro");
  assert.match(src, /legalName\?:\s*string;/);
  assert.match(src, /© \{year\} \{legalName \?\? name\}/);
  assert.match(item("footer-wordmark").meta.summary, /legalName\?/);
});

test("SBO-85 FooterColophon: preserves caller style, gates credit auto margin at >=40rem, and uses full ink on accent tone", () => {
  const src = read("src/components/blocks/FooterColophon.astro");
  assert.match(src, /<footer \{\.\.\.attrs\} class:list=\{\["footer-colophon", `tone-\$\{tone\}`, className\]\}>/);
  assert.match(src, /<div class="columns" style=\{`--_cols:/);
  assert.match(src, /\.tone-accent \.inner\s*\{[^}]*--_muted:\s*var\(--_ink\)/s);
  assert.match(src, /@container\s*\(min-width:\s*40rem\)\s*\{[^}]*\.credit\s*\{\s*margin-inline-start:\s*auto;\s*\}/s);
});
