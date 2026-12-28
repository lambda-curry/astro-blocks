import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ANCHOR_ITEMS, compareManifests } from "./screenshots-compare.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("anchor set covers ten distinct representative registry items", () => {
  assert.equal(ANCHOR_ITEMS.length, 10);
  assert.equal(new Set(ANCHOR_ITEMS).size, 10);
  assert.ok(ANCHOR_ITEMS.includes("reading-article"));
  assert.ok(ANCHOR_ITEMS.includes("inquiry-form"));
  assert.ok(ANCHOR_ITEMS.includes("filter-collection"));
});

test("compareManifests joins cells, flags missing/theme-mismatch/fixture-text changes, and never fails on visual shifts", async () => {
  const dir = await mkdtemp(join(ROOT, ".compare-test-"));
  const baseDir = join(dir, "base");
  const candDir = join(dir, "cand");
  const outDir = join(dir, "out");
  try {
    const { mkdir } = await import("node:fs/promises");
    await mkdir(baseDir, { recursive: true });
    await mkdir(candDir, { recursive: true });

    await writeFile(join(baseDir, "price-board-default-1440.png"), Buffer.from("png-same"));
    await writeFile(join(candDir, "price-board-default-1440.png"), Buffer.from("png-same"));
    await writeFile(join(baseDir, "price-board-ink-1440.png"), Buffer.from("png-old"));
    await writeFile(join(candDir, "price-board-ink-1440.png"), Buffer.from("png-new-style"));
    await writeFile(join(baseDir, "hero-typographic-default-390.png"), Buffer.from("png-hero-old"));
    await writeFile(join(candDir, "inquiry-form-paper-1440.png"), Buffer.from("png-added"));

    await writeFile(
      join(baseDir, "manifest.json"),
      JSON.stringify({
        capturedAt: "2026-12-27T00:00:00Z",
        cells: [
          { item: "price-board", theme: "default", key: "1440", file: "price-board-default-1440.png", activeTheme: "default", textHash: "aaa", problems: [] },
          { item: "price-board", theme: "ink", key: "1440", file: "price-board-ink-1440.png", activeTheme: "ink", textHash: "bbb", problems: [] },
          { item: "hero-typographic", theme: "default", key: "390", file: "hero-typographic-default-390.png", activeTheme: "default", textHash: "ccc", problems: [] },
        ],
      }),
    );
    await writeFile(
      join(candDir, "manifest.json"),
      JSON.stringify({
        capturedAt: "2026-12-28T00:00:00Z",
        cells: [
          { item: "price-board", theme: "default", key: "1440", file: "price-board-default-1440.png", activeTheme: "default", textHash: "aaa", problems: [] },
          { item: "price-board", theme: "ink", key: "1440", file: "price-board-ink-1440.png", activeTheme: "default", textHash: "bbb-edited", problems: [] },
          { item: "inquiry-form", theme: "paper", key: "1440", file: "inquiry-form-paper-1440.png", activeTheme: "paper", textHash: "ddd", problems: [] },
        ],
      }),
    );

    const report = await compareManifests({ baseDir, candidateDir: candDir, outDir });
    assert.equal(report.summary.total, 4);
    assert.equal(report.summary.paired, 2);
    assert.equal(report.summary.identical, 1);
    assert.equal(report.summary.changed, 1);
    assert.equal(report.summary.added, 1);
    assert.equal(report.summary.missing, 1);
    assert.equal(report.summary.themeMismatches, 1);

    const inkRow = report.rows.find((r) => r.key === "price-board|ink|1440");
    assert.equal(inkRow.identicalBytes, false);
    assert.equal(inkRow.themeMismatch, true);
    assert.equal(inkRow.contentChanged, true);
    assert.equal(report.integrityWarnings.length, 2);

    const { readFile } = await import("node:fs/promises");
    const html = await readFile(join(outDir, "compare.html"), "utf8");
    assert.match(html, /Before \| After Visual Review/);
    assert.match(html, /theme fallback!/);
    assert.match(html, /fixture text changed/);

    // Candidate hard failures, missing newly-added files, baseline theme mismatches, URL-encoding (#), and isPathsMode
    const edgeBase = join(dir, "base #1");
    const edgeCand = join(dir, "cand #2");
    const edgeOut = join(dir, "edge-out");
    await mkdir(edgeBase, { recursive: true });
    await mkdir(edgeCand, { recursive: true });
    await writeFile(join(edgeBase, "a.png"), Buffer.from("same"));
    await writeFile(join(edgeCand, "a.png"), Buffer.from("same"));
    await writeFile(
      join(edgeBase, "manifest.json"),
      JSON.stringify({ isPathsMode: false, cells: [{ item: "a", theme: "ink", key: "1440", file: "a.png", activeTheme: "default", problems: [] }] }),
    );
    await writeFile(
      join(edgeCand, "manifest.json"),
      JSON.stringify({
        isPathsMode: false,
        cells: [
          { item: "a", theme: "ink", key: "1440", file: "a.png", activeTheme: "ink", problems: ["a ink 1440: 42px horizontal overflow"] },
          { item: "b", theme: "default", key: "390", file: "missing-new.png", activeTheme: "default", problems: [] },
        ],
      }),
    );
    const edgeReport = await compareManifests({ baseDir: edgeBase, candidateDir: edgeCand, outDir: edgeOut });
    assert.equal(edgeReport.summary.candidateProblems, 1);
    assert.equal(edgeReport.summary.missing, 1);
    assert.equal(edgeReport.summary.themeMismatches, 1);
    assert.ok(edgeReport.integrityWarnings.some((w) => w.includes("42px horizontal overflow")));
    assert.ok(edgeReport.integrityWarnings.some((w) => w.includes("newly added cell image missing")));
    assert.ok(edgeReport.integrityWarnings.some((w) => w.includes("baseline requested theme")));
    const edgeHtml = await readFile(join(edgeOut, "compare.html"), "utf8");
    assert.match(edgeHtml, /base%20%231\/a\.png/, "relative image URLs must encode # and spaces");

    // --paths mode captures without gallery data-theme must NOT trigger false themeMismatch warnings
    const pathOut = join(dir, "path-out");
    await writeFile(join(edgeBase, "manifest.json"), JSON.stringify({ isPathsMode: true, cells: [{ item: "/", theme: "ink", key: "1440", file: "a.png", activeTheme: "default", problems: [] }] }));
    await writeFile(join(edgeCand, "manifest.json"), JSON.stringify({ isPathsMode: true, cells: [{ item: "/", theme: "ink", key: "1440", file: "a.png", activeTheme: "default", problems: [] }] }));
    const pathReport = await compareManifests({ baseDir: edgeBase, candidateDir: edgeCand, outDir: pathOut });
    assert.equal(pathReport.summary.themeMismatches, 0);
    assert.equal(pathReport.integrityWarnings.length, 0);

    // Global failures (e.g. --contrast), duplicate cell keys masking an earlier failure, and HTTP 503 status must fail standalone compare
    const hardOut = join(dir, "hard-out");
    await writeFile(join(edgeBase, "manifest.json"), JSON.stringify({ isPathsMode: false, cells: [{ item: "a", theme: "default", key: "390", file: "a.png", activeTheme: "default", httpStatus: 200, problems: [] }] }));
    await writeFile(
      join(edgeCand, "manifest.json"),
      JSON.stringify({
        isPathsMode: false,
        globalProblems: ["contrast ink: muted/bg is 3.1, needs 4.5"],
        cells: [
          { item: "a", theme: "default", key: "390", file: "a.png", activeTheme: "default", httpStatus: 503, problems: ["a default 390: popover failed"] },
          { item: "a", theme: "default", key: "390", file: "a.png", activeTheme: "default", httpStatus: 200, problems: [] },
        ],
      }),
    );
    const hardReport = await compareManifests({ baseDir: edgeBase, candidateDir: edgeCand, outDir: hardOut });
    assert.ok(hardReport.integrityWarnings.some((w) => w.includes("contrast ink")));
    assert.ok(hardReport.integrityWarnings.some((w) => w.includes("duplicate candidate manifest cell key")));
    assert.ok(hardReport.integrityWarnings.some((w) => w.includes("popover failed")));

    // Non-200 statuses like 206 / 302 / 304 must also fail standalone comparison
    await writeFile(
      join(edgeCand, "manifest.json"),
      JSON.stringify({
        isPathsMode: false,
        cells: [{ item: "a", theme: "default", key: "390", file: "a.png", activeTheme: "default", httpStatus: 206, problems: [] }],
      }),
    );
    const partialReport = await compareManifests({ baseDir: edgeBase, candidateDir: edgeCand, outDir: hardOut });
    assert.ok(partialReport.integrityWarnings.some((w) => w.includes("HTTP 206")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
