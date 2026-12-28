// Paired Before | After visual comparison helpers for Astro Blocks release evaluation.
// Joins two screenshot capture manifests by (item, theme, key) without brittle pixel-golden thresholds:
// structural/theme/missing-cell defects are flagged explicitly; intentional style changes stay with human review.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";

/** Ten-block representative anchor set covering navigation, openings, editorial, pricing, forms, filtering, compare, and endings. */
export const ANCHOR_ITEMS = [
  "header-floating",
  "hero-typographic",
  "hero-immersive",
  "collection",
  "reading-article",
  "price-board",
  "inquiry-form",
  "filter-collection",
  "compare-tray",
  "footer-cta",
];

const esc = (value) => String(value ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const encodePathUrl = (relPath) => relPath.split("/").map((seg) => encodeURIComponent(seg)).join("/");
const sha256File = async (filePath) => createHash("sha256").update(await readFile(filePath)).digest("hex");

export function cellKey(cell) {
  return `${cell.item}|${cell.theme}|${cell.key}`;
}

/**
 * Compare a baseline manifest directory against a candidate manifest directory.
 * Never treats pixel differences as a failure: only structural issues (missing files, theme mismatch, hard problems)
 * are marked as integrity warnings so taste evolution stays a human judgment.
 */
export async function compareManifests({ baseDir, candidateDir, outDir }) {
  const baseRoot = resolve(baseDir);
  const candRoot = resolve(candidateDir);
  const baseManifest = JSON.parse(await readFile(join(baseRoot, "manifest.json"), "utf8"));
  const candManifest = JSON.parse(await readFile(join(candRoot, "manifest.json"), "utf8"));

  const integrityWarnings = [];
  const summary = { total: 0, paired: 0, identical: 0, changed: 0, added: 0, missing: 0, themeMismatches: 0, candidateProblems: 0 };

  const indexCells = (cells, side) => {
    const map = new Map();
    for (const cell of cells ?? []) {
      const k = cellKey(cell);
      if (map.has(k)) {
        const prev = map.get(k);
        const mergedProblems = [...(prev.problems ?? []), ...(cell.problems ?? [])];
        integrityWarnings.push(`${cell.item} (${cell.theme} ${cell.key}): duplicate ${side} manifest cell key`);
        map.set(k, { ...cell, problems: mergedProblems });
      } else {
        map.set(k, { ...cell, problems: [...(cell.problems ?? [])] });
      }
    }
    return map;
  };

  const baseCells = indexCells(baseManifest.cells, "baseline");
  const candCells = indexCells(candManifest.cells, "candidate");
  const allKeys = [...new Set([...baseCells.keys(), ...candCells.keys()])].sort();
  summary.total = allKeys.length;

  const rows = [];
  const seenCandProblems = new Set();

  for (const key of allKeys) {
    const base = baseCells.get(key) ?? null;
    const cand = candCells.get(key) ?? null;
    const item = cand?.item ?? base.item;
    const theme = cand?.theme ?? base.theme;
    const state = cand?.key ?? base.key;

    const baseFile = base?.file ? resolve(baseRoot, base.file) : null;
    const candFile = cand?.file ? resolve(candRoot, cand.file) : null;
    const baseExists = Boolean(baseFile && existsSync(baseFile));
    const candExists = Boolean(candFile && existsSync(candFile));

    let status = "paired";
    let identicalBytes = null;
    if (!base) {
      status = candExists ? "added" : "missing";
      if (candExists) {
        summary.added += 1;
      } else {
        summary.missing += 1;
        integrityWarnings.push(`${item} (${theme} ${state}): newly added cell image missing on disk`);
      }
    } else if (!cand || !candExists) {
      status = "missing";
      summary.missing += 1;
      integrityWarnings.push(`${item} (${theme} ${state}): missing from candidate capture`);
    } else if (!baseExists) {
      status = "missing_base";
      summary.missing += 1;
      integrityWarnings.push(`${item} (${theme} ${state}): baseline image file missing on disk`);
    } else {
      summary.paired += 1;
      const [baseHash, candHash] = await Promise.all([sha256File(baseFile), sha256File(candFile)]);
      identicalBytes = baseHash === candHash;
      if (identicalBytes) summary.identical += 1;
      else summary.changed += 1;
    }

    const baseThemeMismatch = Boolean(!baseManifest.isPathsMode && base && theme !== "default" && base.activeTheme && base.activeTheme !== theme);
    const candThemeMismatch = Boolean(!candManifest.isPathsMode && cand && theme !== "default" && cand.activeTheme !== theme);
    const themeMismatch = baseThemeMismatch || candThemeMismatch;
    if (baseThemeMismatch) {
      summary.themeMismatches += 1;
      integrityWarnings.push(`${item} (${theme} ${state}): baseline requested theme "${theme}" but rendered "${base.activeTheme}"`);
    }
    if (candThemeMismatch) {
      summary.themeMismatches += 1;
      integrityWarnings.push(`${item} (${theme} ${state}): candidate requested theme "${theme}" but rendered "${cand.activeTheme ?? "default"}"`);
    }
    const candProblems = cand?.problems ?? [];
    if (candProblems.length) {
      summary.candidateProblems += candProblems.length;
      for (const prob of candProblems) {
        seenCandProblems.add(prob);
        integrityWarnings.push(`${item} (${theme} ${state}): candidate hard failure: ${prob}`);
      }
    }
    if (typeof cand?.httpStatus === "number" && cand.httpStatus !== 200) {
      const hasHttpProblem = candProblems.some((p) => p.includes(`HTTP ${cand.httpStatus}`));
      if (!hasHttpProblem) {
        summary.candidateProblems += 1;
        integrityWarnings.push(`${item} (${theme} ${state}): candidate returned HTTP ${cand.httpStatus}`);
      }
    }

    rows.push({
      key,
      item,
      theme,
      state,
      status,
      identicalBytes,
      themeMismatch,
      contentChanged: Boolean(base?.textHash && cand?.textHash && base.textHash !== cand.textHash),
      baseFile: baseExists ? baseFile : null,
      candFile: candExists ? candFile : null,
      baseMeta: base,
      candMeta: cand,
    });
  }

  for (const prob of candManifest.globalProblems ?? []) {
    seenCandProblems.add(prob);
    summary.candidateProblems += 1;
    integrityWarnings.push(`candidate global failure: ${prob}`);
  }
  for (const prob of candManifest.problems ?? []) {
    if (seenCandProblems.has(prob)) continue;
    seenCandProblems.add(prob);
    summary.candidateProblems += 1;
    integrityWarnings.push(`candidate run failure: ${prob}`);
  }

  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    baseDir: baseRoot,
    candidateDir: candRoot,
    baseCapturedAt: baseManifest.capturedAt ?? null,
    candidateCapturedAt: candManifest.capturedAt ?? null,
    summary,
    integrityWarnings,
    rows: rows.map(({ baseFile, candFile, ...rest }) => ({
      ...rest,
      baseFile: baseFile && outDir ? relative(resolve(outDir), baseFile) : baseFile,
      candFile: candFile && outDir ? relative(resolve(outDir), candFile) : candFile,
    })),
  };

  if (outDir) {
    const target = resolve(outDir);
    await mkdir(target, { recursive: true });
    await writeFile(join(target, "compare-manifest.json"), JSON.stringify(report, null, 2) + "\n");
    await writeFile(join(target, "compare.html"), renderCompareHtml(report, target));
  }
  return report;
}

