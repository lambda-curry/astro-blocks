import { createHash, randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { open, readFile, realpath, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { validRaster } from "./gallery-raster.mjs";

export const galleryMediaUrls = "src/data/gallery-media-urls.json";
const generator = "astro-blocks/gallery-sync";
const maxBytes = 2 * 1024 * 1024;
const localPath = /^\/gallery\/[a-z0-9][a-z0-9_-]*\.(png|jpe?g|webp)$/;
const mediaPath = /^\/_emdash\/api\/media\/file\/[0-9A-HJKMNP-TV-Z]{26}\.(png|jpe?g|webp)$/i;
const formats = {
  png: { type: "image/png", maxExtension: "png" },
  jpg: { type: "image/jpeg", maxExtension: "jpeg" },
  webp: { type: "image/webp", maxExtension: "webp" },
};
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
    if (hash(contents) !== sha256 || !validRaster(contents, contentType)) {
      throw new Error(`${path} does not match its declared digest or valid raster format and dimensions.`);
    }
    fixtures.push({ path, filename, format, contents, sha256, alt, license, provenance, contentType, approvedUse });
  }
  return fixtures;
}

function matchesMedia(fixture, item) {
  const extension = typeof item?.url === "string" && mediaPath.exec(item.url)?.[1];
  return Boolean(extension && formatFor(extension).type === fixture.contentType &&
    item.id && item.contentType === fixture.contentType && (item.alt ?? "") === fixture.alt &&
    item.license === fixture.license && item.provenance === fixture.provenance);
}

export async function syncGalleryMedia(tool, siteId, fixtures, approveMedia, readMedia) {
  if (fixtures.length && !approveMedia) throw new Error("Media sync requires --approve-media after the owner approves the exact files for public use.");
  if (fixtures.some(({ approvedUse }) => approvedUse !== "public-gallery")) throw new Error("All uploaded gallery media requires explicit public-use approval.");
  if (fixtures.length && typeof readMedia !== "function") throw new Error("Gallery media requires a live byte reader.");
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
    await verifyGalleryMediaBytes(readMedia, item.url, fixture);
    urls.set(path, item.url);
    console.log(`gallery media: ${path} ${deduplicated ? "reused" : "uploaded"} as ${item.url}`);
  }
  if (new Set(urls.values()).size !== urls.size) throw new Error("Two gallery media paths resolved to the same hosted asset.");
  return urls;
}

export async function verifyGalleryMediaBytes(readMedia, url, fixture) {
  if (await readMedia(url, fixture) !== fixture.sha256) {
    throw new Error(`Served bytes for ${fixture.path} do not match its approved SHA-256. No gallery files were written.`);
  }
}

export function reserveGalleryMedia(fixtures) {
  // A trusted storage key is 26 characters. Use the longest extension for each MIME to bound source bytes.
  return new Map(fixtures.map(({ path, format }) => [path, `/_emdash/api/media/file/${"0".repeat(26)}.${format.maxExtension}`]));
}

export function serializeGalleryMedia(urls, revision) {
  const ordered = Object.fromEntries([...urls.keys()].sort().map((path) => [path, urls.get(path)]));
  return `${JSON.stringify({ generatedBy: generator, revision, urls: ordered }, null, 2)}\n`;
}

function galleryMediaEntries(content) {
  try {
    const { urls } = JSON.parse(content);
    if (urls && typeof urls === "object" && !Array.isArray(urls)) return Object.entries(urls);
  } catch {
    return null;
  }
  return null;
}

const validGalleryMediaEntry = ([key, url]) => localPath.test(key) && typeof url === "string" && mediaPath.test(url);

export function galleryMediaMapping(content) {
  const entries = galleryMediaEntries(content);
  return entries?.every(validGalleryMediaEntry) ? new Map(entries) : null;
}

export function printGalleryMediaDiff(current, desired) {
  const previous = galleryMediaEntries(current.content);
  console.log("Reconciling the current draft media map:");
  if (!previous) console.log("  The existing resolver is malformed.");
  const old = new Map();
  let malformed = false;
  for (const entry of previous ?? []) {
    const [path, url] = entry;
    if (validGalleryMediaEntry(entry)) old.set(path, url);
    else {
      malformed = true;
      console.log(`  Malformed entry ${JSON.stringify(path)}`);
    }
  }
  const paths = [...new Set([...old.keys(), ...desired.keys()])].sort();
  for (const path of paths) {
    if (old.get(path) !== desired.get(path)) {
      console.log(`  ${path}: ${old.get(path) ?? "(absent)"} -> ${desired.get(path) ?? "(removed)"}`);
    }
  }
  if (previous && !malformed && paths.every((path) => old.get(path) === desired.get(path))) {
    console.log("  URLs match; recording the verified draft revision.");
  }
}

export function nextGalleryMediaSource(current, urls) {
  // Each platform source edit increments the file revision, even if its contents are changed back later.
  const revision = current?.revision ?? 0;
  if (current && current.content === serializeGalleryMedia(urls, revision)) return current.content;
  return serializeGalleryMedia(urls, revision + 1);
}

const previewFileError = "Use a readable, regular private preview link file outside the Astro Blocks checkout.";

