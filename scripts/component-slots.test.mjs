import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { renderedSlots } from "./component-slots.mjs";

const slotsOf = (code) => renderedSlots(ts.createSourceFile("frontmatter.ts", code, ts.ScriptTarget.Latest, true));

test("lists quoted and static template names passed to Astro.slots.render", () => {
  assert.deepEqual(slotsOf('const a = await Astro.slots.render("mark");\nconst b = await Astro.slots.render(`brand`);'), ["mark", "brand"]);
});

test("ignores comments, strings and other render calls", () => {
  const code = [
    '// Astro.slots.render("ghost")',
    '/* Astro.slots.render("ghost") */',
    'const note = "x";// Astro.slots.render("ghost")',
    "const text = \"Astro.slots.render('ghost')\";",
    'const url = "https://example.com"; await Astro.slots.render("real");',
    'await other.slots.render("ghost"); await Astro.slots.render(`a${name}`);',
  ].join("\n");
  assert.deepEqual(slotsOf(code), ["real"]);
});
