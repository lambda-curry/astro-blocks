// Build the font catalog: one small `font-<slug>` registry item per family, each installing a text-only
// stylesheet at public/fonts/<slug>.css whose faces point at pinned WOFF2 binaries by content address,
// /_astro/sbo-fonts/<sha256>.woff2. The binaries never enter the registry or a draft. Site Boulder serves them
// from its pinned pack in preview and hydrates them into release and export; locally, --hydrate copies them
// into public/_astro/sbo-fonts/, which git ignores.
//
//   node scripts/build-fonts.mjs            fetch the pinned packages, then write public/fonts/*.css,
//                                           src/data/font-pack.json and the font-* items in registry.json
//   node scripts/build-fonts.mjs --check    fail if any of those differs from what this spec produces
//   node scripts/build-fonts.mjs --hydrate  put every pack binary and license in public/_astro/sbo-fonts/,
//                                           verified by sha256 (offline once cached)
//
// Bytes come from Fontsource's npm packages at a pinned version, through jsDelivr. Source Serif 4 and Source Sans 3
// instead pin Adobe's own unmodified release packages (`upstream`): their Reserved Font Name ‘Source’ doesn't
// survive Fontsource's per-script subsetting (OFL FAQ 2.6–2.8). src/data/font-pack.json is the lock: a face whose
// bytes differ from its recorded sha256 fails the build. To change a face, delete its entry.
// Axes, weight ranges and widths are read from each binary's fvar table, never typed by hand.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repository = "lambda-curry/astro-blocks";
const packPath = join(root, "src/data/font-pack.json");
const cacheDir = join(root, "public/_astro/sbo-fonts");

