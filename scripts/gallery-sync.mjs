// Sync the gallery into a Site Boulder draft through the same MCP tools a customer's AI uses.
//
//   node scripts/gallery-sync.mjs login --mcp https://siteboulder.com/api/mcp [--media] [--resume | --code-url <redirected url>]
//   node scripts/gallery-sync.mjs sites --mcp https://siteboulder.com/api/mcp [--query <name>]
//   node scripts/gallery-sync.mjs sync --mcp https://siteboulder.com/api/mcp --create "Astro Blocks" [--preview [--capture <dir>]]
//   node scripts/gallery-sync.mjs sync --mcp https://siteboulder.com/api/mcp --site <site id> [--preview [--capture <dir>]] [--approve-media [--media-preview-file <file>] [--reconcile-media-map]] [--dry-run]
//
// Blocks are installed with registry_add, pinned to this repository's version, so the draft
// renders the exact registry files. Gallery files are written with revisioned edit_site batches.
// Nothing is overwritten that the draft changed since it was last synced from here, except gallery
// files this script owns. Tokens live in ~/.config/astro-blocks, never in the repository.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { galleryMediaMapping, galleryMediaUrls, galleryPreviewFilePath, nextGalleryMediaSource, openGalleryMediaReader, printGalleryMediaDiff, readGalleryMedia, reserveGalleryMedia, serializeGalleryMedia, syncGalleryMedia, verifyGalleryMediaBytes } from "./gallery-media.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [command, ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(name);
const option = (name) => {
  const index = rest.indexOf(name);
  return index === -1 ? undefined : rest[index + 1];
};
const mcpUrl = new URL(option("--mcp") ?? "https://siteboulder.com/api/mcp");
const tokenFile = join(process.env.ASTRO_BLOCKS_CONFIG_DIR ?? join(homedir(), ".config", "astro-blocks"), `${mcpUrl.host.replace(/[^a-z0-9.-]/gi, "_")}.json`);
const pendingFile = `${tokenFile}.pending`;
const baseScope = "openid offline_access site:read site:draft site:preview";
const scope = flag("--media") ? baseScope + " site:media" : baseScope;
const receipt = { calls: 0, requestBytes: 0, responseBytes: 0, phases: {} };

// Gallery files that run only on the draft, because they import its EmDash runtime. Each one lives under hosted/
// here, outside the local site, and is written to the draft at the same path without that prefix.
const hosted = ["src/pages/[slug].astro"];
const serviceGrammar = "src/pages/canvas/service-grammar/[direction].astro";
const guardedRoutes = [...hosted, serviceGrammar];
export const source = (path) => (hosted.includes(path) ? `hosted/${path}` : path);
// A hosted file replaces a draft route the starter created. The sync replaces it only when the draft copy is an
// untouched Site Boulder starter copy (sha256 of every starter's version, v1-v15) or a committed gallery version;
// anything else was customized on the draft and must be merged by hand.
const starterCopies = {
  "src/pages/[slug].astro": new Set([
    "8dcbe33f24c7e21e48c591829d3a1e415f5931445388bbd6f2b67bd4b6384207", // v1-v2
    "37008ee01fbf2f293c479f0716c11bdd44524a6ec56d0c424b3ca18131117334", // v3-v4
    "b84020c36ad4892d76850860c0116d8bfe01bfe4b5218eb731b24f42d06e9e03", // v5-v6
    "16c1933773d3a51b590f43d05339576e8f789851df167873a68ddb1833932a84", // v7-v15
  ]),
};
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

function mediaMapRecord(siteId, file) {
  return { siteId, fileId: file.fileId, revision: file.revision, sha256: sha256(file.content) };
}

async function readMediaMapRecord(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return null;
    throw error;
  }
}

