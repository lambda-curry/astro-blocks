// Proves the display-text and image checks in screenshots.mjs against shots-probe.html, where every case says which
// problem the checks must report on it, or that they must stay silent, in a full-page and in a viewport capture.
// Usage: node scripts/shots-probe.mjs [--checker scripts/screenshots.mjs]. Exits 1 when any case gets the wrong answer.
import { execFile } from "node:child_process";
import { readFile, mkdtemp } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const at = args.indexOf("--checker");
const checker = at === -1 ? fileURLToPath(new URL("./screenshots.mjs", import.meta.url)) : args[at + 1];
const html = await readFile(new URL("./shots-probe.html", import.meta.url), "utf8");
const cases = [...html.matchAll(/<template id="([\w-]+)" data-expect="([^"]+)">/g)].map(([, id, expect]) => {
  const modes = Object.fromEntries(expect.split(" ").map((part) => (part.includes(":") ? part.split(":") : null)).filter(Boolean));
  return { id, full: modes.full ?? expect, viewport: modes.viewport ?? expect };
});

// The page itself, and a 404 for every image it breaks on purpose.
const server = createServer((request, response) => {
  if (request.url.startsWith("/shots-probe.html")) response.writeHead(200, { "content-type": "text/html" }).end(html);
  else response.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const out = await mkdtemp(join(tmpdir(), "shots-probe-"));
const kind = (problem) => (problem.startsWith("display text lines touch") ? "touch" : problem.startsWith("display text clipped") ? "clip" : problem.startsWith("image did not decode") ? "image" : "other");

const rows = [];
for (const mode of ["full", "viewport"]) {
  const paths = cases.map(({ id }) => `/shots-probe.html?case=${id}`).join(",");
  const output = await new Promise((resolve) =>
    execFile(process.execPath, [checker, "--base", base, "--paths", paths, "--widths", "390", "--out", join(out, mode), ...(mode === "viewport" ? ["--viewport"] : [])], { maxBuffer: 1 << 24 }, (_error, stdout, stderr) => resolve(`${stdout}\n${stderr}`)),
  );
  const found = new Map(cases.map(({ id }) => [id, []]));
  for (const line of output.split("\n")) {
    const match = line.match(/^\/shots-probe\.html\?case=([\w-]+) \S+ \d+: (.*)$/);
    if (match) found.get(match[1])?.push(match[2]);
  }
  for (const entry of cases) {
    const problems = found.get(entry.id);
    const got = [...new Set(problems.map(kind))].sort().join("+") || "silent";
    rows.push({ id: entry.id, mode, expect: entry[mode], got, ok: got === entry[mode], detail: problems.join(" | ") });
  }
}
server.close();

const width = Math.max(...rows.map(({ id }) => id.length));
for (const row of rows) console.log(`${row.ok ? "PASS" : "FAIL"}  ${row.id.padEnd(width)}  ${row.mode.padEnd(8)}  expect ${row.expect.padEnd(6)}  got ${row.got}${row.detail ? `  (${row.detail})` : ""}`);
const failed = rows.filter(({ ok }) => !ok).length;
console.log(`${rows.length - failed}/${rows.length} probe answers correct`);
if (failed) process.exitCode = 1;