const stacks = {
  sans: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`,
  serif: `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`,
  mono: `ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`,
  condensed: `"Arial Narrow", "Roboto Condensed", ui-sans-serif, system-ui, sans-serif`,
  poster: `Impact, "Arial Black", ui-sans-serif, system-ui, sans-serif`,
  khmer: `"Noto Sans Khmer", "Khmer OS", Impact, ui-sans-serif, system-ui, sans-serif`,
};
// Which semantic token a role belongs in, for the docs snippet.
const subsetLabels = { latin: "Latin", "latin-ext": "Latin Extended", khmer: "Khmer", hebrew: "Hebrew", vietnamese: "Vietnamese", cyrillic: "Cyrillic", greek: "Greek" };
const roleToken = { display: "--font-display", body: "--font-body", reading: "--font-body", ui: "--font-body", label: "--font-label", data: "--font-label", code: "--font-label" };

// One entry per family. `cuts` names Fontsource files: a static weight ("600") or a variable axis file ("wght",
// "wdth", "opsz", "full", "year"), each in the styles listed. Every cut ships in every subset listed. An `upstream`
// family names its publisher's own WOFF2 files and LICENSE instead; each face carries every script, and `subsets`
// lists the scripts the catalog vouches for.
const families = [
  {
    slug: "barlow-condensed",
    characterWords: ["condensed", "plain", "industrial"],
    character: "condensed workshop grotesk",
    pairsWith: ["source-sans-3"],
    family: "Barlow Condensed",
    pkg: "@fontsource/barlow-condensed",
    version: "5.3.0",
    cuts: [{ file: "600", style: "normal" }, { file: "700", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display", "label"],
    stack: "condensed",
    blurb: "A condensed grotesk with the plain authority of workshop signs, fixtures and tickets.",
    tags: ["condensed", "grotesk", "signage", "industrial"],
    useWhen: "Trades, workshops, transit and venues whose own signs, tickets or stencils are condensed; headings and labels that must fit narrow columns.",
    avoidWhen: "Paragraphs and long service descriptions; brands that read soft, literary or luxurious.",
  },
  {
    slug: "archivo",
    characterWords: ["industrial", "adjustable", "precise"],
    character: "industrial variable-width grotesk",
    pairsWith: ["ibm-plex-mono"],
    family: "Archivo",
    pkg: "@fontsource-variable/archivo",
    version: "5.3.0",
    cuts: [{ file: "wdth", style: "normal" }, { file: "wdth", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display", "ui"],
    stack: "sans",
    blurb: "An industrial grotesk with a width axis, so a headline can narrow to fit its column instead of wrapping.",
    tags: ["grotesk", "variable", "width axis", "industrial"],
    useWhen: "Industrial, engineering or parts businesses where a headline's width should follow the layout; one family for both headings and UI.",
    avoidWhen: "Narrow widths in paragraphs; warm, handmade or literary voices.",
  },
  {
    slug: "fraunces",
    characterWords: ["soft", "quirky", "old style"],
    character: "soft expressive display serif",
    pairsWith: ["public-sans"],
    family: "Fraunces",
    pkg: "@fontsource-variable/fraunces",
    version: "5.3.0",
    cuts: [{ file: "full", style: "normal" }, { file: "full", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display"],
    stack: "serif",
    blurb: "A soft, old-style display serif with optical size, softness and a wonky switch for expressive headings.",
    tags: ["serif", "display", "variable", "expressive", "food"],
    useWhen: "Bakeries, confectioners, launches and craft brands with short, expressive headings over a plain text face.",
    avoidWhen: "Dense controls, small UI text or long body copy, especially at high softness; restrained finance or legal brands; price or time columns, since its figures are proportional and stay that way with tabular-nums.",
  },
  {
    slug: "instrument-serif",
    characterWords: ["narrow", "high contrast", "elegant"],
    character: "narrow high-contrast serif",
    pairsWith: ["instrument-sans"],
    family: "Instrument Serif",
    pkg: "@fontsource/instrument-serif",
    version: "5.3.0",
    cuts: [{ file: "400", style: "normal" }, { file: "400", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display"],
    stack: "serif",
    // Its small x-height reads a size smaller than a grotesk; this evens part of that out wherever the face is
    // used. Its descender-to-ascender span is 0.963 em, so 106% gives 1.02, under pairing-editorial's leadings.
    sizeAdjust: "106%",
    blurb: "A narrow, high-contrast display serif in one weight, with a true italic.",
    tags: ["serif", "display", "editorial", "italic"],
    useWhen: "Publications, studios, practices and hospitality with a few large, elegant headings or an italic quotation.",
    avoidWhen: "Small labels, body copy or many headings; anywhere bold is expected, since it has one weight.",
  },
  {
    slug: "source-serif-4",
    characterWords: ["sturdy", "editorial", "optical"],
    character: "sturdy optical reading serif",
    pairsWith: ["source-sans-3"],
    family: "Source Serif 4",
    pkg: "source-serif",
    version: "4.5.1",
    upstream: {
      license: "LICENSE.md",
      faces: [
        { file: "WOFF2/VAR/SourceSerif4Variable-Roman.ttf.woff2", style: "normal" },
        { file: "WOFF2/VAR/SourceSerif4Variable-Italic.ttf.woff2", style: "italic" },
      ],
    },
    itemVersion: "0.1.1",
    subsets: ["latin", "latin-ext"],
    roles: ["reading", "display"],
    stack: "serif",
    blurb: "A sturdy reading serif whose optical sizes tighten for headings and open up for text.",
    tags: ["serif", "reading", "variable", "optical size", "long-form"],
    useWhen: "Articles, guides, reports and institutions with substantial prose; one serif for both headings and text.",
    avoidWhen: "Sites with little reading, where the larger optical-size file buys nothing; playful or tech-forward voices.",
  },
  {
    slug: "eb-garamond",
    characterWords: ["classical", "archival", "literary"],
    character: "classical archival serif",
    pairsWith: ["public-sans"],
    family: "EB Garamond",
    pkg: "@fontsource-variable/eb-garamond",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }, { file: "wght", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["reading", "display"],
    stack: "serif",
    blurb: "A classical Garamond for archives, letters and historical material, with a graceful italic.",
    tags: ["serif", "garamond", "classical", "reading", "archive"],
    useWhen: "Archives, museums, letters, oral histories and historical societies with long reading and dated material.",
    avoidWhen: "Tiny metadata and UI labels, where its small x-height suffers; contemporary product or tech brands.",
  },
  {
    slug: "ibm-plex-mono",
    characterWords: ["neutral", "technical", "precise"],
    character: "neutral technical mono",
    pairsWith: ["archivo", "outfit"],
    family: "IBM Plex Mono",
    pkg: "@fontsource/ibm-plex-mono",
    version: "5.3.0",
    cuts: [{ file: "400", style: "normal" }, { file: "500", style: "normal" }, { file: "600", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["data", "label"],
    stack: "mono",
    blurb: "A neutral monospace for spec plates, prices, serials and short labels.",
    tags: ["mono", "data", "labels", "specs"],
    useWhen: "Specifications, schedules, prices and serial numbers that should align; short uppercase labels beside a sans or serif.",
    avoidWhen: "Paragraphs of mono text; code-heavy documentation that needs italics, where JetBrains Mono fits better.",
  },
  {
    slug: "jetbrains-mono",
    characterWords: ["technical", "clear", "code"],
    character: "code mono with distinct glyphs",
    pairsWith: ["funnel-sans"],
    family: "JetBrains Mono",
    pkg: "@fontsource-variable/jetbrains-mono",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }, { file: "wght", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["code", "data"],
    stack: "mono",
    blurb: "A code monospace with clear 0/O and 1/I/l and a full weight range in upright and italic.",
    tags: ["mono", "code", "developer", "variable"],
    useWhen: "Documentation and developer tools where code is visible content and needs several weights or italics.",
    avoidWhen: "A few simple labels or prices, where IBM Plex Mono or system mono is lighter; body copy.",
  },
  {
    slug: "public-sans",
    characterWords: ["plain", "civic", "neutral"],
    character: "quiet civic grotesk",
    pairsWith: ["fraunces", "eb-garamond"],
    family: "Public Sans",
    pkg: "@fontsource-variable/public-sans",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }, { file: "wght", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["ui", "body"],
    stack: "sans",
    blurb: "A plain, sturdy sans from civic design: forms, service links and directories read without fuss.",
    tags: ["sans", "civic", "ui", "body", "neutral"],
    useWhen: "Civic services, forms, menus and practical directories; a quiet body face under an expressive display face.",
    avoidWhen: "As the signature face when the brief calls for expressive display lettering.",
  },
  {
    slug: "source-sans-3",
    characterWords: ["humanist", "open", "plain"],
    character: "open humanist sans",
    pairsWith: ["barlow-condensed", "alegreya"],
    family: "Source Sans 3",
    pkg: "source-sans",
    version: "3.52.0",
    upstream: {
      license: "LICENSE.md",
      faces: [
        { file: "WOFF2/VF/SourceSans3VF-Upright.ttf.woff2", style: "normal" },
        { file: "WOFF2/VF/SourceSans3VF-Italic.ttf.woff2", style: "italic" },
      ],
    },
    itemVersion: "0.1.1",
    subsets: ["latin", "latin-ext"],
    roles: ["body", "ui"],
    stack: "sans",
    blurb: "A humanist sans that stays comfortable over long instructions, with a real italic.",
    tags: ["sans", "humanist", "body", "ui"],
    useWhen: "Body text and instructional flows under a condensed or serif display face; services that explain a lot.",
    avoidWhen: "Oversized neutral headlines when the brand has distinctive lettering to draw on.",
  },
  {
    slug: "outfit",
    characterWords: ["geometric", "quiet", "clean"],
    character: "quiet geometric sans",
    pairsWith: ["ibm-plex-mono"],
    family: "Outfit",
    pkg: "@fontsource-variable/outfit",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display", "ui"],
    stack: "sans",
    blurb: "A clean geometric sans with round forms, for studios, education and simple products.",
    tags: ["sans", "geometric", "display", "ui", "variable"],
    useWhen: "Studios, schools and products with simple forms; headings and navigation in one geometric voice.",
    avoidWhen: "Long reading that relies on italics, since it has none; traditional or institutional voices.",
  },
  {
    slug: "atkinson-hyperlegible-next",
    characterWords: ["legible", "humanist", "practical"],
    character: "legibility-first humanist sans",
    family: "Atkinson Hyperlegible Next",
    pkg: "@fontsource-variable/atkinson-hyperlegible-next",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }, { file: "wght", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["body", "ui", "data"],
    stack: "sans",
    blurb: "A sans drawn for low-vision readers, with letterforms that never mistake 1, I and l.",
    tags: ["sans", "accessibility", "legibility", "wayfinding", "body"],
    useWhen: "Health, wayfinding, public services and accessibility-led sites; appointment times, codes and error messages.",
    avoidWhen: "As a substitute for adequate size and contrast; luxury or expressive display.",
  },
  {
    slug: "bricolage-grotesque",
    characterWords: ["warm", "quirky", "optical"],
    character: "friendly optical grotesk",
    family: "Bricolage Grotesque",
    pkg: "@fontsource-variable/bricolage-grotesque",
    version: "5.3.0",
    cuts: [{ file: "opsz", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display", "body"],
    stack: "sans",
    blurb: "A lively grotesque in two optical sizes: a tight, inky display cut and an open text cut.",
    tags: ["grotesque", "friendly", "variable", "optical size"],
    useWhen: "A single-family identity for community, food or education when its quirky large forms earn their place.",
    avoidWhen: "Making it the automatic pick for every local business; luxury, legal or finance sites that need restraint.",
  },
  {
    slug: "zilla-slab",
    characterWords: ["sturdy", "printed", "slab"],
    character: "sturdy print slab",
    family: "Zilla Slab",
    pkg: "@fontsource/zilla-slab",
    version: "5.3.0",
    cuts: [{ file: "400", style: "normal" }, { file: "700", style: "normal" }, { file: "400", style: "italic" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display", "reading"],
    stack: "serif",
    blurb: "A sturdy slab serif with print character, for headings and reading alike.",
    tags: ["slab", "serif", "print", "workshop", "journal"],
    useWhen: "Workshops, education and illustrated journals that want sturdy print lettering in one family.",
    avoidWhen: "Narrow price columns at heavy weights; sleek tech or luxury voices; tables and dates in its default oldstyle figures (set them with font-variant-numeric: lining-nums tabular-nums).",
  },
  {
    slug: "climate-crisis",
    characterWords: ["heavy", "distorted", "poster"],
    character: "heavy deforming poster face",
    pairsWith: ["public-sans"],
    family: "Climate Crisis",
    pkg: "@fontsource-variable/climate-crisis",
    version: "5.3.0",
    cuts: [{ file: "year", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display"],
    stack: "poster",
    blurb: "A poster face whose YEAR axis melts the letters from 1979 to 2050.",
    tags: ["display", "poster", "variable", "campaign"],
    useWhen: "A campaign or event headline where the changing letterform carries the story.",
    avoidWhen: "Navigation, body copy, labels and decorative axis animation with no story behind it.",
  },
  {
    slug: "koulen",
    characterWords: ["condensed", "stiff", "poster"],
    character: "condensed Khmer poster face",
    pairsWith: ["public-sans"],
    family: "Koulen",
    pkg: "@fontsource/koulen",
    version: "5.3.0",
    cuts: [{ file: "400", style: "normal" }],
    subsets: ["latin", "khmer"],
    roles: ["display"],
    stack: "khmer",
    blurb: "A condensed poster face for Khmer and Latin headlines.",
    tags: ["display", "poster", "khmer", "condensed"],
    useWhen: "Short event or venue headlines, and Khmer-language sites that need a display face.",
    avoidWhen: "Long text; Latin Extended (it has none); prices in £ or €, en dashes, middle dots, ° and curly quotes, which its Latin face lacks; dates or numbers, since its 1 is drawn like a capital I (set them in the text face); Khmer copy nobody fluent has checked.",
  },
  {
    slug: "instrument-sans",
    characterWords: ["crisp", "neutral", "editorial"],
    character: "crisp neutral grotesk",
    pairsWith: ["instrument-serif"],
    family: "Instrument Sans",
    pkg: "@fontsource-variable/instrument-sans",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["body", "ui"],
    stack: "sans",
    blurb: "A crisp grotesk for text and UI; pairing-editorial's body face.",
    tags: ["sans", "grotesk", "body", "ui"],
    useWhen: "Body and UI text under Instrument Serif or another high-contrast display face.",
    avoidWhen: "Text that needs italics, since this cut has none; a signature display role.",
  },
  {
    slug: "funnel-display",
    characterWords: ["compact", "confident", "product"],
    character: "compact product display sans",
    pairsWith: ["funnel-sans"],
    family: "Funnel Display",
    pkg: "@fontsource-variable/funnel-display",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display"],
    stack: "sans",
    // Wide at display weights; a touch smaller keeps two-word headings from breaking at a hyphen in narrow cards.
    sizeAdjust: "95%",
    blurb: "The display half of the Funnel superfamily: compact, confident headings; pairing-product's display face.",
    tags: ["sans", "display", "software", "variable"],
    useWhen: "Software, tools and services that want precise, confident headings, usually over Funnel Sans.",
    avoidWhen: "Warm, handmade or literary brands, where it reads cold; body copy.",
  },
  {
    slug: "funnel-sans",
    characterWords: ["neutral", "plain", "product"],
    character: "plain product text sans",
    pairsWith: ["funnel-display"],
    family: "Funnel Sans",
    pkg: "@fontsource-variable/funnel-sans",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["body", "ui"],
    stack: "sans",
    blurb: "The text half of the Funnel superfamily; pairing-product's body face.",
    tags: ["sans", "body", "ui", "software"],
    useWhen: "Body and UI text for software and services, under Funnel Display.",
    avoidWhen: "Text that needs italics, since this cut has none; warm or literary brands.",
  },
  {
    slug: "fredoka",
    characterWords: ["rounded", "playful", "friendly"],
    character: "bold rounded display sans",
    pairsWith: ["source-sans-3"],
    family: "Fredoka",
    pkg: "@fontsource-variable/fredoka",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }],
    subsets: ["latin", "latin-ext", "hebrew"],
    roles: ["display"],
    stack: "sans",
    blurb: "Soft, rounded display lettering with pill-shaped terminals and a large x-height.",
    tags: ["rounded", "playful", "friendly", "display", "food", "children", "hebrew"],
    useWhen: "Lunch counters, kids' activities and playful packaging-led shops with short headlines.",
    avoidWhen: "Instructional text, service forms and sober brands. Core alphabet gaps in Czech, Croatian, Hungarian, Polish, Romanian, Turkish, Vietnamese and Yoruba, plus Dutch acute IJ. Full CLDR 49 fallback locale IDs: agq, ak, ast, az, az-Latn, bas, blo, bm, br, bs, bs-Latn, cs, cy, dje, dsb, dua, dyo, ebu, ee, eo, ewo, ff, ff-Latn, fy, gaa, ha, haw, hr, hsb, hu, ig, jgo, kab, kam, kek, kgp, khq, ki, kkj, kok-Latn, ksf, ksh, ku, ku-Latn, kxv, kxv-Latn, lag, lg, lkt, lld, ln, lt, lu, lv, mas, mer, mg, mgo, mt, mua, naq, nl, nmg, nnh, nus, pcm, pl, prg, qu, quc, ro, scn, se, ses, shi-Latn, sk, sl, smn, sr-Latn, szl, tk, to, tr, twq, tzm, uz, uz-Latn, vai-Latn, vi, wae, wo, yav, yo, yrl.",
  },
  {
    slug: "alegreya",
    characterWords: ["calligraphic", "literary", "warm"],
    character: "calligraphic reading serif",
    pairsWith: ["source-sans-3"],
    family: "Alegreya",
    pkg: "@fontsource-variable/alegreya",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }, { file: "wght", style: "italic" }],
    subsets: ["latin", "latin-ext", "vietnamese", "cyrillic", "greek"],
    roles: ["reading", "display"],
    stack: "serif",
    blurb: "A calligraphic reading serif with angled strokes, a steady text rhythm and lively true italics.",
    tags: ["serif", "reading", "calligraphic", "long-form", "journal", "vietnamese", "cyrillic", "greek"],
    useWhen: "Field journals, independent publications and narrative brands with substantial copy.",
    avoidWhen: "Utility-first pages, narrow labels and brands whose only text is a large, short title; tables and dates in its default oldstyle figures (set them with font-variant-numeric: lining-nums tabular-nums).",
  },
  {
    slug: "unbounded",
    characterWords: ["extra wide", "squared", "heavy"],
    character: "extra-wide squared display sans",
    pairsWith: ["source-sans-3"],
    family: "Unbounded",
    pkg: "@fontsource/unbounded",
    version: "5.3.0",
    cuts: [{ file: "700", style: "normal" }],
    subsets: ["latin", "latin-ext", "vietnamese", "cyrillic"],
    roles: ["display"],
    stack: "sans",
    blurb: "An extra-wide, squared display sans with a heavy stance and a distinctive low crossbar.",
    tags: ["wide", "extended", "wordmark", "display", "sport", "signage", "vietnamese", "cyrillic"],
    useWhen: "Sports, workshops and venues with a short name that can span a sign or banner.",
    avoidWhen: "Long headlines, narrow cards, navigation or multi-weight typography. This cut ships one weight.",
  },
  {
    slug: "gloock",
    character: "inky high-contrast display serif",
    characterWords: ["high contrast", "inky", "dramatic"],
    pairsWith: ["instrument-sans"],
    family: "Gloock",
    pkg: "@fontsource/gloock",
    version: "5.3.0",
    cuts: [{ file: "400", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display"],
    stack: "serif",
    blurb: "An inky high-contrast display serif with broad lowercase and sharp, sculpted joins.",
    tags: ["serif", "high contrast", "display", "fashion", "dining", "editorial"],
    useWhen: "Fine dining, fashion and cultural titles with room for a bold-looking single-weight headline.",
    avoidWhen: "Tiny type, long reading, dense signage, or headings that need actual bold or italic.",
  },
  {
    slug: "big-shoulders",
    character: "tall compact marquee sans",
    characterWords: ["condensed", "tall", "punchy"],
    pairsWith: ["azeret-mono", "source-sans-3"],
    family: "Big Shoulders",
    pkg: "@fontsource-variable/big-shoulders",
    version: "5.3.0",
    cuts: [{ file: "opsz", style: "normal" }],
    subsets: ["latin", "latin-ext", "vietnamese"],
    roles: ["display", "label"],
    stack: "condensed",
    blurb: "Tall, tightly packed lettering with a variable optical size for short marquees and programme titles.",
    tags: ["condensed", "poster", "display", "marquee", "signage", "optical size", "vietnamese"],
    useWhen: "Cinema, gigs and events where the title must keep poster scale in a narrow column. Use normal-size text for descriptions.",
    avoidWhen: "Long reading and tiny visitor tasks. Use a separate face for dates, times and controls.",
  },
  {
    slug: "azeret-mono",
    character: "squared industrial label mono",
    characterWords: ["squared", "mechanical", "industrial"],
    pairsWith: ["big-shoulders", "public-sans"],
    family: "Azeret Mono",
    pkg: "@fontsource-variable/azeret-mono",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["data", "label"],
    stack: "mono",
    blurb: "Squared, mechanical monospace lettering with clear forms for equipment codes, room numbers and showtimes.",
    tags: ["mono", "data", "equipment", "catalog", "labels", "industrial"],
    useWhen: "Inventory, venue schedules or equipment labels where identifiers should read like part of the brand.",
    avoidWhen: "Continuous copy, narrow labels with long names, and code pages requiring a true italic.",
  },
  {
    slug: "biorhyme",
    character: "broad geometric signage slab",
    characterWords: ["broad", "geometric", "slab"],
    pairsWith: ["public-sans"],
    family: "BioRhyme",
    pkg: "@fontsource-variable/biorhyme",
    version: "5.3.0",
    cuts: [{ file: "wght", style: "normal" }],
    subsets: ["latin", "latin-ext"],
    roles: ["display"],
    stack: "serif",
    blurb: "A broad slab serif with geometric counters and a softer, printed-sign rhythm.",
    tags: ["slab", "serif", "signage", "display", "print", "retail"],
    useWhen: "Hardware counters, paint shops and makers with short printed-sign headlines or product names.",
    avoidWhen: "Long headings in tight columns, dense labels and extended reading with italic emphasis.",
  },
];

// ---------------------------------------------------------------------------------------------------------------
// WOFF2 → tables. The table directory gives each table's length in the decompressed stream; fvar and name are never transformed.
const knownTags = "cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill";
const tagList = knownTags.match(/.{4}(?: |$)/g).map((tag) => tag.slice(0, 4));

function readTables(bytes, label) {
  if (bytes.toString("latin1", 0, 4) !== "wOF2") throw new Error(`${label}: not a WOFF2 file`);
  const numTables = bytes.readUInt16BE(12);
  const compressedLength = bytes.readUInt32BE(20);
  let offset = 48;
  const base128 = () => {
    let value = 0;
    for (let index = 0; index < 5; index++) {
      const byte = bytes[offset++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error(`${label}: bad UIntBase128`);
  };
  const tables = [];
  for (let index = 0; index < numTables; index++) {
    const flags = bytes[offset++];
    const tag = (flags & 0x3f) === 63 ? bytes.toString("latin1", offset, (offset += 4)) : tagList[flags & 0x3f];
    const version = flags >> 6;
    const length = base128();
    const transformed = tag === "glyf" || tag === "loca" ? version !== 3 : version !== 0;
    tables.push({ tag, length: transformed ? base128() : length });
  }
  const stream = brotliDecompressSync(bytes.subarray(offset, offset + compressedLength));
  const found = new Map();
  let position = 0;
  for (const { tag, length } of tables) {
    found.set(tag, stream.subarray(position, position + length));
    position += length;
  }
  if (position !== stream.length) throw new Error(`${label}: table lengths ${position} don't add up to the stream's ${stream.length}`);
  return found;
}

function readAxes(tables, label) {
  const fvar = tables.get("fvar");
  if (!fvar) return [];
  const [major, axesOffset, axisCount, axisSize] = [0, 4, 8, 10].map((at) => fvar.readUInt16BE(at));
  if (major !== 1 || axisSize !== 20) throw new Error(`${label}: unexpected fvar ${major}/${axisSize}`);
  const fixed = (at) => Math.round((fvar.readInt32BE(at) / 65536) * 1000) / 1000;
  return Array.from({ length: axisCount }, (_, axis) => {
    const at = axesOffset + axis * axisSize;
    return { tag: fvar.toString("latin1", at, at + 4), min: fixed(at + 4), default: fixed(at + 8), max: fixed(at + 12) };
  });
}

// The copyright notice the face itself carries (name ID 0, Windows English), which OFL condition 2 requires every copy to keep.
function readCopyright(tables, label) {
  const name = tables.get("name");
  if (!name) throw new Error(`${label}: no name table`);
  const count = name.readUInt16BE(2);
  const strings = name.readUInt16BE(4);
  for (let index = 0; index < count; index++) {
    const [platform, encoding, language, id, length, at] = [0, 2, 4, 6, 8, 10].map((field) => name.readUInt16BE(6 + index * 12 + field));
    if (id !== 0 || platform !== 3 || encoding !== 1 || language !== 0x409) continue;
    const text = Buffer.from(name.subarray(strings + at, strings + at + length)).swap16().toString("utf16le").trim();
    if (text) return text;
  }
  throw new Error(`${label}: no Windows English copyright (name ID 0)`);
}

// ---------------------------------------------------------------------------------------------------------------
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const cdn = (pkg, version, path) => `https://cdn.jsdelivr.net/npm/${pkg}@${version}/${path}`;
// Fontsource keeps faces under files/. Adobe's own packages (the only other publisher allowed, matching Site
// Boulder's font-pack validator) keep their release layout at the package root.
const adobe = new Set(["source-serif", "source-sans"]);
// An Adobe face path is the shape Site Boulder's pack validator accepts, so an equivalent spelling ("./", "//", "..")
// can never fetch the same bytes under a key the sha256 lock doesn't know.
const adobeFace = /^WOFF2\/(?:VAR|VF)\/[A-Za-z0-9-]+\.ttf\.woff2$/;
const assetPath = (pkg, version, file) => {
  if (adobe.has(pkg) && !adobeFace.test(file)) throw new Error(`${pkg}@${version}: ${file} is not a canonical WOFF2/VAR or WOFF2/VF face path`);
  return `${pkg}@${version}/${adobe.has(pkg) ? "" : "files/"}${file}`;
};
const assetUrl = (pkg, version, file) => `https://cdn.jsdelivr.net/npm/${assetPath(pkg, version, file)}`;
const fetchOk = async (url) => {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url).catch((error) => ({ ok: false, status: error.message }));
    if (response.ok) return response;
    if (attempt === 3) throw new Error(`${url}: HTTP ${response.status}`);
    await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
  }
};
const fileName = (id, subset, cut) => `${id}-${subset}-${cut.file}-${cut.style}.woff2`;
const binaryUrl = (hash) => `/_astro/sbo-fonts/${hash}.woff2`;
const kib = (bytes) => `${(bytes / 1024).toFixed(1)} KiB`;

