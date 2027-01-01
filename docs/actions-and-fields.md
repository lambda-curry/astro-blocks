# Actions and fields

A brand's buttons and inputs carry as much character as its type. Set them once in the site's theme: every `Button`, `Field`, `ChoiceGroup` and `InputGroup` follows, including the copies inside blocks. All of these roles are optional and unset in [`tokens.css`](../src/styles/tokens.css), so a site that sets none keeps the stock look.

| Role | What it changes | Unset |
| --- | --- | --- |
| `--radius-action` | Button and choice-chip shape, apart from cards and media. `999px` for pills, `0px` for square. | `--radius-sm` |
| `--font-action`, `--action-case`, `--action-tracking` | The action label's face, case and letter spacing. | inherited |
| `--action-border-color`, `--action-shadow` | A 1px solid-button edge and a shadow (existing roles). | `transparent` / `none` |
| `--action-outline-color` | Explicit edge color for outline buttons and `ChoiceGroup` chips/tiles (separate from `--action-border-color` so themes setting `transparent` keep visible edges). | mixed ink |
| `--action-press` | How far an action moves while pressed; its shadow folds away. Match an offset shadow so it settles into it. | `0 0` |
| `--action-trail` | A glyph in its own full-height cell after solid and outline labels: a split action. | none |
| `--action-icon` | Replaces the quiet text action's drawn arrow with a text glyph (`"↗"`, `"›"`). `""` or `none` removes the arrow; `initial` restores it. Never both. | drawn arrow |
| `--field-bg` | The field's fill. | `--color-bg` |
| `--radius-field` | Field shape. | `--radius-sm` |
| `--field-frame` | `1` draws a box; `0` keeps only the bottom rule, for underlined and filled fields. | `1` |
| `--field-inset` | The text's inline padding; `0px` for a bare underline (write the unit: it feeds calc()). | `0.75rem` |
| `--field-label-font`, `--field-label-case`, `--field-label-tracking` | Optional label and legend face, case and letter spacing. | inherited |
| `--status-radius` | Corner radius for `FormStatus` receipts and error summaries. | `--radius-sm` |

`ChoiceGroup` also supports `layout="chips" | "list" | "tiles"` (`chips` default), per-option `hint` and `meta` lines, and `optionalLabel`. `Field` supports optional `prefix`/`suffix` unit slots, `optionalLabel`, and `hintPosition="below" | "above"` (`below` default to keep side-by-side controls top-aligned).

**The quiet arrow** is an inline SVG (`stroke="currentColor"`, `aria-hidden`, 1em square), not a font glyph, so it stays crisp at any size, follows the label's color in forced-colors mode, and adds nothing to the link's name. It mirrors in right-to-left and its hover nudge runs the same way, with no `:dir()` rule: a build that targets older browsers rewrites `:dir(rtl)` into a `:lang()` list, which is wrong whenever `lang` and `dir` disagree. `--action-icon` hands the slot to text: the drawing's window reads its size and gap from the token, a string is not a length, so the window collapses and clips the drawing while the glyph shows in its place (no double arrow, no style queries, and no leftover gap for `""` or `none`; checked in Chromium and WebKit). Set `--action-icon` only to a string, `none` or `initial`. The glyph is your own text: it does not mirror in right-to-left. `FormStatus` actions, `NavDrawer` links and `Pager` use the same drawn arrows; `NavDrawer` and `Pager` don't read `--action-icon`.

None of them changes a height. Fields, chips and buttons share one line height, padding and 1px border at the same font size, and a button is never shorter than a field beside it, so adjacent controls stay level in every direction. Focus stays a 3px ring in `--color-focus`; an unframed field also doubles its bottom rule while focused.

## Four directions

Each is a complete block for a site's `theme.css`, after its palette and type. They are rendered as whole pages, with today's version beside each, at `/actions/<brand>` (`?mode=before` for today).

