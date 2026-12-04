import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { galleryMediaUrls as mapping, readGalleryMedia, syncGalleryMedia } from "./gallery-media.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const route = "src/pages/canvas/service-grammar/[direction].astro";
const jpeg = (n) => Buffer.from([255, 216, 255, n]);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const hostedUrl = (n) => "/_emdash/api/media/file/" + String(n).padStart(26, "0") + ".jpg";
const manifest = (bytes = jpeg(1), overrides = {}) => ({
  path: "/gallery/plate.jpg",
  sha256: hash(bytes),
  contentType: "image/jpeg",
  alt: "Plums on branches",
  license: "CC0",
  provenance: "https://www.clevelandart.org/art/1955.310",
  credit: "Cleveland Museum of Art",
  approvedUse: "public-gallery",
  ...overrides,
});

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), "gallery-media-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "public/gallery"), { recursive: true });
  const setManifest = (assets) => writeFile(join(dir, "gallery-media.json"), JSON.stringify({ assets }));
  const asset = (filename, bytes) => writeFile(join(dir, "public/gallery", filename), bytes);
  const prepare = async (bytes = jpeg(1), entry = manifest(bytes)) => {
    await asset(entry.path.split("/").at(-1), bytes);
    await setManifest([entry]);
  };
  return { dir, setManifest, asset, prepare };
}

async function cli(t) {
  const ws = await workspace(t);
  const files = ["AGENTS.md", "DESIGN.md", "scripts/gallery-sync.mjs", "scripts/gallery-media.mjs", "hosted", "src"];
  await Promise.all(files.map((path) => cp(join(repo, path), join(ws.dir, path), { recursive: true })));
  // Use the real gallery sources while exercising just the routing, media and edit paths. Registry has its own tests.
  await writeFile(join(ws.dir, "src/data/catalog.json"), JSON.stringify({ version: "fixture", items: [] }));
  await ws.setManifest([]);
  const drafts = new Map();
  const libraries = new Map();
  const calls = [];
  let nextFileId = 0;
  let nextMediaId = 0;
  let failNextEdit = false;

  function dispatch(name, args) {
    const { siteId, change, request, paths } = args;
    calls.push({ name, args });
    if (!drafts.has(siteId)) drafts.set(siteId, new Map());
    const draft = drafts.get(siteId);
    if (!libraries.has(siteId)) libraries.set(siteId, new Map());
    const media = libraries.get(siteId);
    if (name === "inspect_site") {
      if (args.releases) return { releases: { activeReleaseId: null, publicUrl: null, activationPending: true, publisher: "unavailable" } };
      const files = paths ? paths.flatMap((path) => draft.has(path) ? [draft.get(path)] : []) : [...draft.values()];
      const bytes = [...draft.values()].reduce((total, file) => total + Buffer.byteLength(file.content), 0);
      return { files, hasMore: false, sourceBudget: { bytes, limitBytes: 10 * 1024 * 1024, limitFiles: 1000 } };
    }
    if (name === "media_site") {
      if (request.action === "list") return { items: [...media.values()], nextCursor: null };
      assert.equal(request.action, "upload");
      assert.equal(request.approvedForPublicUse, true);
      const digest = hash(Buffer.from(request.base64, "base64"));
      const existing = media.get(digest);
      if (existing) return { item: existing, deduplicated: true };
      const { contentType, alt, license, provenance } = request;
      const id = ++nextMediaId;
      const item = { id: String(id), url: hostedUrl(id), contentType, alt, license, provenance };
      media.set(digest, item);
      return { item, deduplicated: false };
    }
    if (name === "edit_site") {
      assert.equal(change.type, "files");
      if (failNextEdit) {
        failNextEdit = false;
        return { error: "revision_conflict" };
      }
      const saved = change.files.map(({ path, content, expectedRevision, expectedFileId }) => {
        const current = draft.get(path);
        assert.equal(expectedRevision, current?.revision ?? 0);
        assert.equal(expectedFileId, current?.fileId);
        const file = { path, content, revision: expectedRevision + 1, fileId: current?.fileId ?? String(++nextFileId) };
        draft.set(path, file);
        return file;
      });
      return { files: saved };
    }
    if (name === "check_site") return { status: "complete" };
    throw new Error("Unexpected tool " + name);
  }

  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { id, params } = JSON.parse(Buffer.concat(chunks).toString());
      const data = dispatch(params.name, params.arguments);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id, result: { content: [], structuredContent: data, isError: Boolean(data.error) } }));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  async function run({ site = "test", flags = [], entry = "scripts/gallery-sync.mjs" } = {}) {
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [
        entry, "sync", "--mcp", "http://127.0.0.1:" + server.address().port, "--site", site, ...flags,
      ], { cwd: ws.dir, env: { ...process.env, SITEBOULDER_ACCESS_TOKEN: "test-token" }, stdio: ["ignore", "pipe", "pipe"] });
      let output = "";
      child.stdout.on("data", (data) => { output += data; });
      child.stderr.on("data", (data) => { output += data; });
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, output }));
    });
    return result;
  }
  return { ...ws, run, calls, drafts, libraries, failEdit: () => { failNextEdit = true; } };
}

