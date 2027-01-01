# Astro Blocks — agent guide

Astro Blocks is a shadcn-compatible **source registry** of native `.astro` website sections. Installing an item copies ordinary, editable source into a project. Nothing stays linked to the registry: no runtime package, no updates pushed later.

## Using blocks in a site

- **The registry is optional.** Design for the site first: its audience, material and thesis. Reach for a block only when it is the fastest route to the structure you already want.
- After adding a block, the copy belongs to the site. Change its markup, styles and behavior freely. Compose blocks, cut parts you don't need, or write an original component when that fits better. Never measure success by how many blocks a site uses.
- Blocks read the site's semantic tokens (`--color-*`, `--font-*`, `--step-*`, `--space-*`, `--radius-*`). Restyle through the site's theme before editing a block's CSS. Keep the site's own tokens, CMS hooks, content and footer credit.
- A site with no type direction can install `font-*` families (one small stylesheet each, loading pinned WOFF2 by sha256) or one `pairing-*` token sheet matched to the site's display, reading and UI roles; see [`docs/type-pairings.md`](docs/type-pairings.md). A site with no direction at all can instead install one whole-site `style-*` item, which sets every token from `[data-style]`; see [`docs/site-styles.md`](docs/site-styles.md). Install through the registry, never by retyping a file, and never embed font bytes in source. Installs stay on `system-ui` unless a site opts in.
- Each catalog item states `useWhen` and `avoidWhen`. Respect `avoidWhen`; it encodes the taste judgment behind the item.

## Layout

- `registry.json`: the canonical shadcn registry. Every item is `registry:item` with `registry:file` targets equal to their repository paths, so relative imports work identically here and after install.
- `src/components/blocks/`: sections (headers, heroes, walkthroughs, features, content, footers). `src/components/ui/`: primitives. `src/styles/tokens.css`: the token contract.
- Composed pages are optional gallery inspiration, never registry items. Add one only when its art direction is exceptional; the blocks come first. The Lake weekend decision guide was retired from the gallery and stays at tag `v0.1.4`.
- `src/components/examples/<item>.astro`: one usage example per item. The gallery renders it live and shows it as the usage code, so docs cannot drift from the preview.
- `src/pages/`, `src/components/gallery/`, `src/styles/gallery-*.css`, `src/data/`: the gallery site, synced to a Site Boulder draft. `hosted/` holds gallery files that import the draft's EmDash runtime, such as its `[slug].astro` (Starter v14's CMS route plus the example-link fallback); the sync writes each without the `hosted/` prefix, and the local site never builds them.
- Generated, never hand-edited: `public/fonts/*.css`, `src/data/font-pack.json` and the `font-*` entries in `registry.json` (`scripts/build-fonts.mjs`), `public/r/*.json` (`shadcn build`), `src/data/catalog.json` (props, slots, usage and hashes derived from source, which Site Boulder's registry reads), `src/data/gallery-catalog.json` (the same without usage or props, which the gallery reads; its block pages show each example's own source), `src/data/gallery-props.json` (each item's props, types and slots, which only its block page reads), and the homepage card stills: `public/gallery/thumbs/<theme>/<name>.webp` and `src/data/gallery-thumbnails.json` (`npm run thumbnails`). The hosted gallery loads each still from its release tag on jsDelivr (`cdn.jsdelivr.net/gh/lambda-curry/astro-blocks@v<version>/…`), never from the media library; a card falls back to its live canvas when a still is missing or fails to load, and block pages always stay live.

## Conventions the build enforces

`npm run registry` regenerates outputs. `npm run check` fails if they are stale or if:

- a file is not a Site Boulder authorable path. Use `.astro` components and `.css` only, with no `.ts` or `.js` files.
- an item imports a file that neither it nor its dependencies install;
- a token is read without a fallback, or with a fallback different from `tokens.css`;
- a file lacks its one-line attribution banner, or an item lacks an example, `useWhen`, `avoidWhen` or tags;
- a dependency is not pinned as `lambda-curry/astro-blocks/<item>#v<package version>`;
- a file the gallery sync ships (`manifest()` in `scripts/gallery-sync.mjs`) is over 128 KiB, which the platform refuses. The check prints the largest one and its size.

Design rules the build cannot check:

- Lay out with container queries, so a block adapts to the column it is placed in.
- Use no client JavaScript unless the platform cannot do it. The popover attribute, `<details>` and CSS cover menus and disclosure.
- Give every target at least 44px, including brand links, and keep visible focus. A ring inside a clipping card needs a negative offset. Respect `prefers-reduced-motion` through `--duration`. Use one `h1` per page; heroes expose `headingLevel`.
- Assume no site reset. Set `overflow-wrap: anywhere` on a block's root, so a pasted URL or email wraps instead of overflowing (`break-word` doesn't shrink flex or grid items). Set `box-sizing: border-box` on any box whose size and padding or border share an axis, such as a 44px target with block padding.
- Nest shapes concentrically. A container's radius is its children's radius plus the inset between them, and it stays square when the theme is square, whether written as `0` or `0px`. Use the guarded pattern in `HeaderFloating.astro`, `calc(r + min(inset, r * 100))`, never a bare `radius + constant`.
- Props carry content (agents fill them reliably). Slots carry rich media.
- Before changing a block's defaults, follow [`docs/quality-playbook.md`](docs/quality-playbook.md) and update its row in [`docs/blocks-audit.md`](docs/blocks-audit.md).

