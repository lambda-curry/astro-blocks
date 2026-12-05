# Typography audit

The baseline at `11e1d2a` has 95 registry items, including 19 faces, three type pairings and five site styles. Each byte total in the font table covers the pinned WOFF2 cuts available to install. A browser requests only the weights, styles and character ranges it uses. The [type guide](type-pairings.md) records the binary axes, and [the font spec](../scripts/build-fonts.mjs) holds each item's `useWhen` and `avoidWhen`.

| Existing font | What it covers | Latin / whole pack, KiB | Where the role stops |
| --- | --- | ---: | --- |
| Barlow Condensed | Display and label, compact workshop signage | 43.7 / 72.2 | Long descriptions and soft brands |
| Archivo | Display and UI, industrial width control | 187.3 / 362.5 | Dense paragraphs at narrow widths |
| Fraunces | Display, soft expressive serif | 264.4 / 494.2 | Small controls and long copy |
| Instrument Serif | Display, narrow high contrast and true italic | 42.1 / 65.6 | Body and bold emphasis |
| Source Serif 4 | Reading and display, sturdy optical serif | 246.6 / 452.9 | Sites with very little prose |
| EB Garamond | Reading and display, archival and classical | 90.1 / 287.9 | Tiny labels and UI |
| IBM Plex Mono | Data and labels, neutral technical mono | 44.2 / 84.3 | Long copy and italic-heavy code |
| JetBrains Mono | Code and data, distinct glyphs and italics | 81.4 / 112.4 | A few prices or labels alone |
| Public Sans | UI and body, neutral civic voice | 53.8 / 90.7 | Signature display lettering |
| Source Sans 3 | Body and UI, open humanist voice | 56.0 / 172.8 | Oversized brand-led headings |
| Outfit | Display and UI, quiet geometric forms | 31.5 / 46.0 | Long reading with italics |
| Atkinson Hyperlegible Next | Body, UI and data, unambiguous service text | 70.0 / 108.3 | Expressive signature headlines |
| Bricolage Grotesque | Display and body, warm optical grotesk | 75.1 / 105.1 | Formal institutional or luxury voice |
| Zilla Slab | Display and reading, sturdy print voice | 78.2 / 133.0 | Narrow prices in bold |
| Climate Crisis | Display, deforming campaign lettering | 48.9 / 83.6 | Nav, body and incidental animation |
| Koulen | Display, condensed Khmer and Latin | 8.2 / 28.2 | Extended Latin, prices and long phrases |
| Instrument Sans | Body and UI, quiet editorial companion | 29.4 / 40.3 | Italics and brand display |
| Funnel Display | Display, compact product voice | 17.3 / 26.6 | Body and dense tables |
| Funnel Sans | Body and UI, plain product companion | 17.0 / 26.3 | Italic emphasis and literary reading |

| Existing direction | Type roles | Own CSS bytes | Where it helps |
| --- | --- | ---: | --- |
| Editorial | Instrument Serif display, Instrument Sans body | 1,151 | Large, light headings over studio and editorial copy |
| Product | Funnel Display and Funnel Sans | 1,160 | Precise, compressed software and service hierarchy |
| Warm | Bricolage Grotesque in two optical sizes | 1,176 | A lively local brand in one family |
| Drafting Table | Archivo display/body, IBM Plex Mono labels | 2,844 | Specs, measurements and service prices |
| Exhibition White | Outfit display, Source Sans 3 body, IBM Plex Mono labels | 2,938 | Object- and photo-led gallery walls |
| Night Score | EB Garamond display, Source Sans 3 body, IBM Plex Mono labels | 3,024 | Running times, quotes and cultural programmes |
| Poster Ink | Koulen display, Barlow Condensed figures, Public Sans body | 3,748 | Short venue titles, dates and prices |
| Public Counter | Atkinson Hyperlegible Next throughout | 3,027 | Plain, single-task services and directions |

Condensed signs, data, legible UI, neutral geometric sans and a print slab already have useful options. The strongest gaps are a visibly round display voice for a playful business, a calligraphic text serif whose italic and line rhythm matter beyond the opening, and a broad wordmark face for a short name. Handwriting remains a narrow accent opportunity. A library-wide pairing would give it too much work.

## Three full-page comparisons

