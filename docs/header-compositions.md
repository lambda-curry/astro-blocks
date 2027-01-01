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

Every phone menu is the shared `nav-drawer` primitive on `@ui-sdk/web/drawer`, a modal side sheet with a scrim. It traps focus and returns it to the menu button. It locks the page's scroll and closes on Escape, the scrim, a swipe toward its edge or any link inside it. A same-page `#anchor` closes the sheet, scrolls to the target and gives it focus. With reduced motion the sheet fades in place. Without JavaScript the same links show as a plain row. Each header keeps its action and utility links visible, and the row adds any sheet-only link such as Counter's address (`fallbackLinks`), so every destination shows once. Each header keeps its own button (Edition's "Sections +", Studio's "Index +", Photo Rail's full-width Explore row) through `--nav-drawer-trigger-*` and the `trigger` slot. Studio's sheet stays dark and Counter's still rises from the bottom on phones.


## Two checks for any page

- **Line the opening up with the header.** Headers sit on one of two rails: Minimal, Floating, Transparent and Editorial use `--width-content` (72rem); Studio, Photo Rail, Dock, Counter, Catalog and Week use `--width-wide` (90rem). Heroes keep their own. Set the hero's own rail hook to the header's rail, such as `--hero-contents-rail: var(--width-content, 72rem)` on HeroContents, so the brand and the title share a left edge. Setting `--width-content` on a wrapper moves only heroes that read that token; HeroContents reads its hook alone and otherwise stays at 84rem. Floating's brand sits inside its bar, so there the title lines up with the bar's edge rather than the brand's letters.
- **Keep anchors clear of a sticky header.** Floating sticks and Transparent is fixed, and a site can pin any header. Set `scroll-padding-block-start` on `html` to the pinned bar's height, so a `#section` link lands below it instead of under it.

Section Office uses chalk, slate and ultramarine, and Narrows House uses sea-glass and dark water with copper on the booking action. These are site token settings. The installable blocks carry neutral token fallbacks.

## A custom header

An agent-authored header reuses the same menu rather than building a second one. Install `nav-drawer`, then place `<NavDrawer links={…} action={…} title={brand} />` where the narrow-screen menu button goes. Hide it with the container query that shows the header's inline links, the way `HeaderFloating.astro` does with `.bar > .drawer`. Extra sheet content (hours, a phone number, the week) goes in the default slot and a pinned utility line in `footer`. If the header paints a band that recolors `--color-focus`, reset it on `:global(.nd-panel)`. `/canvas/header-drawers/<header>` shows every header over a scrolling page with route links, anchors and the current page marked. Add `?theme=` to see it in a gallery theme.

### Light non-modal custom menu (native `popover="auto"`)

When a bespoke header wants a lightweight anchored panel instead of a modal sheet, use native HTML `popover="auto"` rather than a bare `<details>` (which does not close on outside click/tap, `Escape`, `#anchor` activation, `Tab` out, or breakpoint resize) and never attach a global `<details>` closer that would interfere with FAQ or content disclosures:

```astro
<button class="menu-trigger" type="button" popovertarget="site-nav-menu" aria-controls="site-nav-menu" aria-expanded="false">
  Menu
</button>
<div id="site-nav-menu" class="menu-panel" popover="auto" data-nav-popover>
  <nav aria-label="Primary">
    <a href="/beef">Beef</a>
    <a href="#cuts">Cuts</a>
  </nav>
</div>

<script>
  for (const menu of document.querySelectorAll<HTMLElement>("[popover][data-nav-popover]")) {
    const trigger = menu.id ? document.querySelector<HTMLButtonElement>(`button[popovertarget="${CSS.escape(menu.id)}"]`) : null;
    if (!trigger) continue;
    const close = () => { if (menu.matches(":popover-open")) menu.hidePopover(); };
    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof Node && !menu.contains(e.target) && !trigger.contains(e.target)) close();
    };
    const watch = new ResizeObserver(() => {
      const box = trigger.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) close();
    });
    const sync = (open: boolean) => {
      trigger.setAttribute("aria-expanded", String(open));
      if (open) { document.addEventListener("focusin", onFocusIn); watch.observe(trigger); }
      else { document.removeEventListener("focusin", onFocusIn); watch.unobserve(trigger); }
    };
    menu.addEventListener("beforetoggle", (e) => sync((e as ToggleEvent).newState === "open"));
    menu.addEventListener("toggle", () => sync(menu.matches(":popover-open")));
    menu.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href, location.href);
      close();
      if (url.hash && url.origin === location.origin && url.pathname === location.pathname && url.search === location.search) {
        let id = url.hash.slice(1);
        try { id = decodeURIComponent(id); } catch {}
        const target = document.getElementById(id);
        if (target) {
          if (!target.matches("a[href], button, input, select, textarea, [tabindex]")) target.setAttribute("tabindex", "-1");
          queueMicrotask(() => target.focus());
        }
      }
    });
    window.addEventListener("pageshow", (e) => { if (e.persisted) close(); });
  }
</script>
```

Native `popover="auto"` handles top-layer placement, outside click/tap light-dismiss, and `Escape` with focus return to the trigger; the scoped script keeps `aria-expanded` in sync, closes on link/#anchor activation, closes on non-modal `Tab` out, and closes if a resize hides the trigger. Verified in `scripts/nav-menu-dismiss.test.mjs`.

## References

- The Drift makes the current issue and its section routes easy to identify before the lead stories. Soundings pairs that editorial hierarchy with its own asymmetrical folio. [The Drift](https://www.thedriftmag.com/)
- OFFICE Kersten Geers David Van Severen keeps its project index visible and makes it a principal route into the practice. Section Office gives a compact work index its own column beside the material study. [OFFICE project index](https://www.officekgdvs.com/projects)
- Fogo Island Inn keeps the practical route to reservations beside its place-led photography. Narrows House makes arrival information and booking a separate, opaque panel opposite the property sign. [Fogo Island Inn](https://fogoislandinn.ca/)
