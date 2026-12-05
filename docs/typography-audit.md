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