const previous = JSON.parse(await readFile(packPath, "utf8").catch(() => '{"fonts":[]}'));
const recorded = new Map(previous.fonts.map((font) => [assetPath(font.pkg, font.version, font.file), font.sha256]));

// The bytes for one pinned file: the hydrated copy when its recorded hash matches, otherwise jsDelivr.
async function bytesFor(pkg, version, file) {
  const key = assetPath(pkg, version, file);
  const expected = recorded.get(key);
  if (expected && existsSync(join(cacheDir, `${expected}.woff2`))) {
    const cached = await readFile(join(cacheDir, `${expected}.woff2`));
    if (sha256(cached) === expected) return cached;
  }
  const bytes = Buffer.from(await (await fetchOk(assetUrl(pkg, version, file))).arrayBuffer());
  if (expected && sha256(bytes) !== expected) throw new Error(`${key}: sha256 ${sha256(bytes)} does not match the recorded ${expected}`);
  return bytes;
}

const range = (axis) => (axis.min === axis.max ? `${axis.min}` : `${axis.min} ${axis.max}`);

async function buildFamily(spec) {
  const upstream = spec.upstream;
  if (upstream && !adobe.has(spec.pkg)) throw new Error(`${spec.pkg}: only Fontsource and Adobe's own Source packages are pinned`);
  const [metadata, unicode, license] = await Promise.all(
    upstream
      ? [null, null, fetchOk(cdn(spec.pkg, spec.version, upstream.license)).then((response) => response.text())]
      : [
          fetchOk(cdn(spec.pkg, spec.version, "metadata.json")).then((response) => response.json()),
          fetchOk(cdn(spec.pkg, spec.version, "unicode.json")).then((response) => response.json()),
          fetchOk(cdn(spec.pkg, spec.version, "LICENSE")).then((response) => response.text()),
        ],
  );
  if (upstream) {
    if (!/SIL Open Font License, Version 1\.1/.test(license)) throw new Error(`${spec.pkg}: ${upstream.license} is not OFL-1.1`);
  } else {
    if (metadata.family !== spec.family) throw new Error(`${spec.pkg}: family is ${metadata.family}, not ${spec.family}`);
    if (metadata.license?.type !== "OFL-1.1") throw new Error(`${spec.pkg}: expected OFL-1.1, got ${metadata.license?.type}`);
  }
  const licenseFile = `${spec.slug}-LICENSE.txt`;
  const faces = [];
  const notices = new Set();
  // Fontsource's own order: extended subsets first, so the basic Latin face wins where ranges overlap.
  const subsets = [...(spec.subsets ?? [])].sort((a, b) => (a === "latin") - (b === "latin"));
  const plan = upstream
    ? upstream.faces.map(({ file, style }) => ({ file, style, subset: "all" }))
    : spec.cuts.flatMap((cut) => subsets.map((subset) => ({ file: fileName(metadata.id, subset, cut), style: cut.style, subset, cut })));
  for (const { file, style, subset, cut } of plan) {
      if (!upstream && !unicode[subset]) throw new Error(`${spec.pkg}: no ${subset} subset`);
      const bytes = await bytesFor(spec.pkg, spec.version, file);
      const hash = sha256(bytes);
      const tables = readTables(bytes, file);
      const axes = readAxes(tables, file);
      notices.add(readCopyright(tables, file));
      for (const axis of upstream ? [] : axes) {
        const declared = metadata.variable?.[axis.tag];
        if (!declared || Number(declared.min) !== axis.min || Number(declared.max) !== axis.max)
          throw new Error(`${file}: fvar ${axis.tag} ${range(axis)} disagrees with metadata ${JSON.stringify(declared)}`);
      }
      const wght = axes.find(({ tag }) => tag === "wght");
      const wdth = axes.find(({ tag }) => tag === "wdth");
      if (cut && /^\d+$/.test(cut.file) && axes.length) throw new Error(`${file}: a static cut has axes`);
      if (upstream && !wght) throw new Error(`${file}: an upstream face must be variable in wght`);
      faces.push({
        sha256: hash,
        path: binaryUrl(hash),
        family: spec.family,
        slug: spec.slug,
        pkg: spec.pkg,
        version: spec.version,
        file,
        subset,
        weight: wght ? range(wght) : /^\d+$/.test(cut.file) ? cut.file : "400",
        style,
        axes,
        bytes: bytes.length,
        license: "OFL-1.1",
        licenseFile,
        _bytes: bytes,
        _stretch: wdth && `${wdth.min}% ${wdth.max}%`,
        _range: upstream ? null : unicode[subset],
      });
    }

  // The faces' own notices decide attribution: Fontsource's metadata and LICENSE header credit Source Serif 4 and
  // Source Sans 3 to "Google Inc.", while Adobe's notice (with its Reserved Font Name) is what the bytes carry.
  const copyright = [...notices].join(" ");
  const [header, ...rest] = license.split(/\n\n(?=This Font Software is licensed)/);
  if (!rest.length) throw new Error(`${spec.pkg}: LICENSE has no "This Font Software is licensed" paragraph`);
  // An upstream LICENSE is the publisher's own and ships verbatim.
  const licenseText = upstream || [...notices].every((notice) => header.includes(notice)) ? license : [copyright, ...rest].join("\n\n");

  const css = [
    `/* Astro Blocks — font-${spec.slug} — MIT — https://github.com/${repository} */`,
    `/*! ${spec.family}: ${copyright}`,
    `   SPDX-License-Identifier: OFL-1.1. Full text: ../_astro/sbo-fonts/licenses/${licenseFile}`,
    `   Faces are byte-for-byte ${spec.pkg}@${spec.version} WOFF2, named by sha256 (src/data/font-pack.json). */`,
    ...faces.map((face) =>
      [
        `/* ${assetPath(face.pkg, face.version, face.file)} */`,
        "@font-face {",
        `  font-family: "${spec.family}";`,
        `  font-style: ${face.style};`,
        `  font-weight: ${face.weight};`,
        ...(face._stretch ? [`  font-stretch: ${face._stretch};`] : []),
        "  font-display: swap;",
        ...(spec.sizeAdjust ? [`  size-adjust: ${spec.sizeAdjust};`] : []),
        `  src: url("..${face.path}") format("woff2");`,
        ...(face._range ? [`  unicode-range: ${face._range};`] : []),
        "}",
      ].join("\n"),
    ),
    "",
  ].join("\n");

  // Axes shared by the family, merged across styles and subsets (every face of a cut carries the same fvar).
  const axes = [];
  for (const face of faces) for (const axis of face.axes) if (!axes.some(({ tag }) => tag === axis.tag)) axes.push(axis);
  const latinBytes = faces.filter(({ subset }) => subset === "latin" || subset === "all").reduce((sum, { bytes }) => sum + bytes, 0);
  const styles = [...new Set(faces.map(({ style }) => style))];
  const weights = [...new Set(faces.map(({ weight }) => weight))];
  const stack = `"${spec.family}", ${stacks[spec.stack]}`;
  const describe = [
    axes.length ? axes.map((axis) => `${axis.tag} ${axis.min}–${axis.max}`).join(", ") : `static ${weights.join("/")}`,
    styles.includes("italic") ? "upright and italic" : "upright",
    spec.subsets.map((subset) => subsetLabels[subset] ?? subset).join(" + "),
  ].join("; ");
  const tokens = [...new Set(spec.roles.map((role) => roleToken[role]))];
  const companions = (spec.pairsWith ?? []).map((slug) => {
    const companion = families.find((family) => family.slug === slug);
    if (!companion || slug === spec.slug) throw new Error(spec.slug + ": invalid font companion " + slug);
    return companion;
  });
  const item = {
    name: `font-${spec.slug}`,
    type: "registry:item",
    title: `Font: ${spec.family}`,
    description: `${spec.blurb}${companions.length ? " Pair with " + companions.map(({ family }) => family).join(" or ") + "." : ""} ${describe}. Self-hosted, OFL-1.1; Latin faces ${kib(latinBytes)}.`,
    author: "Lambda Curry <https://github.com/lambda-curry>",
    categories: ["foundation"],
    docs: [
      `Link the stylesheet in your page <head>: <link rel="stylesheet" href="/fonts/${spec.slug}.css" />`,
      `Choose a role in src/styles/theme.css, after your tokens: :root { ${tokens[0]}: ${stack}; }`,
      ...(companions.length ? [`Companion fonts by role: ${companions.map(({ slug, roles }) => `font-${slug} (${roles.join("/")})`).join(", ")}.`] : []),
      upstream
        ? `${describe}. These are Adobe's own unmodified variable fonts, one file per style carrying every script, so they keep the Reserved Font Name ‘Source’; a page downloads a style only when its text uses it.`
        : `${describe}. Each subset is its own @font-face with Fontsource's unicode-range, so a page downloads only the faces its text uses.`,
      "The stylesheet points at pinned WOFF2 files by sha256 under /_astro/sbo-fonts/; Site Boulder serves them in preview and includes them in release and export.",
      `In another Astro project, fetch each face from the jsDelivr path in the comment above it (https://cdn.jsdelivr.net/npm/<path>) into public/_astro/sbo-fonts/<sha256>.woff2 and save https://cdn.jsdelivr.net/npm/${spec.pkg}@${spec.version}/${upstream ? upstream.license : "LICENSE"} as public/_astro/sbo-fonts/licenses/${licenseFile}.`,
      ...(licenseText === license ? [] : [`That file's copyright line is wrong; replace it with the notice in the stylesheet's banner, which the faces carry: ${copyright}`]),
    ].join(" "),
    meta: {
      version: spec.itemVersion ?? "0.1.0",
      tags: ["typography", "font", ...spec.tags],
      useWhen: spec.useWhen,
      avoidWhen: spec.avoidWhen,
      summary: `${spec.character} for ${spec.roles.join(" and ")} (link /fonts/${spec.slug}.css)`,
      font: {
        family: spec.family,
        roles: spec.roles,
        character: spec.character,
        characterWords: spec.characterWords,
        ...(companions.length && { pairsWith: companions.map(({ slug }) => `font-${slug}`) }),
        stylesheet: `/fonts/${spec.slug}.css`,
        stack,
        tokens,
        weights,
        styles,
        subsets: spec.subsets,
        axes,
        ...(spec.sizeAdjust && { sizeAdjust: spec.sizeAdjust }),
        faces: faces.length,
        latinBytes,
        totalBytes: faces.reduce((sum, { bytes }) => sum + bytes, 0),
        license: "OFL-1.1",
        source: `${spec.pkg}@${spec.version}`,
      },
    },
    files: [{ path: `public/fonts/${spec.slug}.css`, type: "registry:file", target: `~/public/fonts/${spec.slug}.css` }],
  };
  return { spec, css, faces, item, licenseFile, license: licenseText };
}

