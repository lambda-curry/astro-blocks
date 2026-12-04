# Optional technique recipes

These examples copy ordinary Astro and CSS into a site. The gallery shows the same content before and after under Stock, Editorial, Product and Warm. The examples use Article, OfferPath and ContentsList from the v0.1.22 release.

| Recipe | Copyable source | Matching preview |
| --- | --- | --- |
| Media inlay | [CSS](../src/styles/techniques/media-inlay.css) | `/technique-recipes/media-inlay` |
| Reading contour | [CSS](../src/styles/techniques/reading-contour.css) | `/technique-recipes/reading-contour` |
| Duration strip | [CSS](../src/styles/techniques/duration-strip.css) | `/technique-recipes/duration-strip` |
| Specimen disclosure | [Native details example](../src/components/ui/SpecimenDisclosure.astro) | `/technique-recipes/specimen-disclosure` |
| Hanging quotation | [Existing type-lockup stylesheet](../src/styles/techniques/type-lockup.css) | `/technique-recipes/optical-edge` |

The [gallery specimen source](../src/pages/technique-recipes/%5Bstudy%5D.astro) includes working markup for each recipe. Use the paired URLs or the Before and After controls to see exactly what changes.

## What the catalog already covers

The research started on Astro Blocks v0.1.20, whose registry contained 13 techniques and 19 font families. The inherited `/techniques` gallery also demonstrates the brand motif field recipe from the Site Boulder design library.

| Existing technique | Job and consequence for this study |
| --- | --- |
| Screen tone | Printed pattern or threshold halftone. Leave texture to the existing component. |
| Seal | A small mark for an owner fact. None of the candidates adds a stamp. |
| Annotated figure | Numbered positions and a prose key. Use it whenever the image needs spatial pointers. The disclosure here reveals secondary source material on request. |
| Cut edges | A tactile edge on a real paper object. Keep both new figures rectangular or circular as their own art dictates. |
| Grain | Material texture across a static field. The optical and layering examples work on solid colors. |
| Duotone | A shared photo palette. The new swatches depict actual differences in shape, position or duration. |
| Type lockup | Display and metadata, cap trim, mark underline and highlight. Add hanging punctuation to its source. |
| Image mount | Shape, border or fade around an image. |
| Diptych | Two images as one spread. |
| Marginalia | An aside sits beside the prose it belongs to. Reading contour lets the prose follow an object's silhouette inside the measure. |
| Line-work | Drafting, ledger or crop rules. Duration strip derives its lengths from records. |
| Color field | A tonal background. |
| Scroll reveal | A single scroll-linked accent. A disclosure uses a reader-initiated state change. |

The first pass audited 42 sites. Its grain, seal and cut-edge examples later appeared in actual first drafts for Pressmark Letterpress and Low Tide Film Weekend, with organic use in two of eight candidate arms. R4 adoption rose for managed fonts and newer blocks, while nine desktop openings converged on splits. R12's expert tests favored a business's real content as the opening. The narrow type/media handoff was a promising follow-up, and the earlier overlap lost integrity at tablet and phone widths. R13 showed that more expressive choices can hurt phone flow even when they win desktop taste. The board's manifest ties the chosen examples back to original images and records their rights and anchors. [Initial research](https://arborthreads.com/threads/thr_bf9751af-c282-44fb-bfeb-01a7d634311f#c-con_056f3e5473f0f81976c51e98799b9c9155527b61d760d9b0461eded5f5231ac1) · [Actual use](https://arborthreads.com/threads/thr_bf9751af-c282-44fb-bfeb-01a7d634311f/deliver-astro-blocks-open-source-astro-component-registry#c-con_df5e0ad235177eb436a2fff0561f8b5cb2eaf5342f4b97b08e40989e0fabf089) · [R12 originals](https://arborthreads.com/threads/thr_5c6e1ca8-e762-4344-ae7b-420b1f2dfffb#c-con_9c796c28-49d2-482b-9ced-ad1f9f8bd9e7) · [R13 sections](https://arborthreads.com/artifacts/art_7ae85846-7a63-44ae-866d-0b642e442297/astro-blocks-r13-sections-lab-first-wave-of-non-hero) · [Board manifest](https://arborthreads.com/artifacts/art_e8889900b4cd36d154cdf786b1c7dea260cf92d252c7df2b602d55fba85af14d/review-sources-and-credits-json)

## Recipes and source observations

| Move | Where it earns space | Source observation and translation |
| --- | --- | --- |
| Media inlay | A short display title and a recognizable material swatch | Jesko Jets places aircraft-window media amid the opening words to make flying tangible. The original window-light swatch in this study reads like a pause in the headline. The CSS keeps the complete sentence as one h1 and trades the inline swatch for a shallow standalone image at narrow container widths. Width, height, rise and crop focal point are editable. [Jesko Jets](https://jeskojets.com/) |
| Reading contour | Short editorial prose can wrap an object whose physical shape matters | Aaron Francis documents using CSS Shapes in his own magazine-style site. Give one original reel illustration a circular float and a generous shape margin. The end of the paragraph regains the full measure, and phone and unsupported browsers show the regular centered figure. Retire the treatment for tight multi-column text or several consecutive figures. [Aaron Francis](https://aaronfrancis.com/videos/i-transformed-my-personal-site-into-a-magazine-style-layout) · [CSS Shapes specification](https://www.w3.org/TR/css-shapes-1/) |
| Specimen disclosure | Someone may want the source detail after seeing the whole object | Bartosz Ciechanowski can open up a mechanical watch in place as he explains it. The archive example preserves the principle with a native details/summary and one source note. Its open state advances reading without a modal or an auto-run effect. The chevron alone may rotate and respects reduced motion. [Mechanical Watch](https://ciechanow.ski/mechanical-watch/) · [HTML details](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-details-element) |
| Duration strip | A meaningful share of listening, showing or examining time | The Pudding's Celebrity Billboard Project visualizes careers on a timeline. The same reading affordance can show the relative weight of a few chapters. One author-supplied duration feeds both the semantic contents list and flex sizing. The strip is visual support. The list carries title, sequence and duration. Equal cells in the control provide positional cues only. [The Celebrity Billboard Project](https://pudding.cool/2018/09/wiki-billboard/) |
| Optical edge | A selected large quotation can share an optical edge with its credit | Experimental Jetset's Whitney identity shows letterforms and surrounding space as one arrangement. Here a narrow refinement hangs the opening quote character while ordinary text, the wrapped lines and credit keep their common left edge. It belongs to type lockup. Set the hanging width to the actual face and reserve space at the inline start. [Experimental Jetset](https://www.experimentaljetset.nl/archive/whitney-museum-identity) |

The closest substitutes were adding another crop shape, another decorative rule and a scroll-enhanced version of the source note. The existing mount, line-work and native disclosure already serve those jobs. The work keeps the outside sites as links. The two same-origin SVGs in `public/gallery/` used by these recipes were drawn for this study under the repo's MIT license. Titles, tape entries and diagrams are fictional fixtures. The demo font faces come from the catalog's existing OFL-managed pack.

## Reproduce the comparisons

```sh
npm ci
npx playwright-core install chromium
npm run check
npm run validate
npm run build
HOST=127.0.0.1 PORT=4321 node dist/server/entry.mjs
```

With the local build running, use `node scripts/technique-shots.mjs`. It captures both modes at 1440 and 390 in all four shipped themes. It checks that the reading contour stays off in the control, checks the hanging quote's clearance above the credit rule, and writes the results and comparison sheets to `qa/techniques/`. Set `TECHNIQUE_OUTPUT` to write elsewhere.
