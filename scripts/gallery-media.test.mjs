import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { isGalleryMediaSource, planGalleryMedia, readGalleryMedia, syncGalleryMedia } from "./gallery-media.mjs";

const privateRelease = { activeReleaseId: null, publicUrl: null };
const approval = { approveMedia: true };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function fixtures(t) {
  const root = await mkdtemp(join(tmpdir(), "gallery-media-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "public/gallery"), { recursive: true });
  const jpeg = (n) => Buffer.from([255, 216, 255, n]);
  const manifest = (n = 1) => ({
    path: "/gallery/plate.jpg",
    sha256: sha256(jpeg(n)),
    contentType: "image/jpeg",
    alt: "Plums on branches",
    license: "CC0",
    provenance: "https://www.clevelandart.org/art/1955.310",
    credit: "Cleveland Museum of Art",
    approvedUse: "private-preview",
  });
  async function prepare(n, ...assets) {
    await writeFile(join(root, "public/gallery/plate.jpg"), jpeg(n));
    await writeFile(join(root, "gallery-media.json"), JSON.stringify({ assets }));
    return readGalleryMedia(root);
  }
  return { root, manifest, prepare };
}

function service() {
  const libraries = new Map();
  const uploads = [];
  async function tool(name, { siteId, request }) {
    if (name === "inspect_site") return { releases: siteId === "published" ? { activeReleaseId: "live" } : privateRelease };
    assert.equal(name, "media_site");
    if (!libraries.has(siteId)) libraries.set(siteId, new Map());
    const entries = libraries.get(siteId);
    if (request.action === "list") {
      if (!request.cursor) return { items: [], nextCursor: "approved" };
      return { items: [...entries.values()], nextCursor: null };
    }
    assert.equal(request.action, "upload");
    assert.equal(request.approvedForPublicUse, true);
    const digest = sha256(Buffer.from(request.base64, "base64"));
    const id = String(uploads.length + 1);
    const { alt, license, provenance, contentType } = request;
    const item = entries.get(digest) ?? { id, url: "/_emdash/api/media/file/" + id.padStart(26, "0") + ".jpg", alt, license, provenance, contentType };
    uploads.push({ siteId, digest });
    const deduplicated = entries.has(digest);
    entries.set(digest, item);
    return { item, deduplicated };
  }
  return { tool, uploads };
}

test("one approved mapping survives retries, changes digest and stays isolated by site", async (t) => {
  const { prepare, manifest } = await fixtures(t);
  const { tool, uploads } = service();
  const initial = await prepare(1, manifest());
  const draft = await planGalleryMedia(tool, "private-a", initial, approval);
  const first = await syncGalleryMedia(tool, "private-a", draft);
  assert.ok(isGalleryMediaSource(first));
  assert.ok(first.length <= draft.plannedSource.length);
  const rerun = await planGalleryMedia(tool, "private-a", initial, {});
  assert.equal(await syncGalleryMedia(tool, "private-a", rerun), first);
  assert.equal(uploads.length, 1);

  const changed = await prepare(2, manifest(2));
  await assert.rejects(planGalleryMedia(tool, "private-a", changed, {}), /Media approval required/);
  const changedSource = await syncGalleryMedia(tool, "private-a", await planGalleryMedia(tool, "private-a", changed, approval));
  assert.notEqual(changedSource, first);
  assert.equal(uploads.length, 2);

  await assert.rejects(planGalleryMedia(tool, "private-b", initial, {}), /Media approval required/);
  const other = await syncGalleryMedia(tool, "private-b", await planGalleryMedia(tool, "private-b", initial, approval));
  assert.notEqual(other, first);
  assert.deepEqual(uploads.map(({ siteId }) => siteId), ["private-a", "private-a", "private-b"]);
});

test("invalid assets and private fixtures on published sites fail before uploads", async (t) => {
  const { prepare, manifest } = await fixtures(t);
  await assert.rejects(prepare(2, manifest()), /declared digest/);
  await assert.rejects(prepare(1, manifest(), manifest()), /Duplicate/);
  await assert.rejects(prepare(1, { ...manifest(), path: "/gallery/missing.jpg" }), /ENOENT/);
  const good = await prepare(1, manifest());
  const { tool, uploads } = service();
  await assert.rejects(planGalleryMedia(tool, "published", good, approval), /no active release/);
  const dry = await planGalleryMedia((name) => {
    assert.equal(name, "inspect_site");
    return { releases: privateRelease };
  }, "private", good, { dryRun: true });
  assert.equal(dry.pending.length, 1);
  assert.equal(uploads.length, 0);
  assert.equal(isGalleryMediaSource('{"urls":{"/gallery/plate.jpg":"https://example.com/plate.jpg"}}'), false);
});

test("a duplicate whose stored approval is absent or different cannot feed a source write", async (t) => {
  const { prepare, manifest } = await fixtures(t);
  const good = await prepare(1, manifest());
  const { tool } = service();
  const plan = await planGalleryMedia(tool, "private", good, approval);
  await assert.rejects(
    syncGalleryMedia(async () => ({ error: "media_duplicate_unapproved" }), "private", plan),
    /media_duplicate_unapproved/,
  );
  await assert.rejects(
    syncGalleryMedia(async () => ({ deduplicated: true, item: {
      id: "1", url: "/_emdash/api/media/file/" + "1".repeat(26) + ".jpg", contentType: "image/jpeg",
      alt: "Different alt", license: good[0].license, provenance: good[0].provenance,
    } }), "private", plan),
    /different approval metadata/,
  );
});
