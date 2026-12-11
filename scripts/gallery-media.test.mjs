import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, link, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { galleryMediaUrls as mapping, openGalleryMediaReader, readGalleryMedia, syncGalleryMedia } from "./gallery-media.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const route = "src/pages/canvas/service-grammar/[direction].astro";
import { validRaster } from "./gallery-raster.mjs";
const jpegPixel = Buffer.from("/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAADAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABv/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKIA4Zv/2Q==", "base64");
const jpeg = (n) => Buffer.concat([jpegPixel.subarray(0, 2), Buffer.from([255, 254, 0, 3, n]), jpegPixel.subarray(2)]);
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
  const files = ["AGENTS.md", "DESIGN.md", "scripts/gallery-sync.mjs", "scripts/gallery-media.mjs", "scripts/gallery-raster.mjs", "hosted", "src"];
  await Promise.all(files.map((path) => cp(join(repo, path), join(ws.dir, path), { recursive: true })));
  // Use the real gallery sources while exercising just the routing, media and edit paths. Registry has its own tests.
  await writeFile(join(ws.dir, "src/data/catalog.json"), JSON.stringify({ version: "fixture", items: [] }));
  await ws.setManifest([]);
  const drafts = new Map();
  const libraries = new Map();
  const objects = new Map();
  const calls = [];
  let nextFileId = 0;
  let nextMediaId = 0;
  let failNextEdit = false;
  let onRegistryAdd;

  function dispatch(name, args) {
    const { siteId, change, request, paths } = args;
    calls.push({ name, args });
    if (!drafts.has(siteId)) drafts.set(siteId, new Map());
    const draft = drafts.get(siteId);
    if (!libraries.has(siteId)) libraries.set(siteId, new Map());
    const media = libraries.get(siteId);
    if (name === "inspect_site") {
      if (args.releases) return { site: { id: siteId }, releases: {
        activeReleaseId: "published", publicUrl: "http://127.0.0.1:" + server.address().port, activationPending: false,
      } };
      const files = paths ? paths.flatMap((path) => draft.has(path) ? [draft.get(path)] : []) : [...draft.values()];
      const bytes = [...draft.values()].reduce((total, file) => total + Buffer.byteLength(file.content), 0);
      return { files, hasMore: false, sourceBudget: { bytes, limitBytes: 10 * 1024 * 1024, limitFiles: 1000 } };
    }
    if (name === "media_site") {
      if (request.action === "list") return { items: [...media.values()], nextCursor: null };
      assert.equal(request.action, "upload");
      assert.equal(request.approvedForPublicUse, true);
      const bytes = Buffer.from(request.base64, "base64");
      const digest = hash(bytes);
      const existing = media.get(digest);
      if (existing) return { item: existing, deduplicated: true };
      const { contentType, alt, license, provenance } = request;
      const id = ++nextMediaId;
      const item = { id: String(id), url: hostedUrl(id), contentType, alt, license, provenance };
      media.set(digest, item);
      objects.set(item.url, bytes);
      return { item, deduplicated: false };
    }
    if (name === "registry_add") {
      onRegistryAdd?.();
      return { status: "identical", files: [] };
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
      if (req.method === "GET") {
        const path = new URL(req.url, "http://localhost").pathname;
        calls.push({ name: "media_get", args: {} });
        assert.equal(req.headers.authorization, undefined);
        assert.equal(req.headers.cookie, undefined);
        const bytes = objects.get(path);
        res.writeHead(bytes ? 200 : 404, { "Content-Type": "image/jpeg" }).end(bytes);
        return;
      }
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

  const config = join(ws.dir, "config");
  async function run({ site = "test", flags = [], entry = "scripts/gallery-sync.mjs" } = {}) {
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [
        entry, "sync", "--mcp", "http://127.0.0.1:" + server.address().port, "--site", site, ...flags,
      ], { cwd: ws.dir, env: { ...process.env, SITEBOULDER_ACCESS_TOKEN: "test-token", ASTRO_BLOCKS_CONFIG_DIR: config }, stdio: ["ignore", "pipe", "pipe"] });
      let output = "";
      child.stdout.on("data", (data) => { output += data; });
      child.stderr.on("data", (data) => { output += data; });
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, output }));
    });
    return result;
  }
  return {
    ...ws, run, calls, drafts, libraries, objects, config,
    failEdit: () => { failNextEdit = true; },
    onRegistry: (callback) => { onRegistryAdd = callback; },
  };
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

