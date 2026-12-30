# BinCheck Design System: Swiss Civic Industrial & Material Specification Sheet

## 1. Concept Card

- **Visual World:** Swiss Civic Industrial & Material Specification Sheet
- **Design Intent:** `Operate` + `Persuade` (a high-craft municipal utility and material recovery specification sheet built for King County and Greater Portland households)
- **Physical References:**
  1. Seattle Public Utilities and City of Portland BPS injection-molded high-density polyethylene (`#2 HDPE`) roll-out carts
  2. South Household Hazardous Waste Facility (8100 2nd Ave S, Seattle) and Metro Central Transfer Station (6161 NW 61st Ave, Portland) industrial material recovery specification placards and bale-grade sheets
  3. GS1 UPC-A / EAN-13 packaging print proofs and SPI resin identification mold stamps (`#1` through `#7`)
- **Motion Verb:** *"Snap like a sorting gate"* - optical Near-Infrared (NIR) air-classification jets and mechanical MRF diverter gates actuate with crisp, decisive, low-latency precision (`cubic-bezier(0.16, 1, 0.3, 1)`).

## 2. Color Palette & Surface Tokens

Derived from unbleached recycled newsprint stock, deep forest-ink stencil typography, and municipal cart pigments. All text pairings exceed WCAG AA (`4.5:1` for body copy, `3:1` for large display type).

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--ground` | `#F5F3EC` | Recycled newsprint primary canvas |
| `--surface` | `#FDFCF8` | Warm specification sheet card surface |
| `--surface-alt` | `#EAE6DA` | Milled pulp secondary well and control track |
| `--ink` | `#0E1B16` | Deep forest-ink primary typography |
| `--muted` | `#3D5249` | Tinted secondary specification copy (passes AA on `--ground` and `--surface`) |
| `--line` | `#CEC9B8` | 1px technical grid hairlines (`~16%` ink density) |
| `--line-strong` | `#0E1B16` | Structural index rule |
| `--accent` | `#047857` | Municipal Cart Emerald (primary action, valid UPC, curbside acceptance) |
| `--accent-hover` | `#065F46` | Deepened cart emerald for active/hover states |
| `--accent-Wash` | `#D1FAE5` | Tinted emerald surface for accepted stream badges |
| `--amber` | `#D97706` | Contamination Amber (split disposal, grease/liquid preparation warning) |
| `--amber-wash` | `#FEF3C7` | Tinted amber surface for moderate/high contamination notices |
| `--hazard` | `#DC2626` | Hazard Crimson (MRF shaft tanglers, lithium thermal runaway, rejected loads) |
| `--hazard-wash` | `#FEE2E2` | Tinted crimson surface for prohibited curbside items |

## 3. Typography & Hierarchy

- **Primary Sans (`--font-sans`):** the system UI stack (`-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, system-ui, sans-serif`). No web fonts are loaded, so the page renders the same offline. Carries headings, tables and control labels with tight display tracking (`-0.02em`) and clear weight contrast.
- **Editorial Accent (`--font-serif`):** `'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif` italic, used once inside the hero statement.
- **Technical Monospace (`--font-mono`):** `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`. Reserved for GS1 barcodes, SPI resin codes (`#1` to `#7`), contamination scores (`0` to `100`), weight limits and facility addresses.
- **Numeric Discipline:** `font-variant-numeric: tabular-nums` enforced across all barcode inputs, contamination gauges, batch counters, and ordinance tables.

## 4. Layout Architecture & Craft Floor Rules

1. **Four-Corners Civic Frame:** Top-left displays the `BinCheck` specification mark and ordinance edition; top-right houses the jurisdiction switcher (`Seattle, WA`, `Portland, OR`, `Side-by-Side Comparison`); bottom-left anchors King County HHW / Metro Central facility coordinates; bottom-right provides the one-click 1-page kitchen print action.
2. **Tactile Barcode & Polymer Deck:** Combines a GS1 Modulo-10 optical laser scan-line sweep on lookup with an interactive 7-polymer SPI resin selector (`#1 PETE` through `#7 Other`), custom stroke-matched SVG chasing-arrows and hazard icons, and a flat-lay photograph of a PET bottle, an HDPE milk jug, a glass jar and lid, corrugated cardboard, and an aluminum can beside a green recycling bin (`img/hero-materials.png`). An inline SVG diagram of an MRF optical sorter serves as the fallback.
3. **Interactive Cart Contamination Gauge:** Replaces generic progress bars with a calibrated 0-100 MRF risk scale marking the exact thresholds for `LOW` (`0-24`), `MODERATE` (`25-54`), `HIGH` (`55-84`), and `CRITICAL` (`85-100`) facility rejection.
4. **Anti-Slop Guarantees:** Zero em-dashes or en-dashes, zero uppercase eyebrow kickers above headings, zero emoji icons (100% custom inline SVGs with consistent `1.75px` stroke weight), zero `border-left` stripes thicker than `1px`, and full browser surface theming (`::selection`, `::-webkit-scrollbar`, `:focus-visible`, `@media print`, and `@media (prefers-reduced-motion: reduce)`).


