import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";

export const galleryMediaUrls = "src/data/gallery-media-urls.json";
const generator = "astro-blocks/gallery-sync";
const maxBytes = 2 * 1024 * 1024;
const localPath = /^\/gallery\/[a-z0-9][a-z0-9_-]*\.(png|jpe?g|webp)$/;
const mediaPath = /^\/_emdash\/api\/media\/file\/[0-9A-HJKMNP-TV-Z]{26}\.(png|jpe?g|webp)$/i;
const formats = {
  png: { type: "image/png", signature: Buffer.from("89504e470d0a1a0a", "hex"), maxExtension: "png" },
  jpg: { type: "image/jpeg", signature: Buffer.from("ffd8ff", "hex"), maxExtension: "jpeg" },
  webp: { type: "image/webp", signature: Buffer.from("RIFF"), maxExtension: "webp" },
};
const webpMarker = Buffer.from("WEBP");
const formatFor = (extension) => formats[extension.toLowerCase() === "jpeg" ? "jpg" : extension.toLowerCase()];
const hash = (value) => createHash("sha256").update(value).digest("hex");
const text = (value, max, empty = false) =>
  typeof value === "string" && (empty || value.length > 0) && value.length <= max && value === value.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);

async function readFixture(directory, filename) {
  const path = join(directory, filename);
  // The manifest only accepts a flat basename. Refuse symlinks and open non-blocking so a FIFO cannot hang preflight.
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    const { size } = stat;
    if (!stat.isFile() || size === 0 || size > maxBytes) {
      throw new Error(`${filename} must be a regular gallery file of at most 2 MiB.`);
    }
    const contents = Buffer.alloc(size);
    const { bytesRead } = await file.read(contents, 0, size, 0);
    if (bytesRead !== size || (await file.stat()).size !== size) throw new Error(`${filename} changed while it was read.`);
    return contents;
  } finally {
    await file.close();
  }
}

export async function readGalleryMedia(root) {
  const { assets } = JSON.parse(await readFile(join(root, "gallery-media.json"), "utf8"));
  if (!Array.isArray(assets)) throw new Error("gallery-media.json must contain an assets array.");
  if (assets.length === 0) return [];
  const directory = join(await realpath(root), "public", "gallery");
  if (await realpath(directory) !== directory) throw new Error("public/gallery must be inside the checkout without symlinks.");
  const paths = new Set();
  const hashes = new Set();
  const fixtures = [];
  for (const { path, sha256, contentType, alt, license, provenance, credit, approvedUse } of assets) {
    const extension = typeof path === "string" && localPath.exec(path)?.[1];
    const format = extension && formatFor(extension);
    const filename = extension && path.slice("/gallery/".length);
    if (!format || filename.length > 128 || format.type !== contentType || typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256) ||
        !text(alt, 300, true) || !text(license, 160) || !text(provenance, 500) || !text(credit, 500, true)) {
      throw new Error(`Invalid gallery media metadata for ${path} in gallery-media.json.`);
    }
    if (approvedUse !== "public-gallery") throw new Error(`${path} requires explicit approval for public use, including on a private draft.`);
    if (paths.has(path) || hashes.has(sha256)) throw new Error(`Duplicate gallery media path or digest for ${path}; reference the same asset key.`);
    paths.add(path);
    hashes.add(sha256);
    const contents = await readFixture(directory, filename);
    if (!contents.subarray(0, format.signature.length).equals(format.signature) ||
        (extension === "webp" && !contents.subarray(8, 12).equals(webpMarker)) || hash(contents) !== sha256) {
      throw new Error(`${path} does not match its declared digest or MIME.`);
    }
    fixtures.push({ path, filename, format, contents, alt, license, provenance, contentType, approvedUse });
  }
  return fixtures;
}

function matchesMedia(fixture, item) {
  const extension = typeof item?.url === "string" && mediaPath.exec(item.url)?.[1];
  return Boolean(extension && formatFor(extension).type === fixture.contentType &&
    item.id && item.contentType === fixture.contentType && (item.alt ?? "") === fixture.alt &&
    item.license === fixture.license && item.provenance === fixture.provenance);
}

export async function syncGalleryMedia(tool, siteId, fixtures, approveMedia) {
  if (fixtures.length && !approveMedia) throw new Error("Media sync requires --approve-media after the owner approves the exact files for public use.");
  if (fixtures.some(({ approvedUse }) => approvedUse !== "public-gallery")) throw new Error("All uploaded gallery media requires explicit public-use approval.");
  const urls = new Map();
  // The upload response binds the answer to these bytes via the platform's deduplication. List responses expose
  // editable provenance and no computed digest, so they cannot establish that binding.
  for (const fixture of fixtures) {
    const { filename, contents, alt, license, provenance, contentType, path } = fixture;
    const result = await tool("media_site", { siteId, request: {
      action: "upload",
      filename,
      base64: contents.toString("base64"),
      approvedForPublicUse: true,
      contentType,
      alt,
      license,
      provenance,
    } });
    if (result.outcome === "building") {
      throw new Error(`Gallery media is starting. Retry in ${result.retryAfterSeconds ?? 20} seconds.`);
    }
    if (result.error || result.isError) {
      throw new Error(`media_site upload: ${result.error ?? "request rejected"}. ${result.message ?? ""} Check the target site's CMS readiness and site:media consent (login --media).`);
    }
    const { item, deduplicated } = result;
    if (!matchesMedia(fixture, item) || typeof deduplicated !== "boolean") {
      throw new Error(`media_site returned different approval metadata or an invalid receipt for ${path}. No gallery files were written.`);
    }
    urls.set(path, item.url);
    console.log(`gallery media: ${path} ${deduplicated ? "reused" : "uploaded"} as ${item.url}`);
  }
  if (new Set(urls.values()).size !== urls.size) throw new Error("Two gallery media paths resolved to the same hosted asset.");
  return urls;
}

export function reserveGalleryMedia(fixtures) {
  // A trusted storage key is 26 characters. Use the longest extension for each MIME to bound source bytes.
  return new Map(fixtures.map(({ path, format }) => [path, `/_emdash/api/media/file/${"0".repeat(26)}.${format.maxExtension}`]));
}

export function serializeGalleryMedia(urls, revision) {
  const ordered = Object.fromEntries([...urls.keys()].sort().map((path) => [path, urls.get(path)]));
  const generated = { revision, urls: ordered };
  return `${JSON.stringify({ generatedBy: generator, ...generated, sha256: hash(JSON.stringify(generated)) }, null, 2)}\n`;
}

export function isGalleryMediaSource({ content, revision }) {
  try {
    const { urls } = JSON.parse(content);
    const entries = Object.entries(urls);
    return Number.isSafeInteger(revision) && revision > 0 &&
      entries.every(([key, url]) => localPath.test(key) && typeof url === "string" && mediaPath.test(url)) &&
      content === serializeGalleryMedia(new Map(entries), revision);
  } catch {
    return false;
  }
}

export function nextGalleryMediaSource(current, urls) {
  // Each platform source edit increments the file revision, even if its contents are changed back later.
  const revision = current?.revision ?? 0;
  if (current && current.content === serializeGalleryMedia(urls, revision)) return current.content;
  return serializeGalleryMedia(urls, revision + 1);
}