test("an editor-authored map is preserved until explicit reconciliation prints the diff", async (t) => {
  const { prepare, run, drafts, calls, config } = await cli(t);
  await prepare();
  expectSuccess(await run(approval));
  const draft = drafts.get("test");
  const original = draft.get(mapping);
  const urls = { "/gallery/plate.jpg": hostedUrl(77) };
  const generated = { revision: original.revision + 1, urls };
  const content = JSON.stringify({ generatedBy: "astro-blocks/gallery-sync", ...generated, sha256: hash(JSON.stringify(generated)) }, null, 2) + "\n";
  draft.set(mapping, { ...original, revision: generated.revision, content });
  calls.length = 0;
  const refused = await run(approval);
  assert.notEqual(refused.code, 0);
  assert.match(refused.output, /last local sync record.*--reconcile-media-map/);
  assert.equal(draft.get(mapping).content, content);
  assert.ok(calls.every(({ name, args }) => name === "inspect_site" && !args.releases));
  const reconciled = await run({ flags: [...approval.flags, "--reconcile-media-map"] });
  expectSuccess(reconciled);
  assert.ok(reconciled.output.includes(hostedUrl(77) + " -> " + hostedUrl(1)));
  assert.ok(reconciled.output.indexOf("Reconciling") < reconciled.output.indexOf("edit_site:"));
  assert.deepEqual(JSON.parse(draft.get(mapping).content).urls, { "/gallery/plate.jpg": hostedUrl(1) });

  const records = await readdir(config);
  assert.equal(records.length, 1);
  await rm(join(config, records[0]));
  const missingRecord = await run(approval);
  assert.notEqual(missingRecord.code, 0);
  assert.match(missingRecord.output, /has no record/);
  expectSuccess(await run({ flags: [...approval.flags, "--reconcile-media-map"] }));
});

test("stale storage bytes under a reused media URL do not reach a draft edit", async (t) => {
  const { prepare, run, objects, drafts, calls } = await cli(t);
  await prepare();
  expectSuccess(await run(approval));
  const saved = drafts.get("test").get(mapping);
  objects.set(hostedUrl(1), jpeg(9));
  calls.length = 0;
  const result = await run(approval);
  assert.notEqual(result.code, 0);
  assert.match(result.output, /Served bytes.*do not match.*approved SHA-256/);
  assert.equal(drafts.get("test").get(mapping), saved);
  assert.ok(calls.some(({ name }) => name === "media_get"));
  assert.ok(!calls.some(({ name }) => name === "edit_site"));
});

test("media replaced during registry installation is rejected before any gallery edit", async (t) => {
  const { dir, prepare, run, objects, drafts, calls, onRegistry } = await cli(t);
  await prepare();
  await writeFile(join(dir, "src/data/catalog.json"), JSON.stringify({
    version: "fixture",
    items: [{ name: "fixture", usage: "Test", files: [{ target: "src/components/blocks/Fixture.astro", bytes: 8 }] }],
  }));
  onRegistry(() => objects.set(hostedUrl(1), jpeg(9)));
  const refused = await run(approval);
  assert.notEqual(refused.code, 0);
  assert.match(refused.output, /Served bytes.*do not match.*approved SHA-256/);
  assert.deepEqual(calls.map(({ name }) => name).filter((name) => ["media_get", "registry_add", "edit_site"].includes(name)),
    ["media_get", "registry_add", "media_get"]);
  assert.equal(drafts.get("test").has(mapping), false);
});

test("registry swaps abort approved syncs with an unchanged owned resolver, with or without other edits", async (t) => {
  const { dir, prepare, run, objects, drafts, calls, onRegistry } = await cli(t);
  await writeFile(join(dir, "src/data/catalog.json"), JSON.stringify({
    version: "fixture",
    items: [{ name: "fixture", usage: "Test", files: [{ target: "src/components/blocks/Fixture.astro", bytes: 8 }] }],
  }));
  await prepare();
  expectSuccess(await run(approval));
  const draft = drafts.get("test");
  const saved = draft.get(mapping);
  const design = draft.get("DESIGN.md");
  onRegistry(() => objects.set(hostedUrl(1), jpeg(9)));
  for (const changeSource of [false, true]) {
    if (changeSource) await writeFile(join(dir, "DESIGN.md"), design.content + "\nA new gallery note.\n");
    objects.set(hostedUrl(1), jpeg(1));
    calls.length = 0;
    const refused = await run(approval);
    assert.notEqual(refused.code, 0);
    assert.match(refused.output, /Served bytes.*do not match.*approved SHA-256/);
    assert.deepEqual(calls.map(({ name }) => name).filter((name) => ["media_get", "registry_add", "edit_site", "check_site"].includes(name)),
      ["media_get", "registry_add", "media_get"]);
    assert.equal(draft.get(mapping), saved);
    assert.equal(draft.get("DESIGN.md"), design);
  }
});