const sameFile = (left, right) => left.dev === right.dev && left.ino === right.ino;

async function assertSeparatePreviewFile(preview, managedSources) {
  for (const source of managedSources) {
    const info = await stat(source, { bigint: true });
    if (sameFile(preview, info)) {
      throw new Error("A managed gallery source resolves to the private preview link file. Remove the alias before syncing.");
    }
  }
}

export async function galleryPreviewFilePath(previewFile, managedSources = []) {
  if (!previewFile || URL.canParse(previewFile)) throw new Error(previewFileError);
  let path;
  let preview;
  try {
    const root = await stat(new URL("../", import.meta.url), { bigint: true });
    const input = resolve(previewFile);
    path = await realpath(input);
    // Walk both spellings so a path through the checkout and its filesystem aliases both fail.
    const visited = new Set();
    for (const start of [dirname(input), dirname(path)]) {
      for (let dir = start; !visited.has(dir); dir = dirname(dir)) {
        visited.add(dir);
        if (sameFile(root, await stat(dir, { bigint: true }))) throw new Error(previewFileError);
      }
    }
    preview = await stat(path, { bigint: true });
    if (!preview.isFile() || preview.nlink !== 1n) throw new Error(previewFileError);
  } catch {
    // The supplied argument may itself be a credential. Do not attach the original filesystem error.
    throw new Error(previewFileError);
  }
  await assertSeparatePreviewFile(preview, managedSources);
  return path;
}

async function readGalleryPreviewLink(previewFile, managedSources) {
  const path = await galleryPreviewFilePath(previewFile);
  try {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const info = await file.stat({ bigint: true });
      if (!info.isFile() || info.nlink !== 1n || info.size === 0n || info.size > 4096n) throw new Error(previewFileError);
      await assertSeparatePreviewFile(info, managedSources);
      const buffer = Buffer.alloc(Number(info.size));
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      if (bytesRead !== buffer.length || (await file.stat({ bigint: true })).size !== info.size) throw new Error(previewFileError);
      return URL.parse(buffer.toString("utf8").trim());
    } finally {
      await file.close();
    }
  } catch {
    throw new Error(previewFileError);
  }
}

// Browser preview grants are distinct from MCP bearer tokens. Scope the existing signed link to this site's draft origin.
export async function openGalleryMediaReader(tool, siteId, { previewFile, mcpUrl, managedSources = [] }, get = fetch) {
  let origin;
  let cookie;
  if (previewFile) {
    const preview = await readGalleryPreviewLink(previewFile, managedSources);
    const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
    const key = uuid.test(siteId) ? "s" + siteId.replaceAll("-", "").slice(0, 12) : null;
    const allowed = key && [`https://${key}-draft.siteboulder.com`, `https://${key}-draft-stg.siteboulder.com`];
    if (!preview || !allowed || !allowed.includes(preview.origin) || preview.username || preview.password ||
        !preview.searchParams.get("access") || !/^(?:\/|\/preview\/[a-z0-9-]+\/?)$/.test(preview.pathname)) {
      throw new Error("The saved preview link must be a signed Site Boulder draft link for the selected site.");
    }
    origin = preview.origin;
    const grant = await get(preview, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => {
      throw new Error("Could not open the signed Site Boulder preview link.");
    });
    cookie = grant.headers.getSetCookie().find((value) => /^__Host-sbo-draft=(?:release:)?[A-Za-z0-9_.-]+;/.test(value))?.split(";")[0];
    await grant.body?.cancel();
    if (grant.status !== 302 || !cookie) throw new Error("Site Boulder refused the preview link. Save a fresh signed link for this site.");
  } else {
    const status = await tool("inspect_site", { siteId, releases: true });
    const published = URL.parse(status.releases?.publicUrl);
    const local = published?.origin === mcpUrl.origin && ["localhost", "127.0.0.1", "[::1]"].includes(published.hostname);
    if (status.isError || status.site?.id !== siteId || status.releases?.activationPending !== false ||
        !status.releases?.activeReleaseId || !published || (published.protocol !== "https:" && !local) || published.username || published.password) {
      throw new Error("No settled public origin for this site. Use --media-preview-file with its signed private draft link.");
    }
    origin = published.origin;
  }

  return async (path, fixture) => {
    if (!mediaPath.test(path)) throw new Error("Site Boulder returned an invalid media path.");
    const url = new URL(path, origin);
    url.searchParams.set("gallery-verify", randomBytes(8).toString("hex"));
    const response = await get(url, {
      redirect: "manual",
      cache: "no-store",
      headers: cookie ? { Cookie: cookie } : undefined,
      signal: AbortSignal.timeout(15_000),
    }).catch(() => { throw new Error(`Could not read the served bytes for ${fixture.path}.`); });
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      throw new Error(`Could not verify the served bytes for ${fixture.path} (HTTP ${response.status}).`);
    }
    const reader = response.body.getReader();
    const digest = createHash("sha256");
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return digest.digest("hex");
      size += value.byteLength;
      if (size > fixture.contents.length) {
        await reader.cancel();
        throw new Error(`Served bytes for ${fixture.path} exceed its approved size.`);
      }
      digest.update(value);
    }
  };
};
