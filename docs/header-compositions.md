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
<header class="site-bar">
  <a class="brand" href="/">DGF Ranch</a>
  <nav class="inline-nav" aria-label="Primary">
    <a href="/other">Beef</a>
    <a href="#cuts">Cuts</a>
  </nav>
  <button class="menu-trigger" type="button" popovertarget="site-nav-menu" aria-controls="site-nav-menu" aria-expanded="false">
    Menu
  </button>
  <div id="site-nav-menu" class="menu-panel" popover="auto" data-nav-popover>
    <nav aria-label="Primary">
      <a href="/other">Beef</a>
      <a href="#cuts">Cuts</a>
    </nav>
  </div>
</header>

<style>
  .site-bar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.75rem 1.25rem; border-bottom: 1px solid var(--color-border, #d5d7da); background: var(--color-surface, #fff); }
  .brand, .inline-nav a { display: inline-flex; align-items: center; min-height: 44px; color: inherit; text-decoration: none; box-sizing: border-box; }
  .brand { font-weight: 700; }
  .inline-nav { display: flex; gap: 1rem; }
  .menu-trigger { display: none; min-height: 44px; min-width: 44px; padding: 0 0.875rem; border: 1px solid currentColor; border-radius: var(--radius-sm, 6px); background: transparent; color: inherit; font: inherit; cursor: pointer; box-sizing: border-box; anchor-name: --nav-menu-trigger; }
  .menu-panel { inset: auto; inset-block-start: 4rem; inset-inline-end: 1rem; margin: 0; padding: 0.5rem 1rem; inline-size: min(18rem, calc(100vw - 2rem)); border: 1px solid var(--color-border, #1b1f22); border-radius: var(--radius-md, 8px); background: var(--color-surface, #fff); color: inherit; box-sizing: border-box; box-shadow: 0 12px 28px rgb(0 0 0 / 0.16); }
  @supports (anchor-name: --a) {
    .menu-panel { position-anchor: --nav-menu-trigger; inset-block-start: calc(anchor(bottom) + 0.5rem); inset-inline-end: anchor(right); }
  }
  .menu-panel nav { display: grid; }
  .menu-panel a { display: flex; align-items: center; min-height: 44px; color: inherit; text-decoration: none; border-bottom: 1px solid var(--color-border, #eee); box-sizing: border-box; }
  .menu-panel a:last-child { border-bottom: 0; }
  @media (max-width: 48rem) {
    .inline-nav { display: none; }
    .menu-trigger { display: inline-flex; align-items: center; justify-content: center; }
  }
</style>

<script>
  for (const menu of document.querySelectorAll<HTMLElement>("[popover][data-nav-popover]")) {
    const trigger = menu.id ? document.querySelector<HTMLButtonElement>(`button[popovertarget="${CSS.escape(menu.id)}"]`) : null;
    if (!trigger) continue;
    let pointerInside = false;
    const isInside = (node: EventTarget | null) => node instanceof Node && (menu.contains(node) || trigger.contains(node));
    const close = () => { if (menu.matches(":popover-open")) menu.hidePopover(); };
    const onPointerDown = (e: PointerEvent) => { pointerInside = isInside(e.target); };
    const onPointerUp = () => { pointerInside = false; };
    const onFocusIn = (e: FocusEvent) => { if (!isInside(e.target)) close(); };
    const onFocusOut = (e: FocusEvent) => {
      if (isInside(e.relatedTarget)) return;
      if (e.relatedTarget instanceof Node) { close(); return; }
      queueMicrotask(() => {
        if (!pointerInside && (!document.hasFocus() || !isInside(document.activeElement))) close();
      });
    };
    const onWindowBlur = () => { close(); };
    const watch = new ResizeObserver(() => {
      const box = trigger.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) close();
    });
    const sync = (open: boolean) => {
      trigger.setAttribute("aria-expanded", String(open));
      if (open) {
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("pointerup", onPointerUp, true);
        document.addEventListener("focusin", onFocusIn);
        menu.addEventListener("focusout", onFocusOut);
        trigger.addEventListener("focusout", onFocusOut);
        window.addEventListener("blur", onWindowBlur);
        watch.observe(trigger);
      } else {
        pointerInside = false;
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("pointerup", onPointerUp, true);
        document.removeEventListener("focusin", onFocusIn);
        menu.removeEventListener("focusout", onFocusOut);
        trigger.removeEventListener("focusout", onFocusOut);
        window.removeEventListener("blur", onWindowBlur);
        watch.unobserve(trigger);
      }
    };
    menu.addEventListener("toggle", () => sync(menu.matches(":popover-open")));
    sync(menu.matches(":popover-open"));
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

Native `popover="auto"` handles top-layer placement, outside click/tap light-dismiss, and `Escape` with focus return to the trigger; the scoped CSS anchors the panel with 44px touch targets, and the scoped script keeps `aria-expanded` in sync on `toggle`, closes on link/`#anchor` activation, closes on non-modal `Tab` out (including leaving the document at the end of tab order), and closes if a resize hides the trigger. Verified directly from this snippet in `scripts/nav-menu-dismiss.test.mjs`.

## References

- The Drift makes the current issue and its section routes easy to identify before the lead stories. Soundings pairs that editorial hierarchy with its own asymmetrical folio. [The Drift](https://www.thedriftmag.com/)
- OFFICE Kersten Geers David Van Severen keeps its project index visible and makes it a principal route into the practice. Section Office gives a compact work index its own column beside the material study. [OFFICE project index](https://www.officekgdvs.com/projects)
- Fogo Island Inn keeps the practical route to reservations beside its place-led photography. Narrows House makes arrival information and booking a separate, opaque panel opposite the property sign. [Fogo Island Inn](https://fogoislandinn.ca/)
