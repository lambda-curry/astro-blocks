# Astro Blocks gallery

- **Visitor and first action:** Astro developers and AI-assisted site owners deciding whether a block fits their site. First action: open a block and see it live in their kind of theme.
- **Thesis:** a quiet, precise frame that lets eighteen very different blocks be the color in the room. The gallery chrome is built from the registry's own blocks.
- **Signature move:** every card and preview is the real block running live (scaled iframes at 1280px and 390px), restyled in place by four token themes: Stock (exactly an install) and three that pair a demo palette with a type pairing from `src/styles/pairings/` (Editorial, Product, Warm). Theme labels name the pairing, so a styled preview never passes for stock.
- **Type:** Geist for display and body on the gallery's own pages, embedded in `src/styles/gallery-fonts.css` (Latin, variable, no third-party request) with a system grotesk fallback; display weight 650 at -0.035em. Live previews never load it, so each block shows on the registry's token defaults. Code and item names in the platform monospace stack.
- **Palette roles:** paper white `#f7f7f3` background, `#ebebe4` surface, near-black `#151514` text, `#595954` muted, ultramarine `#3434e0` accent with white on accent. 2px near-black rules mark categories.
- **Homepage order:** typographic hero with install facts; install for any Astro project and for Site Boulder; the catalog by category with theme switch and search; "Optional by design" principles.
- **Imagery:** only the original SVG artworks in `public/gallery/` and the blocks themselves. No third-party images or screenshots.
- **Invariants:** previews fill their column edge to edge (Frame scales to the column, never past the device's real size), one h1 per page, 44px targets, visible focus, no horizontal overflow at 390px, no client JavaScript required to read or navigate (search, copy and in-place theme switching are enhancements).