async function saveMediaMapRecord(path, record) {
  const temporary = `${path}.${randomBytes(8).toString("hex")}.tmp`;
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(temporary, JSON.stringify(record) + "\n", { mode: 0o600, flag: "wx" });
  try {
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

// Gallery-owned files. Blocks arrive through registry_add; the draft keeps its own Base and tokens.
export async function manifest(baseRoot = root) {
  const list = async (directory, pattern) =>
    (await readdir(join(baseRoot, directory)).catch(() => [])).filter((name) => pattern.test(name)).sort().map((name) => `${directory}/${name}`);
  const listTree = async (directory, pattern) => {
    const found = [];
    const walk = async (relDir) => {
      const entries = await readdir(join(baseRoot, relDir), { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const relPath = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) await walk(relPath);
        else if (entry.isFile() && pattern.test(relPath.slice(directory.length + 1))) found.push(relPath);
      }
    };
    await walk(directory);
    return found.sort();
  };
  return [
    // Put the resolver in the first edit batch so a stale media object stops all gallery edits.
    galleryMediaUrls,
    "DESIGN.md",
    "src/data/site.json",
    "src/data/gallery-catalog.json",
    "src/data/gallery-guidance.json",
    "src/data/gallery-props.json",
    "src/data/gallery-examples.json",
    "src/data/gallery-themes.json",
    "src/data/gallery-thumbnails.json",
    "src/data/gallery-page-stills.json",
    "src/styles/theme.css",
    "src/styles/gallery-fonts.css",
    "src/styles/gallery-base.css",
    "src/styles/gallery-themes.css",
    "src/styles/gallery-recipes.css",
    "src/styles/techniques/duration-strip.css",
    "src/styles/techniques/media-inlay.css",
    "src/styles/techniques/reading-contour.css",
    "src/styles/gallery-actions.css",
    "src/components/ui/SpecimenDisclosure.astro",
    "src/layouts/Canvas.astro",
    "src/components/SiteHeader.astro",
    "src/components/SiteFooter.astro",
    ...(await list("src/components/gallery", /\.astro$/)),
    // The original expert openings and the hero proof pages, with the brand packs and themes they read.
    ...(await listTree("src/components/gallery/originals", /\.astro$/)),
    ...(await list("src/components/gallery/hero-proofs", /\.astro$/)),
    // The complete pages: one fictional business each, composed only from installed blocks.
    ...(await list("src/components/gallery/pages", /\.astro$/)),
    "src/data/gallery-pages.json",
    ...(await list("src/data/originals", /\.json$/)),
    ...(await list("src/styles/originals", /\.css$/)),
    ...(await list("src/components/examples", /\.astro$/)),
    ...(await list("src/components/examples/recipes", /\.astro$/)),
    "src/pages/index.astro",
    "src/pages/typography.astro",
    "src/pages/typography/[study].astro",
    "src/pages/techniques.astro",
    "src/pages/techniques/cut-edges.astro",
    "src/pages/technique-recipes/[study].astro",
    "src/pages/actions/index.astro",
    "src/pages/actions/[brand].astro",
    "src/pages/actions/styles/[slug].astro",
    "src/pages/compositions.astro",
    "src/pages/[...example].astro",
    "src/pages/blocks/[name].astro",
    "src/pages/canvas/[name].astro",
    "src/pages/canvas/example/[id].astro",
    "src/pages/examples/[id].astro",
    "src/pages/canvas/hero-proof/[name].astro",
    "src/pages/canvas/header-drawers/[name].astro",
    "src/pages/originals/index.astro",
    "src/pages/originals/[id].astro",
    "src/pages/pages/index.astro",
    "src/pages/pages/[id].astro",
    serviceGrammar,
    ...hosted,
    ...(await list("public/gallery", /\.svg$/)),
  ];
}

// Gallery files an earlier sync wrote that the gallery no longer reads. The sync removes each one that is still
// an untouched copy of a committed version. The gallery reads gallery-catalog.json now; Site Boulder's registry
// still reads the repository's catalog.json, which stays.
const retired = ["src/data/catalog.json"];

async function discover() {
  const resource = await (await fetch(new URL(`/.well-known/oauth-protected-resource${mcpUrl.pathname}`, mcpUrl))).json();
  const issuer = new URL(resource.authorization_servers[0]);
  const metadata = await fetch(new URL(`/.well-known/oauth-authorization-server${issuer.pathname}`, issuer));
  return { resource: resource.resource, ...(await (metadata.ok ? metadata : await fetch(new URL("/.well-known/oauth-authorization-server", issuer))).json()) };
}

async function saveSecret(path, value) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
}
const saveTokens = (tokens) => saveSecret(tokenFile, tokens);

async function login() {
  const server = await discover();
  const codeUrl = option("--code-url");
  // A browser on another machine can't reach the loopback redirect. Its final URL, pasted
  // with --code-url, completes the authorization started by the previous login run, and
  // --resume waits on the loopback again for that same authorization and client.
  const reuse = codeUrl || flag("--resume");
  const pending = reuse ? JSON.parse(await readFile(pendingFile, "utf8").catch(() => "null")) : await register(server);
  if (!pending) throw new Error("No pending authorization. Run login without --code-url or --resume first.");
  if (!codeUrl) announce(server, pending);
  const callback = codeUrl
    ? new URL(codeUrl)
    : await new Promise((resolve) => {
        const listener = createServer((request, response) => {
          const url = new URL(request.url, pending.redirect);
          if (url.pathname !== "/callback") return response.writeHead(404).end();
          response.writeHead(200, { "Content-Type": "text/plain" }).end("Site Boulder access approved. You can close this tab.");
          listener.close();
          resolve(url);
        }).listen(new URL(pending.redirect).port, "127.0.0.1");
      });
  if (callback.searchParams.get("state") !== pending.state) throw new Error("OAuth state mismatch; start the login again.");
  const code = callback.searchParams.get("code");
  if (!code) throw new Error(`Authorization was not granted: ${callback.searchParams.get("error") ?? "no code"}`);
  const tokens = await tokenRequest(server, {
    grant_type: "authorization_code",
    client_id: pending.clientId,
    code,
    redirect_uri: pending.redirect,
    code_verifier: pending.verifier,
    resource: server.resource,
  });
  await saveTokens({ clientId: pending.clientId, ...tokens });
  await rm(pendingFile, { force: true });
  console.log(`Saved access for ${mcpUrl.origin} to ${tokenFile}.`);
}

async function register(server) {
  const redirect = `http://127.0.0.1:${Number(option("--port") ?? 8766)}/callback`;
  const registration = await fetch(server.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Astro Blocks gallery sync",
      redirect_uris: [redirect],
      token_endpoint_auth_method: "none",
      application_type: "native",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope,
    }),
  });
  if (!registration.ok) throw new Error(`Client registration failed: HTTP ${registration.status} ${await registration.text()}`);
  const pending = { clientId: (await registration.json()).client_id, verifier: randomBytes(48).toString("base64url"), state: randomBytes(16).toString("hex"), redirect, scope };
  await saveSecret(pendingFile, pending);
  return pending;
}