test("reconciliation diffs valid entries alongside malformed entries and hides malformed values", async (t) => {
  const { prepare, run, drafts } = await cli(t);
  expectSuccess(await run());
  const draft = drafts.get("test");
  const existing = draft.get(mapping);
  const malformed = "untrusted-value-sentinel";
  draft.set(mapping, {
    ...existing,
    revision: existing.revision + 1,
    content: JSON.stringify({ urls: { "/gallery/retired.jpg": hostedUrl(77), "/gallery/bad.jpg": malformed } }),
  });
  await prepare();
  const result = await run({ flags: [...approval.flags, "--reconcile-media-map"] });
  expectSuccess(result);
  assert.ok(result.output.includes('/gallery/retired.jpg: ' + hostedUrl(77) + ' -> (removed)'));
  assert.ok(result.output.includes('/gallery/plate.jpg: (absent) -> ' + hostedUrl(1)));
  assert.ok(result.output.includes('Malformed entry "/gallery/bad.jpg"'));
  assert.ok(!result.output.includes(malformed));
});

test("preview credentials cannot be passed as an argument, staged inside the checkout, or sent as gallery SVG source", async (t) => {
  const { dir, run, calls } = await cli(t);
  const secret = "https://s123456781234-draft-stg.siteboulder.com/?access=sentinel.no.echo";
  const checkoutFile = join(dir, "preview.txt");
  const managedFile = join(dir, "public/gallery/preview.svg");
  await writeFile(checkoutFile, secret);
  await writeFile(managedFile, secret);
  const external = await mkdtemp(join(tmpdir(), "gallery-preview-secret-"));
  t.after(() => rm(external, { recursive: true, force: true }));
  const symlinkToCheckout = join(external, "aliased-preview.txt");
  const missingExternal = join(external, "missing-preview.txt");
  const linked = join(external, "linked-preview.txt");
  await symlink(checkoutFile, symlinkToCheckout);
  await link(checkoutFile, linked);
  for (const value of [secret, checkoutFile, managedFile, symlinkToCheckout, linked, missingExternal, external]) {
    const result = await run({ flags: ["--media-preview-file", value] });
    assert.notEqual(result.code, 0);
    assert.match(result.output, /regular private preview link file outside the Astro Blocks checkout/);
    assert.ok(!result.output.includes(value));
    assert.ok(!result.output.includes(secret));
    assert.deepEqual(calls, []);
  }

  await rm(managedFile);
  const externalFile = join(external, "preview.txt");
  await writeFile(externalFile, secret, { mode: 0o600 });
  await symlink(externalFile, join(dir, "public/gallery/alias.svg"));
  const alias = await run({ flags: ["--media-preview-file", externalFile] });
  assert.notEqual(alias.code, 0);
  assert.match(alias.output, /managed gallery source resolves to the private preview link file/);
  assert.ok(!alias.output.includes(externalFile));
  assert.ok(!alias.output.includes(secret));
  assert.deepEqual(calls, []);
});

