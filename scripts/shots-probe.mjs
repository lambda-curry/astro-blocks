// Proves the display-text and image checks in screenshots.mjs against shots-probe.html, where every case says which
// problem the checks must report on it, that they must stay silent, or that they must list it as not judged, in a
// full-page and in a viewport capture. Silence only counts once the checker has recorded inspecting that case and exited
// with the status its findings call for.
// Usage: node scripts/shots-probe.mjs [--checker scripts/screenshots.mjs] [--self-test]
//   --self-test       run the probe against simulated checkers that must fail it (findings only, a crash, missing
//                     records, killed by a signal) and one that must pass, to prove the probe can tell them apart.
//   --legacy-checker  compare a checker that predates --trace: answers are read without completion records, so its
//                     silence is unverified and marked so. Never use it to accept a checker.
// Exits 1 when any answer is wrong.
import { execFile } from "node:child_process";
import { readFile, mkdtemp, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const at = args.indexOf("--checker");
const legacy = args.includes("--legacy-checker");
const html = await readFile(new URL("./shots-probe.html", import.meta.url), "utf8");
const cases = [...html.matchAll(/<template id="([\w-]+)" data-expect="([^"]+)">/g)].map(([, id, expect]) => {
  const modes = Object.fromEntries(expect.split(" ").map((part) => (part.includes(":") ? part.split(":") : null)).filter(Boolean));
  return { id, full: modes.full ?? expect, viewport: modes.viewport ?? expect };
});
const problemKinds = new Set(["touch", "clip", "image"]);
const kind = (finding) =>
  finding.startsWith("display text lines touch") ? "touch" : finding.startsWith("display text clipped") ? "clip" : finding.startsWith("image did not decode") ? "image" : finding.startsWith("not judged") ? "unjudged" : "other";