## Verdict colors (2026-11-18)

Every place a disposal verdict appears (result banner, comparison columns, search results, calculator) uses one color and one icon per engine stream.

| Verdict | Engine stream | Color | Icon |
| --- | --- | --- | --- |
| Recycle | `RECYCLE_CART` | `#047857` | chasing arrows |
| Trash | `TRASH_CART` | `#374151` | bin |
| Drop-off | `SPECIAL_DROPOFF` | `#B4410A` | map pin |
| Yard waste | `GREEN_WASTE` | `#3F6212` | leaf |
| Organics | `ORGANICS_CART` | `#0F766E` | leaf |
| Glass bin | `GLASS_BIN` | `#A16207` | chasing arrows |
| Split it | `SPLIT_DISPOSAL` | `#6D28D9` | splitting arrows |

White text on each color passes WCAG AA (lowest is Recycle at 5.5:1). "Yard waste" is the cities' green waste collection, not a backyard compost bin, so the page does not call it compost. "Organics" is the curbside food & yard waste cart (Seattle) or green compost bin (Portland), and "Glass bin" is Portland's separate yellow glass-only bin; Seattle takes clean glass loose in the recycling cart instead.

## Workbench components (2026-11)

The municipal diff, cascade lab, signed audit panel and self-test panel reuse the specification-sheet grammar: `--surface` cards, 1px `--line` hairlines, `tabular` figures and the verdict palette. Three additions stay inside that system:

1. **Profile chips.** Snapshot profiles (Seattle, Portland) and archetype profiles share one table frame, but archetypes are always labeled as illustrative planning models, never with a city source link.
2. **Cascade stages.** Each hazard scenario renders as a numbered stage list; unreached stages keep full-contrast `--muted` text with a dashed count marker (no opacity fade, so they stay WCAG AA legible), reached stages get a solid `--hazard` count marker, and the card carries the severity accent (`--amber` for process damage, `--hazard` for line stop and facility emergency).
3. **Signature block.** The audit digest is set in `--font-mono` inside a `--surface-alt` well so the 64-hex tag reads as a specification value, and the integrity disclaimer sits beneath it in `--muted` small print.

The organics stream carries its own teal palette (`#0F766E`, leaf icon) and the glass-only bin its own gold palette (`#A16207`, chasing-arrows icon), so both verdicts read as curbside collection streams rather than a backyard pile or a generic recycling badge.

## Craft pass (2026-11-25)

- **Control borders.** Text inputs, selects, textareas, outline buttons, demo pills, resin buttons, guided cards and search hits use `--control-border` (`#857F6B`, at least 3.2:1 on `--surface`, `--ground` and `--surface-alt`, measured for WCAG 1.4.11). Sliders, checkboxes and the segmented switches were not part of that measurement. `--line` stays the 1px hairline for cards and tables.
- **Header.** One compact row of brand, language, jurisdiction and print, with the section nav as one row: on mouse and trackpad screens it wraps when it does not fit, on touch screens it scrolls sideways. It is sticky only from 1100px, where it is two rows; below 1280px the print action is icon-only with its label kept as the accessible name. On phones, brand, language and print share the first row.
- **Batch table verdicts.** Each city cell shows the stream's verdict pill (one color and icon per stream, as in the verdict table above) with the city's own label underneath, instead of a wrapped multi-line badge.
- **Kitchen guide statuses** carry a check, alert or cross icon as well as color, and the guide restores real table layout in print so it fits one Letter page in English and Spanish.
- **Type floor.** HTML UI text is at least 12px (`0.75rem`); the cart chart's SVG axis labels are 11px.
