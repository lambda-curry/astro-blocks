# Named examples

A named example is a runnable composition of registry items: a ready starting point for a common visitor job. It is not
installable itself: you install its `dependencies`, paste its usage into a page, and edit the markup, props and scoped
CSS there. The first one is `workshop-services-recipe`, which uses `annotated-figure`, `button`, `choice-group` and
`field`. Its visitor job is "choose a service → prefilled request", for a request-led service business (a repair shop,
studio or trade) with a few services. Its avoid rule says when not to use it, for example a come-or-call clinic with no
request.

## Files

- `examples.json`: what an agent needs to choose an example: the visitor job, visual intent, when to use or avoid it,
  assets, rail and placement, responsive behaviour, customize knobs, and what it composes with.
- `src/components/examples/recipes/<id>.astro`: the single source. The gallery canvas renders this file directly.
  `scripts/build-registry.mjs` derives `usage` from it by rewriting `../../blocks/` and `../../ui/` to the paths used from
  `src/pages/`.

## What `build-registry` emits and enforces

- `src/data/catalog.json` gets `examples[]`: the entry from `examples.json`, plus `usage`, `sourcePath`, `sourceSha256`
  (the hash of `usage`), `fileSha256` (the hash of the source file), `bytes`, `preview` routes, and
  `sourceRef = astro-blocks@<version>#example/<id>@<sourceSha256[0:12]>`. Item entries are unchanged.
- `src/data/gallery-examples.json` is the same list without `usage`.
- `ExampleRecipe.astro` and `ExampleUsage.astro` are generated, so the gallery renders the exact source and shows it.
- An example may import only files its dependency closure installs, and every listed dependency must be imported.
- Every `--token` named in `customize` must be set in the source, and every `--ex-*` knob the source sets must be named.
- `pairsWith` names must be registry items. Preview themes must be gallery themes.
- `assets.requiresPhotos: false` forbids photo loads: `<img>`, `<picture>`, a `poster` attribute, or any image resource
  (SVG `<image>`, `<source>`, `url()`, `image-set()`) that is remote, a raster file or a non-SVG data URI. Links,
  `url(#gradient)` and `data:image/svg+xml` diagrams are fine.
- Usage stays under 24 KiB.
- `--check` fails when the catalog no longer matches the source, so a gallery preview and the usage an agent receives
  cannot drift apart.

## Routes

- `/examples/<id>`: the metadata, desktop and phone frames, the customize knobs, the install command and the usage.
- `/canvas/example/<id>?theme=<preview theme>`: the bare runnable view, for frames and captures.

## Reaching Site Boulder

The gallery shows examples as soon as they land. Site Boulder's MCP (`registry_search`, `registry_view` and the
pre-DESIGN.md shortlist) offers them only after its registry sync reads `catalog.examples`. That platform change is
separate and not part of this repository.
