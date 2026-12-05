# Three page headers

With the gallery running, open a proof at the path below. Each proof uses a fictional brand and approved gallery media. Add `?header=before` for the closest existing header, or `?header=starter` for the starter’s Minimal header. The page copy, theme and image sources are shared between each pair. Add `?opening=rebuilt` to Soundings or Section Office for the same brand with a v0.1.24 opening.

| Visitor’s job | Index entry | Proof |
| --- | --- | --- |
| Identify the current issue and find its sections | `header-editorial`, `layout="edition"` | Soundings (`/canvas/header-proof/soundings`) |
| Find a studio’s work or make an inquiry | `header-studio` | Section Office (`/canvas/header-proof/section-office`) |
| Explore a photo-led place and find practical details | `header-photo-rail` | Narrows House (`/canvas/header-proof/narrows-house`) |

## Compose with the opening

- **Edition.** Fill `brand`, `tagline` and `meta` from the publication’s identity and current issue. Give Subscribe one direct destination and put issue, archive and topic destinations in the directory. Follow with the title of the lead story or with `hero-contents` when the issue’s contents are the main material. A brand-sized `hero-fitted-name` would repeat the masthead. The centered Editorial layout keeps every section visible for small, browse-heavy publications.
- **Studio.** Use the actual studio name, one line of discipline, and a short list of work, approach or contact destinations. Set the header and opening to the same width. An image-led `hero-overlap` can lead with a project or a proposition. A `hero-register` can carry a real catalog of projects. Keep the direct contact action distinct from the work index.
- **Photo Rail.** Set the brand, Explore destinations and one action from the site identity. Put the header and hero copy in separate rows over one image spanning both. The visitor can keep the photograph between the two navigation surfaces. The Narrows House source keeps the header outside `main` and gives the image a minimum across both rows. A long brand or larger type can grow the header before the hero starts. When a hero owns an absolutely positioned header slot, compose in flow or verify its actual header height and headline clearance at 200% text.

The v15 starter already passes the CMS-derived `brand`, `logo`, `links` and `action` from Base. Keep that data flow when replacing its rendered header. Preserve the skip link, main target and footer credit. These compositions use the existing Minimal footer as the page’s colophon.

All three menus use native popovers with a visible Close button. Browsers without popover support receive visible links. Same-page destination links work with JavaScript disabled. A native popover can stay open after fragment navigation. Escape or light dismissal closes it.

## References

- The Drift puts the current issue and routes to Issues, Latest and Subscribe within reach of the editorial opening. Soundings uses an original, left-aligned folio with a distinct issue line. [The Drift](https://www.thedriftmag.com/)
- Norm Architects names its work disciplines directly and lets projects carry the opening. Section Office keeps a direct inquiry link and uses an index to gather the rest. [Norm Architects](https://normcph.com/)
- Fogo Island Inn gives reservations a clear route alongside place-led photography and its destination menu. Narrows House puts the name and controls on independent solid surfaces, leaving the photograph visible between them. [Fogo Island Inn](https://fogoislandinn.ca/)