## Commands

```sh
npm ci
npm run dev          # workbench and gallery at http://localhost:4321
npm run fonts        # regenerate font stylesheets, font-pack.json and font-* items (--check / --hydrate)
npm run registry     # validate, shadcn build, derive catalog
npm run check        # generated files current + astro check
npm run validate     # shadcn registry validate
npm run shots -- --themes default,paper,ink --sheet --interact --stress   # 390/1440 renders, contact sheets, focus/target/menu/overflow, touching or clipped display text and undecoded images into qa/ (dev server running; --widths 390,768,1024,1440 for the tablet steps)
npm run thumbnails -- --base http://localhost:4321   # homepage card stills for every theme (~3 min) from a production build (npm run build, then node dist/server/entry.mjs); --verify after tagging
```

Release: set `version` in `package.json`, update every `#v…` ref (registry.json dependencies and the README's commands) and changed `meta.version` in `registry.json`, run `npm run registry`, then `npm run thumbnails` against a production build of the release so the homepage stills match it (only changed cards produce new bytes), merge, then tag `v<version>` and run `npm run thumbnails -- --verify`, which fetches every still from the tag on jsDelivr, checks its bytes and warms the cache. Site Boulder pins a release with its own reviewed `sync-astro-blocks.mjs --ref v<version>`.

Release checklist (site-only gallery sync follows the platform pin; record gallery status separately if blocked):
1. **Tagged source:** merge release PR and push tag `v<version>`.
2. **Pinned registry verified:** merge and deploy Site Boulder's `sync-astro-blocks.mjs --ref v<version>` pin and confirm live MCP serves that version.
3. **Sync gallery draft at same tag:** run `gallery-sync.mjs` (`--dry-run` preflight, then sync with approved media) from the exact `v<version>` checkout.
4. **Preview/QA:** check hosted `check_site` and `preview_site`, then verify desktop/mobile content, changed components, typography, and approved assets.
5. **Authorized gallery publish:** publish the verified gallery preview through authorized owner/operator access (never bypass publish scope; hand off ready preview + evidence if owner connector action is required).
6. **Live verification:** confirm the public version marker and rendered content on the live gallery URL, and confirm the prior last-good rollback release ID in the authorized release interface.

## Testing

- Before adding a check, answer four questions:
  1. What contract does it protect?
  2. What plausible defect would it catch that nothing else does?
  3. Is this the cheapest layer that can observe it?
  4. Would it survive a legitimate refactor?
- Add a rule to `scripts/build-registry.mjs` only when breaking it breaks installs or consumers. Taste stays with the [quality playbook](docs/quality-playbook.md).
- **CI** (`check.yml`) runs `npm run check`, `npm run validate` and `astro build`.
- **On demand**, run `npm run shots` (see Commands) before changing a block's defaults or tokens, and `node scripts/shots-probe.mjs` plus `--self-test` after changing its image or display-text checks, `CHROME_PATH=<chromium> node --test scripts/shared-icons.test.mjs` after changing the drawn arrows in `Button`, `NavDrawer` or `Pager` (`SHARED_ICONS_BROWSERS=chromium,webkit` adds WebKit), and `node scripts/cut-edges-probe.mjs` after changing `cut-edges.css`: it measures notch, tear-line and shadow pixels in Chromium and WebKit, in every reading direction, as written and as the hosted build lowers it (`--css <file>` checks another copy).
- Every site that installs a block faces Site Boulder's hosted `check_site`, which runs `astro check` with Cloudflare's Workers types. Their `Element.append` shadows the DOM's, so move nodes with `appendChild` in client scripts.
- Retire a check only after its replacement fails on the same defect, and say which check now owns it.
- TypeScript stays on 6.x: `astro check` (`@astrojs/check` 0.9.x) needs TypeScript's JavaScript API and doesn't support TypeScript 7. Revisit when it does.

## Gallery sync

The gallery is a private Site Boulder draft built only through the customer MCP tools: `registry_add` installs the blocks (pinned to this version), and revisioned `edit_site` batches write the gallery files listed in `scripts/gallery-sync.mjs`. Repeat runs write only what changed, remove retired gallery files that are still untouched copies, and leave the draft its own `Base.astro` and `tokens.css`.

Raster fixtures live in `public/gallery/` and must be listed explicitly in `gallery-media.json`. Record the local `path` (such as `/gallery/plate-one.jpg`), `sha256` of the exact bytes, `contentType`, factual `alt` (empty for decorative images), `license`, source `provenance`, `credit` (empty if none), and `approvedUse` (`public-gallery` after the owner has approved public use). Use JPEG, PNG, or WebP up to 2 MiB. Carry the same alt and any required visible credit in the example. Resolve its source through `src/data/gallery-media-urls.json` using the local path as the key and fallback. Keep the lookup in gallery source so registry blocks stay portable.

For a draft that uses rasters, obtain `site:media` consent on that exact site with `login --media`. Run `sync --site <id> --approve-media` after the owner explicitly approves the exact fixture bytes for public use on that site, including for a private preview. First publication can expose the entire uploaded library. Preview and publication retain their own approvals.

Preflight is limited to raster container structure and dimensions (1–8000 px per side). The owner visually verifies the exact fixture images before passing `--approve-media`. Sync downloads and verifies the SHA-256 of every returned original, including deduplicated items, then repeats those checks after registry installation, just before the first gallery edit or completing a sync with zero edits.

For unpublished drafts pass `--media-preview-file <file>` with the signed preview redirect URL saved from the site's authenticated preview flow. Use the URL containing `access` from the redirect rather than the platform bookmark or the clean URL after redirection. Save the credential in a private, regular file outside the checkout. The filesystem identity checks cover macOS path aliases. Bind-mounted aliases can evade these checks. The CLI redeems it only on the named site's draft origin and sends the resulting preview cookie only to that origin.

An empty manifest initializes a missing resolver and preserves a valid existing mapping. A non-empty manifest replaces an existing map only when its file ID, revision and content digest match the CLI's last sync record, kept beside the local login state. After manual edits or when moving to a different operator environment, `--reconcile-media-map` prints the live-to-proposed URL diff before replacing or recording the verified map. Use `--dry-run` to validate the local fixtures and estimate the mapping size without media or release-status calls. If media is starting or a duplicate has different approval metadata, resolve the existing library error before retrying.

```sh
node scripts/gallery-sync.mjs login --mcp https://siteboulder.com/api/mcp   # one browser approval; token saved to ~/.config/astro-blocks
node scripts/gallery-sync.mjs sync --mcp https://siteboulder.com/api/mcp --site <draft id> --preview
```

Bump the platform's pinned registry before syncing a new version, or `registry_add` refuses the version.