test("an empty sync refuses to deploy a route over a malformed preserved resolver", async (t) => {
  const { run, drafts, calls } = await cli(t);
  expectSuccess(await run());
  const draft = drafts.get("test");
  const existing = draft.get(mapping);
  draft.set(mapping, { ...existing, content: '{"revision":1}', revision: existing.revision + 1 });
  draft.delete(route);
  calls.length = 0;
  const result = await run();
  assert.notEqual(result.code, 0);
  assert.match(result.output, /gallery-media-urls\.json is malformed/);
  assert.equal(draft.has(route), false);
  assert.ok(calls.every(({ name, args }) => name === "inspect_site" && !args.releases));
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
  expectSuccess(await run(approval));
  const dryExisting = await run({ flags: ["--dry-run"] });
  expectSuccess(dryExisting);
  assert.ok(dryExisting.output.includes("possible update (dry run) " + mapping));
  assert.match(dryExisting.output, /gallery files: \d+ possible writes/);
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
  await assert.rejects(readGalleryMedia(dir), /declared digest or valid raster format/);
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
  await assert.rejects(syncGalleryMedia(async () => ({ error: "media_duplicate_unapproved" }), "site", fixtures, true, async () => ""), /media_duplicate_unapproved/);
  await assert.rejects(syncGalleryMedia(async () => ({ deduplicated: true, item: {
    id: "1", url: hostedUrl(1), alt: "Different alt", contentType: fixtures[0].contentType,
    license: fixtures[0].license, provenance: fixtures[0].provenance,
  } }), "site", fixtures, true, async () => ""), /different approval metadata/);
});

test("CLI dispatch works through a symlink", async (t) => {
  const { dir, run, drafts } = await cli(t);
  const link = join(dir, "bin/sync.mjs");
  await mkdir(dirname(link));
  await symlink("../scripts/gallery-sync.mjs", link);
  expectSuccess(await run({ entry: link }));
  assert.ok(drafts.get("test").has(mapping));
});

test("real raster containers require bounded dimensions, declared chunk lengths and image data", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWM4Ux56pjyUAYUCAGdHCZH8HvDIAAAAAElFTkSuQmCC", "base64");
  const webp = Buffer.from("UklGRjgAAABXRUJQVlA4ICwAAADQAQCdASoCAAMAAUAmJaACdLoB+AADsAD+21H/8WcjEdnm/+cSx1O7mMAAAA==", "base64");
  const lossless = Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAkAAEAdQpC4UuoCBiOh/AAA=", "base64");
  const extended = Buffer.from("UklGRlwAAABXRUJQVlA4WAoAAAAQAAAAAgAAAQAAQUxQSAcAAAAAgICAgICAAFZQOCAuAAAA0AEAnQEqAwACAAFAJiWgAnS6AfgAA7AA/vUnX/7nA9nA9nA/jr/+bAgZofOgAA==", "base64");
  for (const [bytes, type] of [[jpegPixel, "image/jpeg"], [png, "image/png"], [webp, "image/webp"], [lossless, "image/webp"], [extended, "image/webp"]]) {
    assert.equal(validRaster(bytes, type), true);
    assert.equal(validRaster(bytes.subarray(0, bytes.length - 1), type), false);
  }
  assert.equal(validRaster(Buffer.from("524946460400000057454250", "hex"), "image/webp"), false);
  const pngTooWide = Buffer.from(png);
  pngTooWide.writeUInt32BE(8001, 16);
  assert.equal(validRaster(pngTooWide, "image/png"), false);
  assert.equal(validRaster(Buffer.concat([jpegPixel, Buffer.alloc(64 * 1024)]), "image/jpeg"), true);
  assert.equal(validRaster(Buffer.concat([jpegPixel, Buffer.alloc(64 * 1024 + 1)]), "image/jpeg"), false);
});

test("private byte verification redeems the existing grant on its exact draft origin and refuses redirects", async (t) => {
  const { dir } = await workspace(t);
  const previewFile = join(dir, "preview.txt");
  const siteId = "12345678-1234-4123-8123-123456789abc";
  const origin = "https://s123456781234-draft-stg.siteboulder.com";
  await writeFile(previewFile, origin + "/?access=fake.signed");
  const requested = [];
  let redirect = false;
  const get = async (url, init) => {
    requested.push({ url, init });
    if (url.searchParams.has("access")) {
      assert.equal(init.headers, undefined);
      return new Response(null, { status: 302, headers: { "Set-Cookie": "__Host-sbo-draft=fake.signed; Path=/; Secure" } });
    }
    assert.equal(url.origin, origin);
    assert.deepEqual(init.headers, { Cookie: "__Host-sbo-draft=fake.signed" });
    assert.equal(init.redirect, "manual");
    return redirect ? new Response(null, { status: 302, headers: { Location: "https://foreign.example/" } }) : new Response(jpeg(1));
  };
  const unusedTool = () => assert.fail("Private URL verification must not call the MCP release inspector");
  const options = { previewFile, mcpUrl: new URL("https://siteboulder.com/api/mcp") };
  const read = await openGalleryMediaReader(unusedTool, siteId, options, get);
  const fixture = { path: "/gallery/plate.jpg", contents: jpeg(1) };
  assert.equal(await read(hostedUrl(1), fixture), hash(fixture.contents));
  const sourceAlias = join(dir, "source.svg");
  await symlink(previewFile, sourceAlias);
  await assert.rejects(openGalleryMediaReader(unusedTool, siteId, { ...options, managedSources: [sourceAlias] }, get),
    /regular private preview link file outside the Astro Blocks checkout/);
  redirect = true;
  await assert.rejects(read(hostedUrl(1), fixture), /HTTP 302/);
  await writeFile(previewFile, "https://foreign.example/?access=fake.signed");
  await assert.rejects(openGalleryMediaReader(unusedTool, siteId, options, get), /signed Site Boulder draft link/);
  assert.equal(requested.length, 3);
});