// The page itself, and a 404 for every image it breaks on purpose.
const server = createServer((request, response) => {
  if (request.url.startsWith("/shots-probe.html")) response.writeHead(200, { "content-type": "text/html" }).end(html);
  else response.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const out = await mkdtemp(join(tmpdir(), "shots-probe-"));

const probe = async (checker) => {
  const rows = [];
  for (const mode of ["full", "viewport"]) {
    const paths = cases.map(({ id }) => `/shots-probe.html?case=${id}`).join(",");
    const { code, output } = await new Promise((resolve) =>
      execFile(
        process.execPath,
        [checker, "--base", base, "--paths", paths, "--widths", "390", "--trace", "--out", join(out, mode), ...(mode === "viewport" ? ["--viewport"] : [])],
        { maxBuffer: 1 << 24, env: { ...process.env, PROBE_CASES: JSON.stringify(cases) } },
        // Only a normal exit counts: a checker killed by a signal, or one that never exited cleanly, fails the probe.
        (error, stdout, stderr) =>
          resolve({ code: !error ? 0 : error.signal ? `killed by ${error.signal}` : typeof error.code === "number" ? error.code : `abnormal exit (${error.code})`, output: `${stdout}\n${stderr}` }),
      ),
    );
    const found = new Map(cases.map(({ id }) => [id, { findings: [], inspected: false }]));
    for (const line of output.split("\n")) {
      const match = line.match(/^\/shots-probe\.html\?case=([\w-]+) \S+ \d+: (.*)$/);
      const entry = match && found.get(match[1]);
      if (!entry) continue;
      if (match[2].startsWith("inspected ")) entry.inspected = true;
      else entry.findings.push(match[2]);
    }
    // The checker exits 1 when it reports a problem and 0 when it doesn't; anything else, or a missing record, is a failure.
    const expectedCode = cases.some((entry) => problemKinds.has(entry[mode])) ? 1 : 0;
    rows.push({ id: "(exit status)", mode, expect: `${expectedCode}`, got: `${code}`, ok: code === expectedCode, detail: code === expectedCode ? "" : output.trim().split("\n").slice(-3).join(" | ") });
    for (const entry of cases) {
      const { findings, inspected } = found.get(entry.id);
      const answer = [...new Set(findings.map(kind))].sort().join("+") || "silent";
      const got = inspected ? answer : legacy ? `${answer} (unrecorded)` : "no record";
      rows.push({ id: entry.id, mode, expect: entry[mode], got, ok: got.replace(" (unrecorded)", "") === entry[mode], detail: findings.join(" | ") });
    }
  }
  return rows;
};
const print = (rows) => {
  const width = Math.max(...rows.map(({ id }) => id.length));
  for (const row of rows) console.log(`${row.ok ? "PASS" : "FAIL"}  ${row.id.padEnd(width)}  ${row.mode.padEnd(8)}  expect ${row.expect.padEnd(8)}  got ${row.got}${row.detail ? `  (${row.detail})` : ""}`);
};

if (args.includes("--self-test")) {
  // Simulated checkers read the cases from PROBE_CASES and answer from the expectations, wrongly or exactly.
  const simulate = (behavior) => `
    const cases = JSON.parse(process.env.PROBE_CASES);
    const mode = process.argv.includes("--viewport") ? "viewport" : "full";
    const answers = { touch: "display text lines touch: x", clip: "display text clipped: x", image: "image did not decode: x", unjudged: "not judged: x" };
    const behavior = ${JSON.stringify(behavior)};
    let problems = 0;
    cases.forEach((entry, index) => {
      const label = "/shots-probe.html?case=" + entry.id + " default 390";
      if (behavior === "crash" && index === Math.floor(cases.length / 2)) process.exit(1);
      const answer = answers[entry[mode]];
      if (answer && (behavior !== "findings-only" || entry[mode] !== "unjudged")) console.log(label + ": " + answer);
      if (answer && entry[mode] !== "unjudged") problems += 1;
      if (behavior === "exact" || behavior === "crash" || behavior === "killed") console.log(label + ": inspected 1 display texts, 0 images, 0 not judged");
    });
    if (behavior === "killed") process.kill(process.pid, "SIGTERM");
    process.exit(behavior === "findings-only" ? 2 : problems ? 1 : 0);
  `;
  const scenarios = [
    { behavior: "findings-only", note: "reports only the expected positives, records nothing, exits 2", mustPass: false },
    { behavior: "no-records", note: "reports every expected finding and exits 1, but records no inspection", mustPass: false },
    { behavior: "crash", note: "records half the cases, then exits 1 without the rest", mustPass: false },
    { behavior: "killed", note: "reports and records every case, then is killed by SIGTERM before exiting", mustPass: false },
    { behavior: "exact", note: "reports every expected finding, records every case, exits 1", mustPass: true },
  ];
  let wrong = 0;
  for (const { behavior, note, mustPass } of scenarios) {
    const checker = join(out, `simulated-${behavior}.mjs`);
    await writeFile(checker, simulate(behavior));
    const rows = await probe(checker);
    const passed = rows.every(({ ok }) => ok);
    const right = passed === mustPass;
    if (!right) wrong += 1;
    console.log(`${right ? "PASS" : "FAIL"}  self-test ${behavior}: ${note}; probe ${passed ? "passed" : `failed ${rows.filter(({ ok }) => !ok).length} answers`}, must ${mustPass ? "pass" : "fail"}`);
  }
  console.log(`${scenarios.length - wrong}/${scenarios.length} self-test scenarios judged correctly`);
  if (wrong) process.exitCode = 1;
} else {
  const rows = await probe(at === -1 ? fileURLToPath(new URL("./screenshots.mjs", import.meta.url)) : args[at + 1]);
  print(rows);
  const failed = rows.filter(({ ok }) => !ok).length;
  console.log(`${rows.length - failed}/${rows.length} probe answers correct${legacy ? " (legacy checker: silence unverified, not an acceptance)" : ""}`);
  if (failed) process.exitCode = 1;
}
server.close();
