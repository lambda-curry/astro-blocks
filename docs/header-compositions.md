# Three page headers

Run the gallery and open these proofs. Add `?header=before` to compare the closest existing header. Each pair uses the same rebuilt opening, page copy, theme and approved media.

| Visitor’s job | Header and opening | Proof route |
| --- | --- | --- |
| Browse an issue | Editorial’s edition layout with Hero Contents | `/canvas/header-proof-b/soundings` |
| Find studio work or make an inquiry | Studio Side Index with Hero Overlap | `/canvas/header-proof-b/section-office` |
| Find a place, get oriented and plan a stay | Photo Rail with Hero Landscape Plate | `/canvas/header-proof-b/narrows-house` |

## Compose the page

- **Edition.** Fill `brand`, `tagline` and `meta` from the publication’s identity and current issue. Set `layout="edition"` and supply section links and one subscription route. The desktop folio puts those links and the subscription on either side of the issue line. Phones keep the folio and move sections into a directory. Use Hero Contents to give the issue a title and a browsable table of contents.
- **Studio.** Put the banner and Hero Overlap beside each other in a page frame with `container: studio-frame / inline-size`. From 68rem, Section Office gives the index a roughly 12–16rem rail and the opening the rest of the frame. Its lower work spread spans the page. The component also has a full-width composition with a visible index from 49rem. Use the `mark` slot for a symbol beside the live wordmark, and the `utility` slot for a location or contact detail.
- **Photo Rail.** Keep the header outside `main` and share two grid rows with the hero’s photographic stage. In Narrows House the photo covers both rows and the title sits in the second. The outer frame supplies the width query so Hero Landscape Plate can share its row tracks. The booking action stays alongside the phone’s Explore button. Match the photo’s subject to the clear area between the sign and wayfinding panel. Check the open menu on short and tall phones, and tune the plate height and crop position in the page. Try `?crop=night` and `?crop=woodland` to see the marks over two other images.

The v15 starter passes CMS-derived `brand`, `logo`, `links` and `action` from Base. Keep that data flow, the skip link, the main target and the footer credit. Use the `brand` slot for a complete lockup or the `mark` slot for a non-interactive symbol beside the CMS name. A site name supplied as text gives a usable wordmark on its own.

Each phone menu uses a native popover for opening, focus, Escape and light dismissal. A small click listener dismisses the popover when visitors activate a menu link. With JavaScript disabled the same links navigate and the native close controls work.

Section Office uses chalk, slate and ultramarine, and Narrows House uses sea-glass and dark water with copper on the booking action. These are site token settings. The installable blocks carry neutral token fallbacks.

## References

- The Drift makes the current issue and its section routes easy to identify before the lead stories. Soundings pairs that editorial hierarchy with its own asymmetrical folio. [The Drift](https://www.thedriftmag.com/)
- OFFICE Kersten Geers David Van Severen keeps its project index visible and makes it a principal route into the practice. Section Office gives a compact work index its own column beside the material study. [OFFICE project index](https://www.officekgdvs.com/projects)
- Fogo Island Inn keeps the practical route to reservations beside its place-led photography. Narrows House makes arrival information and booking a separate, opaque panel opposite the property sign. [Fogo Island Inn](https://fogoislandinn.ca/)