test("BlockExample targets resolve every raster gallery photo through gallery-media-urls.json", async () => {
  const blockExample = await readFile(join(repo, "src/components/gallery/BlockExample.astro"), "utf8");
  const mediaManifest = JSON.parse(await readFile(join(repo, "gallery-media.json"), "utf8"));
  const approvedPaths = new Set(mediaManifest.assets.map((asset) => asset.path));
  const imports = [...blockExample.matchAll(/import\s+\w+\s+from\s+"(\.\.\/examples\/[^"]+)";/g)].map((match) => match[1]);
  assert.ok(imports.includes("../examples/hero-poster-bill.stage.astro"), "BlockExample must use hero-poster-bill.stage.astro");
  for (const rel of imports) {
    const filePath = join(repo, "src/components/gallery", rel);
    const content = await readFile(filePath, "utf8");
    const stripped = content.replace(/^\s*\/\/.*$/gm, "");
    const rasters = [...stripped.matchAll(/\/gallery\/[^"'\s]+\.(?:jpg|jpeg|png|webp)/g)].map((match) => match[0]);
    if (rasters.length === 0) continue;
    assert.match(stripped, /gallery-media-urls\.json/, `${rel} must resolve raster gallery paths through gallery-media-urls.json`);
    assert.match(stripped, /\?\?\s*path|revision\s*===\s*0\s*\?\s*path/, `${rel} must keep local fallback to the portable path`);
    assert.doesNotMatch(stripped, /\bsrc\s*[:=]\s*["']\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp)["']/, `${rel} must not pass raw raster /gallery/ literals directly to src`);
    const resolvedLiterals = [
      ...stripped.matchAll(/media\(\s*["'](\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp))["']\s*\)/g),
      ...stripped.matchAll(/\{\s*path:\s*["'](\/gallery\/[^"']+\.(?:jpg|jpeg|png|webp))["']/g),
    ].map((match) => match[1]);
    assert.equal(resolvedLiterals.length, rasters.length, `${rel} has raster /gallery/ literal(s) not wrapped by media(...) or resolved path records`);
    if (stripped.includes("{ path:")) {
      assert.match(stripped, /src:\s*resolve\(path\)/, `${rel} path records must pass through resolve(path)`);
    }
    for (const raster of rasters) {
      assert.ok(approvedPaths.has(raster), `${rel} references ${raster} which must be approved in gallery-media.json`);
    }
  }
});

test("gallery-sync manifest includes nested originals, hero-poster-bill stage, static theme link component, authorable paths only, and avoids unsupported glob queries", async () => {
  const { manifest: galleryManifest, source } = await import("./gallery-sync.mjs");
  const paths = await galleryManifest();
  const authorablePath =
    /^(?:DESIGN\.md|src\/(?:pages\/.+\.(?:astro|md)|layouts\/.+\.astro|components\/.+\.astro|styles\/.+\.css|data\/.+\.(?:json|md))|public\/.+\.(?:svg|txt|css|webmanifest))$/;
  assert.ok(paths.includes("src/components/examples/hero-poster-bill.stage.astro"));
  assert.ok(paths.includes("src/components/gallery/originals/larkin/HallHeader.astro"));
  assert.ok(paths.includes("src/components/gallery/originals/larkin/Opening.astro"));
  assert.ok(paths.includes("src/components/gallery/OriginalThemeLink.astro"));
  for (const path of paths) {
    assert.match(path, authorablePath, `${path} must stay within Site Boulder's authorable path set`);
    if (!/\.(astro|ts|js|mjs)$/.test(path)) continue;
    const content = (await readFile(join(repo, source(path)), "utf8")).replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(content, /import\.meta\.glob[^;]*query\s*:/, `${path} must not use import.meta.glob(..., { query }) rejected by Site Boulder authored-source policy`);
  }
  const cssPacks = (await readdir(join(repo, "src/styles/originals")))
    .filter((name) => name.endsWith(".css"))
    .map((name) => name.slice(0, -4))
    .sort();
  const linkSource = await readFile(join(repo, "src/components/gallery/OriginalThemeLink.astro"), "utf8");
  const importedPacks = [...linkSource.matchAll(/import\s+\w+\s+from\s+"\.\.\/\.\.\/styles\/originals\/([a-z0-9-]+)\.css\?url";/g)].map((m) => m[1]).sort();
  const mapBlock = linkSource.match(/const originalThemeUrls[^=]*=\s*\{([\s\S]*?)\};/);
  assert.ok(mapBlock, "OriginalThemeLink.astro must define originalThemeUrls object");
  const mappedPacks = [...mapBlock[1].matchAll(/^\s*(?:"([a-z0-9-]+)"\s*:|([a-z0-9-]+)\s*(?::|,))/gm)].map((m) => m[1] ?? m[2]).sort();
  assert.deepEqual(importedPacks, cssPacks, "OriginalThemeLink.astro must import every src/styles/originals/*.css file");
  assert.deepEqual(mappedPacks, cssPacks, "originalThemeUrls keys must match every src/styles/originals/*.css basename");
});

test("gallery-sync manifest skips symlinked directories/files and directories named *.astro", async () => {
  const { manifest: galleryManifest } = await import("./gallery-sync.mjs");
  const base = await mkdtemp(join(tmpdir(), "astro-blocks-manifest-"));
  const outside = await mkdtemp(join(tmpdir(), "astro-blocks-outside-"));
  try {
    await writeFile(join(outside, "Outside.astro"), "<p>outside</p>\n");
    await mkdir(join(base, "src/components/gallery/originals/larkin"), { recursive: true });
    await writeFile(join(base, "src/components/gallery/originals/showcase-larkin.astro"), "<p>top</p>\n");
    await writeFile(join(base, "src/components/gallery/originals/larkin/Opening.astro"), "<p>nested</p>\n");
    await mkdir(join(base, "src/components/gallery/originals/Fake.astro"), { recursive: true });
    await writeFile(join(base, "src/components/gallery/originals/Fake.astro/Nested.astro"), "<p>dir-named-astro</p>\n");
    await symlink(outside, join(base, "src/components/gallery/originals/alias"));
    await symlink(join(outside, "Outside.astro"), join(base, "src/components/gallery/originals/Linked.astro"));
    const paths = await galleryManifest(base);
    assert.ok(paths.includes("src/components/gallery/originals/showcase-larkin.astro"));
    assert.ok(paths.includes("src/components/gallery/originals/larkin/Opening.astro"));
    assert.ok(paths.includes("src/components/gallery/originals/Fake.astro/Nested.astro"));
    assert.ok(!paths.includes("src/components/gallery/originals/Fake.astro"), "directory named *.astro must not be emitted as a file");
    assert.ok(!paths.some((p) => p.includes("alias/") || p.endsWith("Outside.astro") || p.endsWith("Linked.astro")), "symlinked directories and files must be skipped");
  } finally {
    await rm(base, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("hero-poster-bill.stage.astro resolves hosted media URL when mapped and falls back when empty", async () => {
  const ts = (await import("typescript")).default;
  const stageSource = await readFile(join(repo, "src/components/examples/hero-poster-bill.stage.astro"), "utf8");
  const frontmatter = stageSource.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  assert.ok(frontmatter, "hero-poster-bill.stage.astro must have frontmatter");
  const srcExpr = stageSource.match(/image=\{\{[\s\S]*?\bsrc:\s*([^,\n]+)/)?.[1]?.trim();
  assert.ok(srcExpr, "hero-poster-bill.stage.astro must pass image.src");
  const executableBody = frontmatter.replace(/^\s*import\s+.*$/gm, "");
  const js = ts.transpileModule(`${executableBody}\nreturn (${srcExpr});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const evalSrc = new Function("galleryMedia", js);
  const mapped = hostedUrl(1);
  assert.equal(evalSrc({ revision: 2, urls: { "/gallery/halfspeed-stylus.jpg": mapped } }), mapped);
  assert.equal(evalSrc({ revision: 0, urls: {} }), "/gallery/halfspeed-stylus.jpg");
});

test("draftListing paginates pathPrefix '' when draft:true returns a source summary and fails closed", async () => {
  const { draftListing } = await import("./gallery-sync.mjs");
  const calls = [];
  const summarized = await draftListing("site-large", async (name, args) => {
    calls.push({ name, args });
    if (args.draft) {
      return { source: { fileCount: 3 }, sourceBudget: { bytes: 300, limitBytes: 1000, files: 3, limitFiles: 2000 } };
    }
    if (args.after === undefined) {
      return {
        pathPrefix: "",
        fileCount: 3,
        files: [
          { path: "a.astro", fileId: "fa", revision: 1 },
          { path: "b.astro", fileId: "fb", revision: 2 },
        ],
        nextAfter: "b.astro",
      };
    }
    return { pathPrefix: "", fileCount: 3, files: [{ path: "c.astro", fileId: "fc", revision: 3 }] };
  });
  assert.deepEqual(calls, [
    { name: "inspect_site", args: { siteId: "site-large", draft: true } },
    { name: "inspect_site", args: { siteId: "site-large", pathPrefix: "" } },
    { name: "inspect_site", args: { siteId: "site-large", pathPrefix: "", after: "b.astro" } },
  ]);
  assert.deepEqual([...summarized.files.keys()], ["a.astro", "b.astro", "c.astro"]);
  assert.equal(summarized.budget.bytes, 300);

  await assert.rejects(
    draftListing("site-initial-incomplete", async () => ({
      files: [{ path: "a.astro", fileId: "fa", revision: 1 }],
      listingIncomplete: true,
    })),
    /partial file list/,
  );

  await assert.rejects(
    draftListing("site-malformed-files", async () => ({ files: "bad" })),
    /malformed files list/,
  );

  await assert.rejects(
    draftListing("site-missing-summary", async () => ({ sourceBudget: { bytes: 0 } })),
    /neither files nor a source summary/,
  );

  await assert.rejects(
    draftListing("site-partial", async (_name, args) =>
      args.draft ? { source: { fileCount: 100 } } : { files: [], listingIncomplete: true },
    ),
    /partial file list/,
  );

  await assert.rejects(
    draftListing("site-null-cursor", async (_name, args) =>
      args.draft ? { source: { fileCount: 100 } } : { files: [{ path: "a.astro", fileId: "fa", revision: 1 }], nextAfter: null },
    ),
    /invalid nextAfter cursor/,
  );

  await assert.rejects(
    draftListing("site-empty-continuation", async (_name, args) =>
      args.draft ? { source: { fileCount: 100 } } : { files: [], nextAfter: "a.astro" },
    ),
    /empty page with continuation cursor/,
  );

  let step = 0;
  await assert.rejects(
    draftListing("site-replayed-cursor", async (_name, args) => {
      if (args.draft) return { source: { fileCount: 100 } };
      step += 1;
      if (step === 1) return { files: [{ path: "a.astro", fileId: "fa", revision: 1 }], nextAfter: "a.astro" };
      if (step === 2) return { files: [{ path: "b.astro", fileId: "fb", revision: 2 }], nextAfter: "b.astro" };
      return { files: [{ path: "a.astro", fileId: "fa", revision: 1 }], nextAfter: "a.astro" };
    }),
    /did not advance/,
  );

  await assert.rejects(
    draftListing("site-count-mismatch", async (_name, args) =>
      args.draft
        ? { source: { fileCount: 3 }, sourceBudget: { bytes: 300, files: 3 } }
        : {
            pathPrefix: "",
            fileCount: 3,
            files: [
              { path: "a.astro", fileId: "fa", revision: 1 },
              { path: "b.astro", fileId: "fb", revision: 2 },
            ],
          },
    ),
    /source\.fileCount advertised 3/,
  );

  await assert.rejects(
    draftListing("site-inline-budget-mismatch", async () => ({
      files: [{ path: "a.astro", fileId: "fa", revision: 1 }],
      sourceBudget: { bytes: 100, files: 2 },
    })),
    /sourceBudget\.files advertised 2/,
  );
});