// ---------------------------------------------------------------------------------------------------------------
const mode = process.argv.includes("--check") ? "check" : process.argv.includes("--hydrate") ? "hydrate" : "write";

async function hydrate(pack) {
  await mkdir(join(cacheDir, "licenses"), { recursive: true });
  let fetched = 0;
  for (const font of pack.fonts) {
    const target = join(cacheDir, `${font.sha256}.woff2`);
    if (existsSync(target) && sha256(await readFile(target)) === font.sha256) continue;
    const bytes = Buffer.from(await (await fetchOk(assetUrl(font.pkg, font.version, font.file))).arrayBuffer());
    if (sha256(bytes) !== font.sha256 || bytes.length !== font.bytes) throw new Error(`${assetPath(font.pkg, font.version, font.file)}: served bytes don't match the pack`);
    await writeFile(target, bytes);
    fetched += 1;
  }
  for (const [file, text] of Object.entries(pack.licenses)) await writeFile(join(cacheDir, "licenses", file), text);
  // Binaries a previous pack named and this one doesn't would otherwise be served forever.
  const keep = new Set(pack.fonts.map(({ sha256: hash }) => `${hash}.woff2`));
  for (const name of await readdir(cacheDir)) if (name.endsWith(".woff2") && !keep.has(name)) await rm(join(cacheDir, name));
  const total = pack.fonts.reduce((sum, { bytes }) => sum + bytes, 0);
  console.log(`Hydrated ${pack.fonts.length} faces (${kib(total)}; ${fetched} fetched) and ${Object.keys(pack.licenses).length} licenses into public/_astro/sbo-fonts/.`);
}