Each study holds brand, copy, imagery, composition and viewport constant. The images are existing CC0 gallery media with provenance in [the media manifest](../gallery-media.json). The names, copy and study layouts were written for this comparison.

| Study | Current equivalent | Proposed treatment | Reference and transferable move |
| --- | --- | --- | --- |
| Little Ladle | Warm, with Bricolage in both roles | Fredoka for titles, Source Sans 3 for menu and prices | Keep ingredients, timings and other answers at an independent reading scale below a generous title. [King Arthur Baking](https://www.kingarthurbaking.com/recipes/classic-sandwich-bread-recipe) |
| Common Current | Editorial, with Instrument Serif and Instrument Sans | Alegreya for headline and prose, Source Sans 3 for metadata and signup | Give title, dek, byline and date distinct reading jobs. Carry the voice from the landing page into an actual essay. [Criterion Current](https://www.criterion.com/current/posts) |
| Low Gear Cycles | Barlow Condensed with Source Sans 3 | Unbounded 700 for a short wordmark, Source Sans 3 for service rows and form | Use a compact headline as the brand gesture, with task links and prices in a separate text hierarchy. [Rapha](https://www.rapha.cc/us/en) |

## Candidate decisions

Exact Fontsource 5.3.0 files were compared in Chromium at 1440×900 and 390×844. The trial used 16 candidate families and the three current equivalents. The three proposed cuts are byte-for-byte upstream. Their OFL 1.1 notices and author links are included in the pack. Saira Condensed, Lora and Quicksand have Reserved Font Names in the upstream texts. Syncopate is Apache-2.0. The remaining trial families use OFL 1.1.

| Role | Candidates and decision |
| --- | --- |
| Rounded display | **Fredoka** has visibly rounded terminals even in a phone header. Use its 300–700 weight cut. The width cut adds 38 KiB to the Latin face and the tested composition needs very little width adjustment. Nunito is a useful broader-language runner-up with a milder rounded voice. Rubik reads square and geometric at display size. Quicksand felt lighter and more generic. Caveat made the brand link and menu heading harder to scan. |
| Calligraphic reading | **Alegreya** carries the voice into paragraphs and has a distinctive true italic. Newsreader had clean two-line desktop headlines, but its optical-size Latin upright alone is 129 KiB. Literata was readable and deliberate, but added a line at 390px and its optical-size files were larger. Lora added a phone line and had less distinctive rhythm in the dispatch. |
| Condensed signage | Oswald, Roboto Condensed and Saira Condensed handled the bench opening. Barlow Condensed already delivers the short industrial-sign brief with a pinned 22 KiB Latin 700 cut. Keep it for long names, signs and ticket labels. |
| Extended signature | **Unbounded** filled the desktop sign in one line and kept a clean phone line. A single static 700 cut uses 20.6 KiB Latin versus 49.7 KiB for the variable cut. Anybody at 145% and Syncopate both switched to two lines at the same desktop size. Space Grotesk offered a useful neutral voice a catalog with Funnel, Archivo and Outfit can already approach. |

Alegreya ships Latin, Latin Extended, Vietnamese, Cyrillic and Greek in upright and italic. Fredoka ships Latin, a small Latin Extended subset and Hebrew. Check accented headings, since the Latin Extended file lacks some common letters. Unbounded ships Latin, Latin Extended, Vietnamese and Cyrillic in its one weight. Subset names never substitute for checking the exact words in a translated brand.

The three additions use the existing font pack and generated registry stylesheet mechanism. Installable token pairings make Lunch Counter and Field Journal convenient for repeatable two-role choices. Low Gear is a recipe. Wide display typography needs local control over the actual wordmark, so it stays a font choice inside each site's composition.

Use a shape word alongside the role in discovery. For example, search for `rounded display`, `wide wordmark`, or `field journal`, then open the matching item for its companion and avoid guidance. In an eager palette with little space, group names once under display, reading, UI and data. Attach the shortest useful character cue to each name.

## Expanded comparison

The audit continued with four briefs whose type has to work in the opening and in the following menu, programme, inventory or colour rack. The current and proposed renders share copy, layout and palette.

| Study | Current | Proposed | Transferable move |
| --- | --- | --- | --- |
| Vesper, a chalk and lilac dining room | Instrument Serif and Instrument Sans | Gloock and Instrument Sans through Tasting Room | Let one expressive title carry the room's atmosphere. Make price, menu and visit details easy to scan. [The River Café](https://www.rivercafe.co.uk/) |
| Splice Cinema, aubergine with a lime ticket accent | Barlow Condensed and IBM Plex Mono | Big Shoulders and Azeret Mono through Marquee | Use the film title as poster material and keep the showtime independently aligned with the programme. [Metrograph](https://metrograph.com/nyc/) |
| Trestle, ice blue and steel with a rust action | IBM Plex Mono | Azeret Mono for loan codes, daily prices and availability | Lead with what's ready, then make the collection procedure plain. [Library of Things](https://www.libraryofthings.co.uk/) |
| Moss & Zinc, quarry lilac with ultramarine and furnace orange | Zilla Slab and Public Sans | BioRhyme for signage, Public Sans for finish and care | Give colours names, finish labels and equal-size samples rather than relying on colour alone. [Little Greene](https://www.littlegreene.com/paint/colour) |

In Vesper, Gloock gave the headline sharper, fuller shapes than Instrument Serif while keeping usable hairlines on the phone. Bodoni Moda's optical cut produced unusually fine hairlines at poster size. Playfair Display and DM Serif Display were close visually and carry Reserved Font Names in the package notices. Gloock shipped as a single upright cut with Latin and Latin Extended.

In Splice Cinema, Big Shoulders held the headline to two lines at the same desktop width where Barlow Condensed, Oswald and Familjen Grotesk took three or more. Syne's wider bold forms split words. Big Shoulders Display was similarly compact. The current Big Shoulders family gives the gallery and site the optical axis in one upright cut with Vietnamese coverage.

Azeret Mono kept letters and amounts practical in Trestle and gave its equipment ticket a squarer, more mechanical voice. DM Mono and Chivo Mono were closer to conventional interface labels. Space Mono was more typographic and asked for more attention beside a dense shelf. One upright variable Azeret cut covers label and code weights. The existing JetBrains Mono remains the option when documentation needs italics.

BioRhyme gave Moss & Zinc a broader painted-sign feel than Zilla Slab. Bitter was closer to a reading slab, and Rokkitt, Arvo and Bree Serif kept a more familiar shop sign silhouette. At 118% width, BioRhyme needed five lines in the desktop opening. The shipped weight cut keeps default width and uses one smaller file. Bree Serif has Reserved Font Names in its upstream notice.

All four selected faces use the existing sha256-addressed WOFF2 mechanism. Tasting Room and Marquee are repeatable token choices. Trestle and Moss & Zinc illustrate a font for one role in the site's own composition.

Fredoka’s shipped Latin and Latin Extended `cmap` tables and CSS ranges were checked against the CLDR 49 primary exemplars and locale uppercase for 184 non-regional locale IDs, including Hebrew. The exact 94 IDs with a primary-alphabet gap appear in the font’s `avoidWhen`. Chromium confirmed fallback for a failing token from each ID and rendered the tested English, French, Spanish, German and Hebrew examples in Fredoka. This is a coverage check for the specified exemplars. It says nothing about auxiliary marks or fluency. [CLDR 49](https://cldr.unicode.org/downloads/cldr-49)

## Eager type list

This proposed line covers all 26 installed IDs once in 494 UTF-8 bytes. Match role and character in the design-save materials response, using the catalog fields documented in the [type guide](type-pairings.md#catalog-fields-for-type-selection).

~~~text
OFL fonts: add font-<id>, link /fonts/<id>.css. Display: condensed barlow-condensed/koulen, tall big-shoulders, archivo, soft fraunces, inky gloock, instrument-serif/outfit/funnel-display/climate-crisis, rounded fredoka, wide unbounded, slab biorhyme | Reading: calligraphic alegreya, source-serif-4/eb-garamond/zilla-slab | UI: source-sans-3/public-sans/atkinson-hyperlegible-next/instrument-sans/funnel-sans, warm bricolage-grotesque | Data: ibm-plex-mono/jetbrains-mono, squared azeret-mono.
~~~

The pinned create-index code measures 9,955 bytes as-is. The grouped line and shorter opening and install copy use 9,643 of 9,728 bytes. Keeping pairing names in the first-view list and moving their descriptions to materials leaves 639 bytes on this branch. Measure the integrated registry before pinning it.