export function renderCompareHtml(report) {
  const byItem = new Map();
  for (const row of report.rows) {
    if (!byItem.has(row.item)) byItem.set(row.item, []);
    byItem.get(row.item).push(row);
  }

  const itemSections = [...byItem.entries()]
    .map(([item, rows]) => {
      const cards = rows
        .map((row) => {
          const badges = [];
          if (row.status === "missing" || row.status === "missing_base") badges.push('<span class="badge warn">missing</span>');
          else if (row.status === "added") badges.push('<span class="badge info">new</span>');
          else if (row.identicalBytes) badges.push('<span class="badge same">unchanged</span>');
          else badges.push('<span class="badge changed">visual shift</span>');
          if (row.contentChanged) badges.push('<span class="badge info">fixture text changed</span>');
          if (row.themeMismatch) badges.push('<span class="badge warn">theme fallback!</span>');
          if (row.candMeta?.problems?.length) badges.push(`<span class="badge warn">${row.candMeta.problems.length} hard fail</span>`);

          const widthHint = Number.parseInt(row.state, 10) === 390 ? "is-narrow" : "";
          const baseImg = row.baseFile
            ? `<img src="${esc(encodePathUrl(row.baseFile))}" alt="${esc(item)} baseline ${esc(row.theme)} ${esc(row.state)}" loading="lazy" />`
            : `<div class="empty">Not in baseline</div>`;
          const candImg = row.candFile
            ? `<img src="${esc(encodePathUrl(row.candFile))}" alt="${esc(item)} candidate ${esc(row.theme)} ${esc(row.state)}" loading="lazy" />`
            : `<div class="empty">Missing in candidate</div>`;
          const filterKind =
            row.status === "paired" && row.identicalBytes && !row.contentChanged && !row.themeMismatch && !row.candMeta?.problems?.length ? "unchanged" : "changed";

          return `<article class="pair" data-kind="${filterKind}">
            <header class="pair-head">
              <strong>${esc(row.theme)} · ${esc(row.state)}</strong>
              <span class="badges">${badges.join("")}</span>
            </header>
            <div class="cols ${widthHint}">
              <figure><figcaption>Before (baseline)</figcaption>${baseImg}</figure>
              <figure><figcaption>After (candidate)</figcaption>${candImg}</figure>
            </div>
          </article>`;
        })
        .join("\n");
      return `<section class="item-group" id="item-${esc(item)}"><h2>${esc(item)}</h2>${cards}</section>`;
    })
    .join("\n");

  const warningsHtml = report.integrityWarnings.length
    ? `<aside class="warnings"><strong>Integrity warnings (${report.integrityWarnings.length}):</strong><ul>${report.integrityWarnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></aside>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Astro Blocks Before | After Visual Comparison</title>
<style>
  :root { --bg:#f5f4ef; --card:#fff; --ink:#171b21; --muted:#5a626d; --rule:#dcd7cc; }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; background:var(--bg); color:var(--ink); }
  .wrap { max-width:1440px; margin:0 auto; padding:20px 18px 64px; }
  header.top { border-bottom:2px solid var(--ink); padding-bottom:14px; margin-bottom:18px; }
  h1 { margin:0 0 6px; font-size:1.5rem; }
  .meta { color:var(--muted); margin:0 0 12px; font-size:0.9rem; }
  .stats { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
  .stat { background:var(--card); border:1px solid var(--rule); border-radius:6px; padding:6px 10px; font-size:0.82rem; }
  .controls { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  .controls button { border:1px solid var(--ink); background:var(--card); color:var(--ink); padding:6px 12px; border-radius:6px; cursor:pointer; font-weight:600; min-height:36px; }
  .controls button.active { background:var(--ink); color:#fff; }
  .warnings { background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:12px 14px; border-radius:8px; margin-bottom:18px; }
  .warnings ul { margin:6px 0 0; padding-left:20px; }
  .item-group { margin:24px 0; }
  .item-group h2 { margin:0 0 10px; font-size:1.15rem; border-bottom:1px solid var(--rule); padding-bottom:4px; }
  .pair { background:var(--card); border:1px solid var(--rule); border-radius:8px; padding:12px; margin-bottom:14px; }
  .pair.hidden { display:none; }
  .pair-head { display:flex; justify-content:space-between; gap:10px; align-items:center; margin-bottom:10px; flex-wrap:wrap; }
  .badges { display:flex; gap:6px; flex-wrap:wrap; }
  .badge { font-size:0.74rem; font-weight:600; padding:2px 7px; border-radius:4px; }
  .badge.same { background:#f1f0ec; color:var(--muted); }
  .badge.changed { background:#fef3c7; color:#92400e; }
  .badge.info { background:#e0f2fe; color:#075985; }
  .badge.warn { background:#fee2e2; color:#991b1b; }
  .cols { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; align-items:start; }
  .cols.is-narrow { max-width:840px; }
  @media (max-width: 720px) { .cols { grid-template-columns:1fr; } }
  figure { margin:0; }
  figcaption { font-size:0.78rem; color:var(--muted); margin-bottom:4px; font-weight:600; }
  figure img { display:block; width:100%; height:auto; border:1px solid var(--rule); background:#fff; }
  .empty { padding:24px; border:1px dashed var(--rule); color:var(--muted); text-align:center; border-radius:6px; }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <h1>Astro Blocks — Before | After Visual Review</h1>
    <p class="meta">Human taste review surface (<code>keep</code> / <code>polish</code> / <code>redesign</code> / <code>hold</code>). Visual shifts are informational, never an automated pixel-diff failure.</p>
    <div class="stats">
      <span class="stat"><strong>${report.summary.total}</strong> cells</span>
      <span class="stat"><strong>${report.summary.changed}</strong> visual shifts</span>
      <span class="stat"><strong>${report.summary.identical}</strong> byte-identical</span>
      <span class="stat"><strong>${report.summary.added}</strong> new</span>
      <span class="stat"><strong>${report.summary.missing}</strong> missing</span>
      <span class="stat"><strong>${report.summary.themeMismatches}</strong> theme mismatches</span>
    </div>
    <div class="controls">
      <button id="f-changed" class="active" data-filter="changed">Show changed / warnings only</button>
      <button id="f-all" data-filter="all">Show all cells</button>
    </div>
  </header>
  ${warningsHtml}
  ${itemSections}
</div>
<script>
  function applyFilter(mode) {
    document.querySelectorAll(".pair").forEach((el) => {
      el.classList.toggle("hidden", mode === "changed" && el.dataset.kind === "unchanged");
    });
    document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b.dataset.filter === mode));
  }
  document.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => applyFilter(b.dataset.filter)));
  applyFilter(${report.summary.changed + report.summary.added + report.summary.missing + report.summary.themeMismatches > 0 ? '"changed"' : '"all"'});
</script>
</body>
</html>`;
}