if (mode === "hydrate") {
  await hydrate(previous);
} else {
  const built = await Promise.all(families.map(buildFamily));
  const pack = {
    schemaVersion: 1,
    fonts: built.flatMap(({ faces }) => faces.map(({ _bytes, _stretch, _range, ...face }) => face)),
    licenses: Object.fromEntries(built.map(({ licenseFile, license }) => [licenseFile, license])),
  };
  const packText = `${JSON.stringify(pack, null, 2)}\n`;
  const registryText = await readFile(join(root, "registry.json"), "utf8");
  const registry = JSON.parse(registryText);
  // Font items sit together after the last foundation item that isn't one, in spec order.
  const others = registry.items.filter(({ name }) => !name.startsWith("font-"));
  const at = others.findLastIndex(({ categories }) => categories?.[0] === "foundation") + 1;
  registry.items = [...others.slice(0, at), ...built.map(({ item }) => item), ...others.slice(at)];
  const outputs = new Map([
    [packPath, packText],
    [join(root, "registry.json"), `${JSON.stringify(registry, null, 2)}\n`],
    ...built.map(({ spec, css }) => [join(root, "public/fonts", `${spec.slug}.css`), css]),
  ]);
  const committedFonts = (await readdir(join(root, "public/fonts")).catch(() => [])).map((name) => join(root, "public/fonts", name));
  const strays = committedFonts.filter((path) => !outputs.has(path));
  if (mode === "check") {
    const stale = [];
    for (const [path, text] of outputs) if ((await readFile(path, "utf8").catch(() => "")) !== text) stale.push(path.slice(root.length + 1));
    stale.push(...strays.map((path) => `${path.slice(root.length + 1)} (no family in the spec)`));
    if (stale.length) {
      console.error(`Font outputs are stale; run node scripts/build-fonts.mjs:\n- ${stale.join("\n- ")}`);
      process.exit(1);
    }
  } else {
    await mkdir(join(root, "public/fonts"), { recursive: true });
    for (const path of strays) await rm(path);
    for (const [path, text] of outputs) await writeFile(path, text);
    // Hydrate from the bytes already in memory, so a fresh pack needs no second download.
    await mkdir(cacheDir, { recursive: true });
    for (const { faces } of built) for (const face of faces) await writeFile(join(cacheDir, `${face.sha256}.woff2`), face._bytes);
    await hydrate(pack);
  }
  const total = pack.fonts.reduce((sum, { bytes }) => sum + bytes, 0);
  const cssBytes = built.reduce((sum, { css }) => sum + Buffer.byteLength(css), 0);
  console.log(
    `${mode === "check" ? "Fonts OK" : "Wrote fonts"}: ${built.length} families, ${pack.fonts.length} faces (${kib(total)} of WOFF2 in the pack), ${kib(cssBytes)} of stylesheets, font-pack.json ${kib(Buffer.byteLength(packText))}.`,
  );
}