const approval = { flags: ["--approve-media"] };
const expectSuccess = (result) => assert.equal(result.code, 0, result.output);
const unexpectedMedia = (calls) => calls.some(({ name, args }) => name === "media_site" || args.releases);

test("fresh approved sync sends both the nested canvas and its mapping; changes and retries deduplicate by bytes", async (t) => {
  const { prepare, run, drafts, libraries, calls, failEdit } = await cli(t);
  await prepare();
  failEdit();
  const interrupted = await run(approval);
  assert.notEqual(interrupted.code, 0);
  assert.match(interrupted.output, /revision_conflict/);
  assert.equal(libraries.get("test").size, 1);

  const retry = await run(approval);
  expectSuccess(retry);
  assert.match(retry.output, /reused/);
  const draft = drafts.get("test");
  assert.match(draft.get(route).content, /gallery-media-urls\.json/);
  const first = draft.get(mapping);
  assert.deepEqual(JSON.parse(first.content).urls, { "/gallery/plate.jpg": hostedUrl(1) });

  calls.length = 0;
  expectSuccess(await run(approval));
  assert.equal(calls.filter(({ name }) => name === "edit_site").length, 0);
  assert.equal(libraries.get("test").size, 1);

  await prepare(jpeg(2));
  expectSuccess(await run(approval));
  const changed = draft.get(mapping);
  assert.equal(changed.revision, first.revision + 1);
  assert.deepEqual(JSON.parse(changed.content).urls, { "/gallery/plate.jpg": hostedUrl(2) });
  assert.equal(libraries.get("test").size, 2);
  expectSuccess(await run({ ...approval, site: "other" }));
  assert.deepEqual(JSON.parse(drafts.get("other").get(mapping).content).urls, { "/gallery/plate.jpg": hostedUrl(3) });
});

test("even a preview fixture cannot upload without public-use approval", async (t) => {
  const { prepare, run, calls } = await cli(t);
  await prepare(jpeg(1), manifest(jpeg(1), { approvedUse: "private-preview" }));
  for (const flags of [approval.flags, ["--dry-run"]]) {
    const refused = await run({ flags });
    assert.notEqual(refused.code, 0);
    assert.match(refused.output, /explicit approval for public use/);
    assert.deepEqual(calls, []);
  }
});

test("media can only be resolved from a byte-bound upload receipt, even with a matching attribution record", async (t) => {
  const { prepare, run, calls, drafts, libraries } = await cli(t);
  const fixture = manifest();
  await prepare();
  libraries.set("test", new Map([[hash(jpeg(9)), {
    id: "99", url: hostedUrl(99), alt: fixture.alt, license: fixture.license, contentType: fixture.contentType,
    provenance: fixture.provenance + "; Astro Blocks SHA-256 " + fixture.sha256,
  }]]));
  expectSuccess(await run(approval));
  assert.deepEqual(calls.filter(({ name }) => name === "media_site").map(({ args }) => args.request.action), ["upload"]);
  assert.deepEqual(JSON.parse(drafts.get("test").get(mapping).content).urls, { "/gallery/plate.jpg": hostedUrl(1) });
  assert.equal(libraries.get("test").size, 2);
});

test("ordinary sync installs an empty resolver on a fresh draft and preserves an existing populated mapping", async (t) => {
  const { prepare, setManifest, run, drafts, calls } = await cli(t);
  expectSuccess(await run());
  assert.ok(drafts.get("test").has(route));
  assert.deepEqual(JSON.parse(drafts.get("test").get(mapping).content).urls, {});
  assert.equal(unexpectedMedia(calls), false);
  await prepare();
  expectSuccess(await run(approval));
  const existing = drafts.get("test").get(mapping);
  await setManifest([]);
  calls.length = 0;
  expectSuccess(await run());
  assert.equal(drafts.get("test").get(mapping), existing);
  assert.equal(unexpectedMedia(calls), false);
  assert.equal(calls.filter(({ name }) => name === "edit_site").length, 0);
});

