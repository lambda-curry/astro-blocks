import node from "@astrojs/node";
import { defineConfig } from "astro/config";

// The workbench renders on demand, like a Site Boulder draft, so the gallery's
// ?theme= and ?category= links work without client JavaScript in both places.
// Homepage card stills come from public/ here, so a release can be previewed before its tag exists. The hosted gallery
// has its own config and loads them from the release tag on jsDelivr. To try that locally, set it empty in the shell
// (`PUBLIC_GALLERY_STILLS= npm run build`); .env files load after this line, so they can't override it.
process.env.PUBLIC_GALLERY_STILLS ??= "/gallery/thumbs";

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  devToolbar: { enabled: false },
});
