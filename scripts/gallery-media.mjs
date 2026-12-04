import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const galleryMediaUrls = "src/data/gallery-media-urls.json";
const generator = "astro-blocks/gallery-sync";
const maxBytes = 2 * 1024 * 1024;
const localPath = /^\/gallery\/[a-z0-9][a-z0-9_-]*\.(png|jpe?g|webp)$/;
const mediaPath = /^\/_emdash\/api\/media\/file\/[0-9A-HJKMNP-TV-Z]{26}\.(png|jpe?g|webp)$/i;
const formats = {
  png: { type: "image/png", signature: "89504e470d0a1a0a", maxExtension: "png" },
  jpg: { type: "image/jpeg", signature: "ffd8ff", maxExtension: "jpeg" },
  webp: { type: "image/webp", signature: "52494646", maxExtension: "webp" },
};
const formatFor = (extension) => formats[extension.toLowerCase() === "jpeg" ? "jpg" : extension.toLowerCase()];
const text = (value, max, empty = false) =>
  typeof value === "string" && (empty || value.length > 0) && value.length <= max && value === value.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);

export async function readGalleryMedia(root) {
  const { assets } = JSON.parse(await readFile(join(root, "gallery-media.json"), "utf8"));
  if (!Array.isArray(assets)) throw new Error("gallery-media.json must contain an assets array.");
  const paths = new Set();
  const hashes = new Set();
  const fixtures = [];
  for (const { path, sha256, contentType, alt, license, provenance, credit, approvedUse } of assets) {
    const extension = typeof path === "string" && localPath.exec(path)?.[1];
    const format = extension && formatFor(extension);
    const filename = extension && path.slice("/gallery/".length);
    const storedProvenance = `${provenance}; Astro Blocks SHA-256 ${sha256}`;
    if (!format || filename.length > 128 || format.type !== contentType || !/^[a-f0-9]{64}$/.test(sha256) ||
        !text(alt, 300, true) || !text(license, 160) || !text(provenance, 400) || !text(storedProvenance, 500) ||
        !text(credit, 500, true) || !["private-preview", "public-gallery"].includes(approvedUse)) {
      throw new Error(`Invalid gallery media metadata for ${path} in gallery-media.json.`);
    }
    if (paths.has(path) || hashes.has(sha256)) throw new Error(`Duplicate gallery media path or digest for ${path}; reference the same asset key.`);
    paths.add(path);
    hashes.add(sha256);
    const contents = await readFile(join(root, "public", "gallery", filename));
    if (contents.length > maxBytes || !contents.toString("hex", 0, format.signature.length / 2).startsWith(format.signature) ||
        (extension === "webp" && contents.toString("ascii", 8, 12) !== "WEBP") ||
        createHash("sha256").update(contents).digest("hex") !== sha256) {
      throw new Error(`${path} does not match its declared digest/MIME or exceeds 2 MiB.`);
    }
    fixtures.push({ path, filename, format, contents, alt, license, provenance: storedProvenance, contentType, approvedUse });
  }
  return fixtures;
}

function matchesMedia(fixture, item) {
  const extension = typeof item?.url === "string" && mediaPath.exec(item.url)?.[1];
  return Boolean(extension && formatFor(extension).type === fixture.contentType &&
    item.id && item.contentType === fixture.contentType && (item.alt ?? "") === fixture.alt &&
    item.license === fixture.license && item.provenance === fixture.provenance);
}

async function mediaCall(tool, siteId, request) {
  const result = await tool("media_site", { siteId, request });
  if (result.outcome === "building") {
    throw new Error(`Gallery media is starting. Retry in ${result.retryAfterSeconds ?? 20} seconds.`);
  }
  if (result.error || result.isError) {
    throw new Error(`media_site ${request.action}: ${result.error ?? "request rejected"}. ${result.message ?? ""} Check the target site's CMS readiness and site:media consent (login --media).`);
  }
  return result;
}

export async function planGalleryMedia(tool, siteId, fixtures, { dryRun, approveMedia }) {
  if (fixtures.some(({ approvedUse }) => approvedUse === "private-preview")) {
    const { releases } = await tool("inspect_site", { siteId, releases: true });
    if (releases?.activeReleaseId !== null || releases.publicUrl !== null) {
      throw new Error("Private gallery fixtures require a site with no active release or public URL.");
    }
  }

  const urls = new Map();
  const missing = new Map(fixtures.map((fixture) => [fixture.provenance, fixture]));
  if (fixtures.length && !dryRun) {
    const seenCursors = new Set();
    let cursor;
    do {
      const page = await mediaCall(tool, siteId, { action: "list", ...(cursor && { cursor }) });
      if (!Array.isArray(page.items)) throw new Error("media_site list returned no approved media list.");
      for (const item of page.items) {
        const fixture = missing.get(item.provenance);
        if (!fixture) continue;
        if (!matchesMedia(fixture, item) || urls.has(fixture.path)) {
          throw new Error(`Approved media metadata or URL conflicts for ${fixture.path}. Inspect the site's media before retrying.`);
        }
        urls.set(fixture.path, item.url);
      }
      cursor = page.nextCursor;
      if (cursor && (typeof cursor !== "string" || seenCursors.has(cursor))) throw new Error("Invalid media_site cursor.");
      seenCursors.add(cursor);
    } while (cursor);
  }
  const pending = fixtures.filter(({ path }) => !urls.has(path));
  if (pending.length && !dryRun && !approveMedia) {
    throw new Error(`Media approval required for ${pending.map(({ path }) => path).join(", ")}. After the owner approves the named assets for this site, rerun with --approve-media.`);
  }
  // The server returns a 26-character storage key. Reserve the longest extension for each MIME in the source plan.
  const reserved = new Map(urls);
  for (const { path, format } of pending) {
    reserved.set(path, `/_emdash/api/media/file/${"0".repeat(26)}.${format.maxExtension}`);
  }
  return { urls, pending, plannedSource: serializeGalleryMedia(reserved) };
}

export async function syncGalleryMedia(tool, siteId, { urls, pending }) {
  for (const fixture of pending) {
    const { filename, contents, alt, license, provenance, contentType, path } = fixture;
    const { item, deduplicated } = await mediaCall(tool, siteId, {
      action: "upload",
      filename,
      base64: contents.toString("base64"),
      approvedForPublicUse: true,
      contentType,
      alt,
      license,
      provenance,
    });
    if (!matchesMedia(fixture, item)) {
      throw new Error(`media_site returned different approval metadata or an invalid URL for ${path}. No gallery files were written.`);
    }
    urls.set(path, item.url);
    console.log(`gallery media: ${path} ${deduplicated ? "reused" : "uploaded"} as ${item.url}`);
  }
  if (new Set(urls.values()).size !== urls.size) throw new Error("Two gallery media paths resolved to the same hosted asset.");
  return serializeGalleryMedia(urls);
}

export function serializeGalleryMedia(urls) {
  const keys = [...urls.keys()].sort();
  return `${JSON.stringify({ generatedBy: generator, urls: Object.fromEntries(keys.map((path) => [path, urls.get(path)])) }, null, 2)}\n`;
}

export function isGalleryMediaSource(source) {
  try {
    const { urls } = JSON.parse(source);
    const entries = Object.entries(urls);
    return entries.every(([key, url]) => localPath.test(key) && typeof url === "string" && mediaPath.test(url)) &&
      source === serializeGalleryMedia(new Map(entries));
  } catch {
    return false;
  }
}