test("a valid-looking same-site hand edit is detected before media or draft writes", async (t) => {
  const { prepare, run, drafts, calls } = await cli(t);
  await prepare();
  expectSuccess(await run(approval));
  const edited = drafts.get("test").get(mapping);
  const original = JSON.parse(edited.content);
  const urls = { "/gallery/plate.jpg": hostedUrl(77) };
  const rewritten = { ...original, urls };
  const checksum = hash(JSON.stringify({ revision: rewritten.revision, urls }));
  for (const altered of [rewritten, { ...rewritten, sha256: checksum }]) {
    edited.content = JSON.stringify(altered, null, 2) + "\n";
    if (altered !== rewritten) edited.revision++;
    calls.length = 0;
    const refused = await run(approval);
    assert.notEqual(refused.code, 0);
    assert.match(refused.output, /gallery-media-urls\.json.*merge it by hand/);
    assert.deepEqual(JSON.parse(edited.content).urls, urls);
    assert.ok(calls.every(({ name }) => name === "inspect_site"));
  }
});

test("missing approval and dry-run cannot warm CMS or record release observations", async (t) => {
  const { prepare, run, calls, drafts } = await cli(t);
  await prepare();
  const refused = await run();
  assert.notEqual(refused.code, 0);
  assert.match(refused.output, /--approve-media/);
  assert.deepEqual(calls, []);
  expectSuccess(await run({ flags: ["--dry-run", "--approve-media"] }));
  assert.ok(calls.length > 0);
  assert.ok(calls.every(({ name, args }) => name === "inspect_site" && !args.releases));
  assert.equal(drafts.get("test").size, 0);
});

test("preflight rejects an escaping symlink, an oversized file, and a high-bit WebP marker", async (t) => {
  const { dir, setManifest, asset } = await workspace(t);
  await writeFile(join(dir, "outside.jpg"), jpeg(1));
  await symlink(join(dir, "outside.jpg"), join(dir, "public/gallery/plate.jpg"));
  await setManifest([manifest()]);
  await assert.rejects(readGalleryMedia(dir), { code: "ELOOP" });

  const oversized = Buffer.alloc(2 * 1024 * 1024 + 1);
  await asset("big.jpg", oversized);
  await setManifest([manifest(oversized, { path: "/gallery/big.jpg" })]);
  await assert.rejects(readGalleryMedia(dir), /at most 2 MiB/);

  const webp = Buffer.from([82, 73, 70, 70, 0, 0, 0, 0, 215, 69, 66, 80]);
  await asset("bad.webp", webp);
  await setManifest([manifest(webp, { path: "/gallery/bad.webp", contentType: "image/webp" })]);
  await assert.rejects(readGalleryMedia(dir), /declared digest or MIME/);
});

test("a later invalid fixture stops the CLI before any upload or draft write", async (t) => {
  const { prepare, asset, setManifest, run, calls } = await cli(t);
  await prepare();
  await asset("another.jpg", jpeg(2));
  await setManifest([manifest(), manifest(jpeg(3), { path: "/gallery/another.jpg" })]);
  const refused = await run(approval);
  assert.notEqual(refused.code, 0);
  assert.match(refused.output, /another\.jpg does not match its declared digest/);
  assert.deepEqual(calls, []);
});

test("a duplicate whose stored approval is absent or different cannot feed a mapping", async (t) => {
  const { dir, prepare } = await workspace(t);
  await prepare();
  const fixtures = await readGalleryMedia(dir);
  await assert.rejects(syncGalleryMedia(async () => ({ error: "media_duplicate_unapproved" }), "site", fixtures, true), /media_duplicate_unapproved/);
  await assert.rejects(syncGalleryMedia(async () => ({ deduplicated: true, item: {
    id: "1", url: hostedUrl(1), alt: "Different alt", contentType: fixtures[0].contentType,
    license: fixtures[0].license, provenance: fixtures[0].provenance,
  } }), "site", fixtures, true), /different approval metadata/);
});

test("CLI dispatch works through a symlink", async (t) => {
  const { dir, run, drafts } = await cli(t);
  const link = join(dir, "bin/sync.mjs");
  await mkdir(dirname(link));
  await symlink("../scripts/gallery-sync.mjs", link);
  expectSuccess(await run({ entry: link }));
  assert.ok(drafts.get("test").has(mapping));
});