function announce(server, pending) {
  const authorize = new URL(server.authorization_endpoint);
  for (const [key, value] of Object.entries({
    response_type: "code",
    client_id: pending.clientId,
    redirect_uri: pending.redirect,
    scope: pending.scope ?? scope,
    state: pending.state,
    resource: server.resource,
    code_challenge: createHash("sha256").update(pending.verifier).digest("base64url"),
    code_challenge_method: "S256",
  }))
    authorize.searchParams.set(key, value);
  console.log(`Open this URL, sign in and approve access:\n\n${authorize}\n`);
  console.log(`Waiting on ${pending.redirect}. If the browser is on another machine, stop this and run login --code-url "<the URL it was redirected to>" within 10 minutes of approving.`);
}

async function tokenRequest(server, form) {
  const response = await fetch(server.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
  const data = await response.json();
  if (!response.ok) throw new Error(`Token request failed: ${data.error ?? response.status} ${data.error_description ?? ""}`);
  return { accessToken: data.access_token, refreshToken: data.refresh_token ?? form.refresh_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000, scope: data.scope };
}

async function accessToken() {
  if (process.env.SITEBOULDER_ACCESS_TOKEN) return process.env.SITEBOULDER_ACCESS_TOKEN;
  const saved = JSON.parse(await readFile(tokenFile, "utf8").catch(() => "null"));
  if (!saved) throw new Error(`No saved access for ${mcpUrl.origin}. Run: node scripts/gallery-sync.mjs login --mcp ${mcpUrl}`);
  if (saved.expiresAt - Date.now() > 60_000) return saved.accessToken;
  const server = await discover();
  const fresh = await tokenRequest(server, { grant_type: "refresh_token", client_id: saved.clientId, refresh_token: saved.refreshToken, resource: server.resource });
  await saveTokens({ clientId: saved.clientId, ...fresh });
  return fresh.accessToken;
}

// Draft and preview access tokens can live only minutes, so every call refreshes when needed.
export async function tool(name, args) {
  const id = ++receipt.calls;
  const body = JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
  receipt.requestBytes += Buffer.byteLength(body);
  const response = await fetch(mcpUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-11-25", Authorization: `Bearer ${await accessToken()}` },
    body,
  });
  const text = await response.text();
  receipt.responseBytes += Buffer.byteLength(text);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status} ${text.slice(0, 300)}`);
  const messages = response.headers.get("content-type")?.startsWith("text/event-stream")
    ? text.split(/\r?\n\r?\n/).flatMap((event) => {
        const data = event
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).replace(/^ /, ""))
          .join("\n");
        return data ? [JSON.parse(data)] : [];
      })
    : [JSON.parse(text)];
  const message = messages.find((item) => item.id === id);
  if (!message) throw new Error(`${name}: no JSON-RPC response for request ${id}`);
  if (message.error) throw new Error(`${name}: ${message.error.message}`);
  const result = message.result.structuredContent ?? JSON.parse(message.result.content[0].text);
  return { ...result, isError: Boolean(message.result.isError), images: message.result.content.filter(({ type }) => type === "image") };
}

async function phase(name, run) {
  const started = Date.now();
  const calls = receipt.calls;
  const value = await run();
  receipt.phases[name] = { ms: Date.now() - started, calls: receipt.calls - calls };
  return value;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const bytes = (text) => Buffer.byteLength(text);
// The platform refuses a file, and a registry_add or edit_site call, over 128 KiB of source.
export const maxFileBytes = 128 * 1024;
const maxBatchBytes = 120 * 1024;
// registry_add takes at most four items and writes at most eight files per call.
const maxAddItems = 4;
const maxAddWrites = 8;

const assertFileCount = (collected, expected, label) => {
  if (expected === undefined) return;
  if (!Number.isInteger(expected) || collected !== expected) {
    throw new Error(`inspect_site returned ${collected} unique files but ${label} advertised ${expected}; refusing to plan a sync from a partial file list.`);
  }
};

// The draft's file list and source budget. Larger drafts return a `source` orientation summary from
// draft:true without files[], so fall back to paginated pathPrefix:"" listings. A partial, malformed,
// or non-advancing listing would hide files from the plan, so it stops the sync.
export async function draftListing(siteId, callTool = tool) {
  const listed = await callTool("inspect_site", { siteId, draft: true });
  if (listed.isError) throw new Error(`inspect_site: ${listed.error} ${listed.message ?? ""}`);
  if (listed.hasMore || listed.listingIncomplete) {
    throw new Error("inspect_site listed only part of the draft; refusing to plan a sync from a partial file list.");
  }
  if (listed.files !== undefined) {
    if (!Array.isArray(listed.files)) {
      throw new Error("inspect_site returned a malformed files list; refusing to plan a sync.");
    }
    const files = new Map(listed.files.map((file) => [file.path, file]));
    assertFileCount(files.size, listed.sourceBudget?.files, "sourceBudget.files");
    return { files, budget: listed.sourceBudget };
  }
  if (!listed.source || typeof listed.source !== "object" || Array.isArray(listed.source)) {
    throw new Error("inspect_site returned neither files nor a source summary; refusing to plan a sync.");
  }
  const files = new Map();
  let after;
  let pageFileCount;
  for (;;) {
    const page = await callTool("inspect_site", { siteId, pathPrefix: "", ...(after !== undefined ? { after } : {}) });
    if (page.isError) throw new Error(`inspect_site: ${page.error} ${page.message ?? ""}`);
    if (page.listingIncomplete || page.hasMore) {
      throw new Error("inspect_site listed only part of the draft; refusing to plan a sync from a partial file list.");
    }
    if (!Array.isArray(page.files)) {
      throw new Error("inspect_site did not return a file list for pathPrefix ''.");
    }
    if (page.fileCount !== undefined) {
      if (!Number.isInteger(page.fileCount)) {
        throw new Error(`inspect_site returned an invalid fileCount (${page.fileCount}); refusing to plan a sync.`);
      }
      if (pageFileCount !== undefined && page.fileCount !== pageFileCount) {
        throw new Error(`inspect_site fileCount changed during pagination (${pageFileCount} -> ${page.fileCount}); refusing to plan a sync.`);
      }
      pageFileCount = page.fileCount;
    }
    for (const file of page.files) files.set(file.path, file);
    if (page.nextAfter === undefined) break;
    if (typeof page.nextAfter !== "string" || page.nextAfter.length === 0) {
      throw new Error("inspect_site returned an invalid nextAfter cursor; refusing to plan a sync.");
    }
    if (page.files.length === 0) {
      throw new Error(`inspect_site returned an empty page with continuation cursor ${page.nextAfter}; refusing to plan a sync.`);
    }
    if (after !== undefined && !(page.nextAfter > after)) {
      throw new Error(`inspect_site pagination cursor did not advance (${after} -> ${page.nextAfter}); refusing to plan a sync.`);
    }
    after = page.nextAfter;
  }
  assertFileCount(files.size, listed.source.fileCount, "source.fileCount");
  assertFileCount(files.size, pageFileCount, "page.fileCount");
  assertFileCount(files.size, listed.sourceBudget?.files, "sourceBudget.files");
  return { files, budget: listed.sourceBudget };
}

// Reads files that exist on the draft. A multi-path read returns at most 64 KiB and lists the rest in
// truncatedPaths, so any file it leaves out is read again alone, which always returns it whole. A file
// that still can't be read stops the sync rather than being overwritten without its revision.
async function readFiles(siteId, paths) {
  const found = new Map();
  const read = async (group) => {
    const result = await tool("inspect_site", { siteId, paths: group });
    if (result.isError) throw new Error(`inspect_site: ${result.error} ${result.message ?? ""}`);
    for (const file of result.files) if (typeof file.content === "string") found.set(file.path, file);
  };
  for (let start = 0; start < paths.length; start += 6) await read(paths.slice(start, start + 6));
  const missed = paths.filter((path) => !found.has(path));
  for (const path of missed) await read([path]);
  const unread = paths.filter((path) => !found.has(path));
  if (unread.length) throw new Error(`Could not read ${unread.join(", ")} from the draft; refusing to overwrite without their revisions.`);
  return Object.assign(found, { reread: missed.length });
}

// Every committed version of a path. A draft file that equals one (a release, or a branch the gallery once
// synced) is untouched, so the sync may replace or remove it; anything else was customized on the draft.
// Not --all: stashes and tool checkpoints hold unreviewed snapshots, which must never count as released.
const released = (path) =>
  new Set(
    execFileSync("git", ["log", "--branches", "--tags", "--remotes", "--format=%H", "--", path], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter(Boolean)
      .flatMap((commit) => {
        try {
          return [execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 24 })];
        } catch {
          return [];
        }
      }),
  );

// Site Boulder requires a message, intent and feedback on every source edit. A script observes no reaction.
const described = (message, intent) => ({ message, intent, feedback: "unknown" });

// Upgrading to a new release replaces only files that are untouched copies of a committed version
// (identical to that file on a branch, tag or remote here). A customized file stops the sync instead.
async function upgrade(siteId, batch, version, conflicts = []) {
  const read = await readFiles(siteId, conflicts.map(({ path }) => path));
  const contents = new Map([...read].map(([path, file]) => [path, file.content]));
  const customized = conflicts.filter(({ path, reason }) => reason !== "differs" || !released(path).has(contents.get(path)));
  if (customized.length) throw new Error(`Not overwriting customized files: ${customized.map(({ path }) => path).join(", ")}. Merge them by hand or pass them to registry_add as keep.`);
  console.log(`upgrading ${conflicts.map(({ path }) => path).join(", ")} (untouched copies of a committed version)`);
  const replace = conflicts.map(({ path, current }) => ({ path, expectedFileId: current.fileId, expectedRevision: current.revision }));
  return tool("registry_add", { siteId, ...described(`Updated gallery blocks to Astro Blocks ${version} so the gallery shows the released files.`, "update"), items: batch, version, replace });
}

async function sites() {
  const listed = await tool("list_sites", { ...(option("--query") && { query: option("--query") }), limit: 50 });
  if (listed.isError) throw new Error(`list_sites: ${listed.error} ${listed.message ?? ""}`);
  for (const site of listed.sites) console.log([site.id, site.name, site.slug, site.status].filter(Boolean).join("  "));
  console.log(`${listed.sites.length} site(s)${listed.hasMore ? ", more not shown" : ""}.`);
}

async function sync() {
  const dryRun = flag("--dry-run");
  const approveMedia = flag("--approve-media");
  const reconcileMedia = flag("--reconcile-media-map");
  const previewFile = flag("--media-preview-file") ? await galleryPreviewFilePath(option("--media-preview-file")) : undefined;
  const fixtures = await readGalleryMedia(root);
  if (reconcileMedia && (!approveMedia || !fixtures.length)) throw new Error("--reconcile-media-map requires an approved, non-empty fixture manifest.");
  if (approveMedia && !option("--site")) throw new Error("--approve-media requires an explicit existing --site.");
  if (fixtures.length && !dryRun && !approveMedia) {
    throw new Error("Media sync requires --approve-media after the owner approves the exact files for public use.");
  }
  const catalog = JSON.parse(await readFile(join(root, "src/data/catalog.json"), "utf8"));
  let siteId = option("--site");
  if (!siteId && dryRun) throw new Error("--dry-run needs an existing --site; it never creates a draft.");
  if (!siteId) {
    const name = option("--create");
    if (!name) throw new Error("Pass --site <id> or --create <name>.");
    const brief = `The public gallery for Astro Blocks, an open-source library of Astro sections (${catalog.repository}). Visitors are Astro developers and Site Boulder customers choosing blocks. Primary action: open a block and see it live. Built from the canonical repository by scripts/gallery-sync.mjs.`;
    const created = await phase("create", () => tool("create_site", { name, brief }));
    if (!created.site) throw new Error(`create_site: ${created.error} ${created.message ?? ""}`);
    siteId = created.site.id;
    console.log(`${created.replayed ? "Found" : "Created"} draft ${created.site.name} (${siteId}).`);
  }

  const recordPath = join(dirname(tokenFile), `media-map-${sha256(JSON.stringify([mcpUrl.href, siteId]))}.json`);

  // Install every block, the type pairings and styles the canvases load and the font items the type specimens link; the draft
  // keeps its own tokens. Font items are text stylesheets only: their WOFF2 binaries come from the platform's pack.
  const installs = catalog.items.filter(({ name, usage }) => (usage && name !== "tokens") || /^(pairing|style|font)-/.test(name));
  // registry_add installs each item with its dependencies: at most four items and eight written files per call, and
  // files already identical on the draft don't count. So dependencies go first (fonts before the pairings that load
  // them), and a batch counts every file its items bring that no earlier batch wrote.
  const byName = new Map(catalog.items.map((item) => [item.name, item]));
  const closure = (name, seen = new Set()) => {
    if (seen.has(name) || !byName.has(name)) return seen;
    seen.add(name);
    for (const dependency of byName.get(name).dependencies ?? []) closure(dependency, seen);
    return seen;
  };
  const installing = new Set(installs.map(({ name }) => name));
  const ordered = [];
  const placed = new Set();
  const place = (name) => {
    if (placed.has(name)) return;
    placed.add(name);
    for (const dependency of byName.get(name).dependencies ?? []) if (installing.has(dependency)) place(dependency);
    ordered.push(name);
  };
  for (const { name } of installs) place(name);
  const batches = [];
  const written = new Set();
  for (const name of ordered) {
    const fresh = [...closure(name)].flatMap((item) => byName.get(item).files).filter(({ target }) => !written.has(target));
    const last = batches.at(-1);
    const merged = last && new Map([...last.files, ...fresh.map((file) => [file.target, file])]);
    if (last && last.items.length < maxAddItems && merged.size <= maxAddWrites && [...merged.values()].reduce((sum, file) => sum + file.bytes, 0) <= 100 * 1024) {
      last.items.push(name);
      last.files = merged;
    } else batches.push({ items: [name], files: new Map(fresh.map((file) => [file.target, file])) });
    for (const { target } of fresh) written.add(target);
  }
  console.log(`registry: ${installs.length} items in ${batches.length} registry_add calls, at most ${Math.max(...batches.map(({ files }) => files.size))} new files each.`);
  // Plan before writing anything. Draft writes check the file count and refuse a file or an install over
  // 128 KiB, but not the total: the build checks that, so a sync over the budget would write every file
  // and leave a draft that won't build, and an oversized file or item would fail after earlier writes
  // landed. For the total, only the final size matters, since nothing builds mid-sync. The build also
  // caps the JSON-encoded source at 64,000 bytes over the budget; this gallery's escaping adds about 6%,
  // below the 8% that would make that cap bind first. Sizes come from the draft's real files and this
  // checkout.
  if (fixtures.length && dryRun) console.log(`gallery media: ${fixtures.length} locally verified; dry run skips media calls.`);
  const paths = await manifest();
  const sourceInputs = new Map(paths.filter((path) => path !== galleryMediaUrls).map((path) => [path, join(root, source(path))]));
  const managedSources = [...sourceInputs.values()];
  if (previewFile) await galleryPreviewFilePath(previewFile, managedSources);
  const plan = await phase("plan", async () => {
    const listing = await draftListing(siteId);
    const managed = [...new Set([...installs.flatMap(({ files }) => files.map(({ target }) => target)), ...paths])];
    const present = managed.filter((path) => listing.files.has(path));
    const leaving = retired.filter((path) => listing.files.has(path) && !managed.includes(path));
    const current = await readFiles(siteId, [...present, ...leaving]);
    const currentMedia = current.get(galleryMediaUrls);
    const previousMap = currentMedia && galleryMediaMapping(currentMedia.content);
    if (currentMedia && !previousMap && (!fixtures.length || !reconcileMedia)) {
      throw new Error(`${galleryMediaUrls} is malformed; repair it or explicitly reconcile it with approved fixtures. No gallery files were written.`);
    }
    const expectedMap = fixtures.length && currentMedia ? await readMediaMapRecord(recordPath) : null;
    const unownedMedia = Boolean(fixtures.length && currentMedia &&
      (!expectedMap || Object.entries(mediaMapRecord(siteId, currentMedia)).some(([key, value]) => expectedMap[key] !== value)));
    if (unownedMedia && !dryRun && !reconcileMedia) {
      throw new Error(`${galleryMediaUrls} differs from the last local sync record or has no record. Use --reconcile-media-map to review the diff before replacement. No gallery files were written.`);
    }
    const plannedMedia = fixtures.length
      ? serializeGalleryMedia(reserveGalleryMedia(fixtures), (currentMedia?.revision ?? 0) + 1)
      : currentMedia?.content ?? nextGalleryMediaSource(undefined, new Map());
    const next = new Map();
    for (const { files } of installs) for (const { target, bytes: size } of files) next.set(target, size);
    // The write phase sends exactly these contents, so a file edited mid-sync can't slip past the checks.
    const contents = new Map();
    for (const path of paths) {
      contents.set(path, path === galleryMediaUrls ? plannedMedia : await readFile(sourceInputs.get(path), "utf8"));
      next.set(path, bytes(contents.get(path)));
    }
    const removed = [...present, ...leaving].reduce((sum, path) => sum + bytes(current.get(path).content), 0);
    const projected = listing.budget.bytes - removed + [...next.values()].reduce((sum, size) => sum + size, 0);
    // Writes check the file count as they land and retired files go last, so the count peaks just before.
    const peak = listing.files.size + managed.filter((path) => !listing.files.has(path)).length;
    const files = peak - leaving.length;
    console.log(
      `plan: read ${present.length} managed files${leaving.length ? ` and ${leaving.length} retired` : ""} (${current.reread} needed a second read); source ${listing.budget.bytes} of ${listing.budget.limitBytes} bytes now, ${projected} after this sync; ${files} of ${listing.budget.limitFiles} files${leaving.length ? ` (${peak} before the retired go)` : ""}.`,
    );
    const edited = leaving.filter((path) => !released(path).has(current.get(path).content));
    const customized = guardedRoutes.filter((path) => {
      const draft = current.get(path)?.content;
      return draft !== undefined && draft !== contents.get(path) && !starterCopies[path]?.has(sha256(draft)) && !released(source(path)).has(draft);
    });
    // Guard both the version and the bytes from planning through the revisioned write.
    const guarded = new Map([...guardedRoutes, galleryMediaUrls].filter((path) => current.has(path)).map((path) => [path, current.get(path)]));
    // Each registry_add call writes its items' new closure files, and one item's closure can't be split across
    // calls; edit_site writes gallery files one by one at most.
    const oversized = [
      ...batches.map(({ items, files }) => [`registry_add ${items.join(", ")}`, [...files.values()].reduce((sum, file) => sum + file.bytes, 0), files.size]),
      ...paths.map((path) => [path, next.get(path), 1]),
    ]
      .filter(([, size, count]) => size > maxFileBytes || count > maxAddWrites)
      .map(([what, size, count]) => `${what} (${count > 1 ? `${count} files, ` : ""}${size} bytes)`);
    const problems = [
      projected > listing.budget.limitBytes && `it needs ${projected - listing.budget.limitBytes} bytes more than the draft's ${listing.budget.limitBytes}-byte source budget`,
      peak > listing.budget.limitFiles && `it needs ${peak} files${leaving.length ? " before the retired ones go" : ""} and the draft allows ${listing.budget.limitFiles}`,
      oversized.length && `the platform refuses a file over ${maxFileBytes} bytes and a registry_add call over ${maxAddWrites} files or ${maxFileBytes} bytes, so ${oversized.join(", ")} would fail after earlier writes landed`,
      edited.length && `${edited.join(", ")} changed on the draft after a release synced it, so the sync won't remove it; merge or delete it by hand`,
      customized.length && `${customized.join(", ")} on the draft is neither a starter copy nor a committed gallery version, so the sync won't replace it; merge it by hand`,
    ].filter(Boolean);
    if (problems.length) throw new Error(`This sync can't land: ${problems.join("; ")}. No registry or gallery files were written.`);
    // Removed with the revision read here, so a change made after planning fails the delete instead of being lost.
    const retire = leaving.map((path) => ({ path, expectedRevision: current.get(path).revision, expectedFileId: current.get(path).fileId }));
    return { listing, contents, retire, guarded, unownedMedia };
  });

  let recheckMedia;
  if (fixtures.length && !dryRun) {
    const readMedia = await openGalleryMediaReader(tool, siteId, { previewFile, mcpUrl, managedSources });
    const urls = await phase("media", () => syncGalleryMedia(tool, siteId, fixtures, approveMedia, readMedia));
    recheckMedia = () => Promise.all(fixtures.map((fixture) => verifyGalleryMediaBytes(readMedia, urls.get(fixture.path), fixture)));
    const previous = plan.guarded.get(galleryMediaUrls);
    if (plan.unownedMedia) printGalleryMediaDiff(previous, urls);
    plan.contents.set(galleryMediaUrls, nextGalleryMediaSource(previous, urls));
  }

  if (!dryRun)
    await phase("registry", async () => {
      for (const { items: batch } of batches) {
        let added = await tool("registry_add", { siteId, ...described(`Installed blocks from Astro Blocks ${catalog.version} so the gallery shows the released files.`, "extend"), items: batch, version: catalog.version });
        if (added.isError && added.error === "registry_conflict") added = await upgrade(siteId, batch, catalog.version, added.conflicts);
        if (added.isError) throw new Error(`registry_add ${batch.join(", ")}: ${added.error} ${added.message ?? ""} ${JSON.stringify(added.conflicts ?? added.available ?? "")}`);
        const written = added.files.filter(({ status }) => status !== "identical");
        console.log(`registry_add ${batch.join(", ")}: ${added.status}${written.length ? ` (${written.map(({ path, status }) => `${status} ${path}`).join(", ")})` : ""}`);
      }
    });

  const current = await phase("read", () => readFiles(siteId, paths.filter((path) => plan.listing.files.has(path))));
  const writes = [];
  let adoptedMedia;
  for (const path of paths) {
    if (path === galleryMediaUrls && !fixtures.length && plan.listing.files.has(path)) continue;
    const content = plan.contents.get(path);
    const existing = current.get(path);
    const planned = plan.guarded.get(path);
    if (planned && (existing?.content !== planned.content || existing.revision !== planned.revision || existing.fileId !== planned.fileId))
      throw new Error(`${path} changed on the draft after planning; rerun the sync. No gallery files were written.`);
    if (existing?.content === content) {
      if (path === galleryMediaUrls && plan.unownedMedia) adoptedMedia = existing;
      continue;
    }
    writes.push(existing ? { path, content, expectedRevision: existing.revision, expectedFileId: existing.fileId } : { path, content, expectedRevision: 0 });
  }
  console.log(`${paths.length} gallery files: ${writes.length} ${dryRun ? "possible writes" : "to write"}, ${paths.length - writes.length} unchanged${plan.retire.length ? `; ${plan.retire.length} retired to remove` : ""}.`);
  if (dryRun) {
    for (const { path, expectedRevision } of writes) {
      const action = path === galleryMediaUrls && expectedRevision && fixtures.length ? "possible update (dry run)" : expectedRevision ? "update" : "create";
      console.log(`  ${action} ${path}`);
    }
    for (const { path } of plan.retire) console.log(`  delete ${path} (an untouched copy of a committed version)`);
    for (const { items, files } of batches) console.log(`  registry_add ${items.join(", ")} (${files.size} files not yet written this run)`);
    return;
  }
  await phase("write", async () => {
    // Even without a resolver edit, registry work can change the bytes at a mapped URL.
    await recheckMedia?.();
    let batch = [];
    const flush = async () => {
      if (!batch.length) return;
      const write = batch.find(({ path }) => path === galleryMediaUrls);
      const saved = await tool("edit_site", { siteId, ...described(`Synced gallery pages and data with Astro Blocks ${catalog.version}.`, "update"), change: { type: "files", files: batch } });
      if (saved.isError) throw new Error(`edit_site: ${saved.error} ${saved.message ?? ""} ${JSON.stringify(saved.path ?? saved.current ?? "")}`);
      if (write) {
        const file = saved.files.find(({ path }) => path === galleryMediaUrls);
        if (!file?.fileId || file.revision !== write.expectedRevision + 1 || (write.expectedFileId && file.fileId !== write.expectedFileId)) {
          throw new Error("Site Boulder did not confirm the media map revision. Inspect the draft and reconcile the mapping before retrying.");
        }
        await saveMediaMapRecord(recordPath, mediaMapRecord(siteId, { ...file, content: write.content }));
      }
      console.log(`edit_site: saved ${saved.files.map(({ path }) => path).join(", ")}`);
      batch = [];
    };
    for (const file of writes) {
      if (batch.length === 8 || batch.reduce((sum, { content }) => sum + bytes(content), 0) + bytes(file.content) > maxBatchBytes) await flush();
      batch.push(file);
    }
    await flush();
    if (adoptedMedia) await saveMediaMapRecord(recordPath, mediaMapRecord(siteId, adoptedMedia));
    // Retired files go last, once the files that replace them are saved.
    if (plan.retire.length) {
      const deleted = await tool("edit_site", { siteId, ...described(`Removed gallery files that Astro Blocks ${catalog.version} no longer ships.`, "remove"), change: { type: "delete", files: plan.retire } });
      if (deleted.isError) throw new Error(`edit_site delete: ${deleted.error} ${deleted.message ?? ""} ${JSON.stringify(deleted.path ?? deleted.current ?? "")}`);
      console.log(`edit_site: removed ${plan.retire.map(({ path }) => path).join(", ")}`);
    }
  });

  const digest = await phase("check", async () => {
    let check = await tool("check_site", { siteId, check: { action: "start" } });
    for (let attempt = 0; check.status && !["complete", "failed", "error"].includes(check.status) && check.jobId && attempt < 40; attempt += 1) {
      await sleep(3000);
      check = await tool("check_site", { siteId, check: { action: "poll", jobId: check.jobId } });
    }
    console.log(`check_site: ${check.status ?? check.error}${check.introduced ? `, ${JSON.stringify(check.introduced).slice(0, 400)}` : ""}`);
    return check.sourceDigest;
  });

  if (flag("--preview"))
    await phase("preview", async () => {
      let preview = await tool("preview_site", { siteId, request: { action: "start", ...(digest && { sourceDigest: digest }) } });
      const settled = ({ status, isError }) => isError || status === "ready" || /failed|retry|changed|unavailable|required|limited|not_found/.test(status ?? "");
      for (let attempt = 0; preview.releaseId && !settled(preview) && attempt < 60; attempt += 1) {
        await sleep(5000);
        preview = await tool("preview_site", { siteId, request: { action: "poll", releaseId: preview.releaseId } });
      }
      console.log(`preview_site: ${[preview.status, preview.error].filter(Boolean).join(" ")}${preview.preview?.url ? ` ${preview.preview.url}` : ""}`);
      // The platform's own visual QA: 390px and 1440px captures and findings for this release.
      const captureDir = option("--capture");
      if (!captureDir || preview.status !== "ready") return;
      let capture;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        capture = await tool("preview_site", { siteId, request: { action: "poll", releaseId: preview.releaseId, capture: true } });
        if (capture.browser?.status !== "pending") break;
        await sleep(5000);
      }
      await mkdir(captureDir, { recursive: true });
      // Clear this script's previous capture, so an earlier release's images never sit beside a new capture.json.
      for (const name of await readdir(captureDir))
        if (name === "capture.json" || /^preview-[\w-]+\.(jpeg|jpg|png|webp)$/.test(name)) await rm(join(captureDir, name), { force: true });
      for (const [index, image] of capture.images.entries())
        await writeFile(join(captureDir, `preview-${capture.browser?.widths?.[index] ?? index}.${image.mimeType.split("/")[1]}`), Buffer.from(image.data, "base64"));
      await writeFile(join(captureDir, "capture.json"), `${JSON.stringify(capture.browser ?? { error: capture.error }, null, 2)}\n`);
      const { status, releaseId, pages = [], warnings = [] } = capture.browser ?? {};
      console.log(`capture: ${status ?? capture.error} ${releaseId ?? ""}; ${pages.map(({ width, httpStatus, title }) => `${width}px ${httpStatus} "${title}"`).join(", ")}`);
      console.log(`capture warnings (${warnings.length}): ${warnings.map(({ width, message }) => `${width}px ${message}`).join(" | ") || "none"}`);
      console.log(`saved ${capture.images.length} image(s) and capture.json to ${captureDir}`);
    });
  console.log(JSON.stringify({ siteId, ...receipt }, null, 2));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === await realpath(process.argv[1]).catch(() => undefined)) {
  if (command === "login") await login();
  else if (command === "sites") await sites();
  else if (command === "sync") await sync();
  else {
    console.log(
      "Usage: node scripts/gallery-sync.mjs login --mcp <url> [--media] [--resume | --code-url <redirected url>]\n       node scripts/gallery-sync.mjs sites --mcp <url> [--query <name>]\n       node scripts/gallery-sync.mjs sync --mcp <url> [--site <id> | --create <name>] [--preview [--capture <dir>]] [--approve-media [--media-preview-file <file>] [--reconcile-media-map]] [--dry-run]",
    );
    process.exitCode = 1;
  }
}