| Direction | Copy into `:root` | Source of the move | Use for |
| --- | --- | --- | --- |
| **Typographic** (Lantern Row Books) | `--field-bg: transparent; --field-frame: 0; --field-inset: 0px; --action-case: uppercase; --action-tracking: 0.09em;` with square `--radius-sm` | [Teenage Engineering](https://teenage.engineering/) sets labels on thin underlines like form fields; [Poster House](https://posterhouse.org/) underlines titles so links read as links. | Bookshops, galleries, publishers, studios: a serif-led or editorial site where boxes would feel like software. |
| **Offset** (Spoke & Mallet) | `--action-border-color: <ink>; --action-shadow: 0.25rem 0.25rem 0 <ink>; --action-press: 0.25rem 0.25rem; --font-action: <condensed>; --action-case: uppercase; --field-bg: #fff;` with `--radius-sm: 0px` | [Gumroad](https://gumroad.com/) prints black-edged buttons on a hard shadow they drop into when pressed. | Workshops, venues, events, makers with a printed, poster or zine voice. |
| **Soft** (Pierhouse Kitchen) | `--radius-action: 999px; --radius-field: 0.75rem; --field-bg: <a tint of the surface>; --field-frame: 0; --action-press: 0 1px;` | [Fishwife](https://eatfishwife.com/) routes shoppers with big pill buttons; [Material 3's filled text field](https://m3.material.io/components/text-fields/overview) keeps a fill with a bottom indicator. | Restaurants, cafés, wellness and care, family services. |
| **Service** (Kirkstall Heating) | `--action-trail: "→"; --action-shadow: 0 2px 0 <dark accent>; --action-press: 0 2px; --field-bg: #fff;` with a small `--radius-sm` | [GOV.UK](https://www.gov.uk/) opens on one large search field, and its buttons sink into a darker bottom edge when pressed. | Trades, clinics, councils, utilities: one task first, many fields, fast scanning. |

The palettes are part of the proof that these roles are independent of colour. Two of the four are deliberately not the usual answer: Kirkstall Heating is cool but not software blue (chalk `#eceeec`, slate ink `#19222c`, one ultramarine `#2b39c8`, like enamel signage), and Pierhouse Kitchen is a seafood restaurant in squid-ink violet `#5a2a86` on oyster silver `#ecebe8`, taken from the kitchen's own material instead of the sea.

Check `--color-on-accent` on `--color-accent` at 4.5:1. Field mixes 60% of `currentColor` with transparent for its resting border or bottom rule. Check the rendered edge at 3:1 against both the field fill and the surrounding section, especially when the two backgrounds differ.

## Recipes

These are compositions of the primitives. Copy the CSS; nothing to install.

- **Action group.** Primary solid first, then one quieter action (`outline` or `quiet`); `display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem`. Narrow columns wrap the secondary under the primary, both at least 44px tall ([Russ & Daughters](https://www.russanddaughters.com/) turns its signs into stacked thumb-sized buttons on phones).
- **Level row** (booking and quote bars). Fields and one button on one line even when a field has a hint or an error: make each `.field` a three-row subgrid and put the button in row 2.
  ```css
  .level { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 0.5rem 1rem; align-items: start; }
  .level > .field { display: grid; grid-row: span 3; grid-template-rows: subgrid; }
  .level > .ab-button { grid-row: 2; align-self: stretch; }
  ```
  Below about 40rem, drop the three rules after the first, so the fields stack and the button follows them.
- **One answer, one action** (newsletter, search, postcode, booking code): use `input-group`, not a Field and a Button side by side. It joins the button to the field, keeps them one height whatever their fonts, wires the hint and error to the input, and stacks under 26rem.

## What is a token, what is a component

- **Tokens** carry what is really a value: shape, face, case, tracking, edge, shadow, press distance, glyph, fill and frame. They extend `--action-border-color` and `--action-shadow`, which already let authors carry a brand through reused buttons, and they reach every block's buttons with no prop.
- **Recipes** carry compositions of existing parts: the action group and the level row.
- **One component**, `input-group`, because a field joined to its button is a distinct structure with its own height, radius and narrow-width behavior, and it recurs in nearly every site (newsletter, search, lookup).
- **Not added:** a `look` prop on Field or Button, more variants, a pill or ghost variant (a pill is a radius), an icon-button prop (`--action-trail` and `--action-icon` cover the directional glyph), or any framework.
