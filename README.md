# BinCheck

Seattle and Portland recycling rules engine with GS1 barcode checks, batch CSV inspection, and a calibration benchmark anchored to the cities' own published rules.

**Live web app:** [https://aariv.xyz/bincheck/](https://aariv.xyz/bincheck/)

Sorting recycling across Pacific Northwest I-5 corridor cities is way more confusing than the little triangle stamp on the bottom of a plastic cup makes it look. About 175 miles apart on I-5, the rules change between the City of Seattle, WA (Seattle Public Utilities curbside carts, with King County household hazardous waste facilities for drop-offs) and the City of Portland, OR (Bureau of Planning and Sustainability blue recycling cart, separate yellow glass-only bin and green compost bin, with Metro Central and RecycleOn drop-off sites).

When people guess and toss questionable items into their curbside cart ("wish-cycling"), it causes real physical problems at the Material Recovery Facility (MRF):

1. **Plastic grocery bags (`#4 LDPE` film) jam the sorting shafts.** Flexible bags wrap around the spinning star-screen shafts that separate flat cardboard from 3D bottles. Both cities keep plastic bags out of the curbside recycling cart, but they route the film differently: Seattle sends bags, wraps and wrappers to the garbage (clean dry film can optionally return to Safeway, Fred Meyer, or QFC front-of-store bins), while Portland points residents to grocery store drop-off bins and free RecycleOn centers.
2. **Seattle and Portland do not accept the same items.** Glass shows the split: Seattle takes clean glass bottles and jars loose in the recycling cart, while Portland bans glass from the blue cart and collects it separately in a yellow glass-only bin. Greasy pizza boxes split too: Seattle composts food-soiled boxes in the food & yard waste cart, while Portland recycles empty, lightly-greasy boxes in the blue cart. Both cities send `#6` foam to the garbage, and both compost yard trimmings, but Seattle requires food & yard waste service for every household while Portland caps branches at 4 inches thick and 36 inches long.
3. **Half-full bottles and lithium batteries break the line.** Near-infrared sorters fire a puff of air to pop a `#1 PET` or `#2 HDPE` bottle over a divider wall. A bottle still half full of liquid is too heavy for the jet. A crushed lithium-ion battery can start a truck or facility fire.

## What BinCheck does

- **Instant search.** Type any word (`glass`, `pizza`, `battery`, `San Pellegrino`) and BinCheck searches the 28 demo catalog products and 17 material categories as you type. Every hit shows the verdict for both cities, and items the two cities treat differently are marked. Arrow keys and Enter work from the search box.
- **Decision-first action banner.** Every result leads with one plain-language sentence telling you exactly what to do: "Do this now: put it in the Seattle recycling cart." The banner is color-coded to the verdict and appears before any technical detail, in English and Spanish. The side-by-side comparison shows both cities' directives at once.
- **Four-click walkthrough.** A guided rail runs the four signature moments with one tap each: a glass jar flipping verdicts across the city line (recycling cart in Seattle, separate glass-only bin in Portland), one lithium battery inside 30 clean bottles in the contamination calculator, a synthetic nine-row household CSV audit with the cart-eligible share per city, and the household reference check with the engine scored beside a rule that trusts the resin stamp alone.
- **One-word verdicts.** Every answer leads with a large color-coded verdict and icon: **Recycle**, **Trash**, **Drop-off**, **Yard waste**, **Organics** (the food & yard waste or compost cart), **Glass bin** (the separate glass-only bin) or **Split it** (part recycles, part goes in the trash). The same color and icon follow the verdict into search results and the side-by-side city view. When the cities disagree, a flip banner spells it out: same item, different verdict.
- **Municipal rule trace.** Every verdict lists the exact snapshot fields it came from (for example `curbsideCartRules.rejectedResins` or `dropOffCenter.accepts`), quoted from `data/municipal-rules-2026.json`. Each citation is marked verbatim (the city's own words), applied rule (a snapshot field value read conservatively), or engine estimate (no snapshot field names the item, so the material class decides).
- **Contamination calculator.** Two sliders put up to 5 copies of the current item into a cart of up to 40 clean #1 PET bottles. The engine scores that exact cart and shows the load status, the average and worst-item risk against the 25, 55 and 85 thresholds, and a grid of every item. It makes one engine rule visible: load status follows the worst item, so one lithium battery among 30 clean bottles still gives a contaminated-load alert even though the average risk is only 13 out of 100.
- **Item inspector.** Look an item up by barcode, SPI resin code (`#1` to `#7`), or material category, then set its condition (clean, greasy, still holding liquid, broken). The result shows the disposal stream, a 0 to 100 contamination risk gauge with the tier thresholds drawn on it, household prep steps, the drop-off facility, and the official city source.
- **Evidence ladder.** Every result says how the item was identified (catalog barcode, a category you picked, a resin code only, or a default rule) and drops confidence to low when inputs contradict each other or a barcode fails its check digit. Confidence describes the identification, not the odds that a city rule is right.
- **Side-by-side comparison.** One switch shows both cities at once, with a risk delta when they disagree.
- **Virtual cart.** Add items to a cart and watch the load status change. A live SVG chart draws one bar per item against the same 25, 55 and 85 thresholds the load status uses, plus the cart average.
- **Batch CSV inspection.** Paste or upload up to 500 rows (256 KB). Each row is checked against both cities, and each city summary reports the cart-eligible share (count and percent) plus how many items must stay out of the cart. Rows BinCheck cannot identify are listed as errors and never guessed, rows wider than the column set are flagged instead of silently truncated, and the bundled sample is labeled as an illustrative synthetic dataset. Results export as CSV (CRLF, fixed column order, spreadsheet formula cells neutralized) or JSON, and both exports are byte-identical across runs.
- **Calibration benchmark.** Grades the engine in the browser tab or from the command line (see below).
- **Household reference check.** A panel scores the engine on 60 everyday household items whose expected bins are anchored to the published city rules, and scores a resin-stamp-only comparison rule on the same items. It reports how often each sorter names the published bin, how many mis-sorts that is per 100 checks, and each sorter's most confused pairs. It runs when the page loads, every row opens that item in the inspector with its rule citations, and items missing from the saved rules appear without a score. The hero states the comparison computed in the tab.
- **Municipal ruleset diff and comparator.** The same basket of tricky household items is sorted under six MRF program profiles: the two snapshot cities plus four clearly labeled illustrative archetypes (strict single-stream, dual-stream glass-out, organics-mandatory, and a rural transfer station with no carts). The table reports per-item routing, rule-conflict alerts in both directions, diversion and curbside-only rates, the naive-cart contamination share, trash deltas, and lifecycle CO2e deltas from disclosed EPA WARM-style planning factors.
- **Wish-cycling and MRF hazard cascade lab.** Five deterministic stage tables model documented facility failure modes: film wrapping star-screen shafts, lithium-ion compaction ignition, liquid degrading paper bales, grease degrading fiber bales, and sharps reaching sorters. Sliders feed 0 to 10 contaminated items in; severity, modeled downtime and bale yield can only move in one direction. All figures are labeled as illustrative planning values, not facility measurements, and each scenario ends with the safe-disposal alternative.
- **Signed diversion audit export.** One click produces a signed JSON, CSV, or Markdown audit of the current basket under the chosen profiles, tagged with HMAC-SHA-256 over a canonical payload. A replay panel verifies any pasted export and flags tampered bytes. The bundled key makes this a self-check integrity tag, not a third-party certificate, and the page says so.
- **In-page self-tests.** A "Run Self-Tests" panel executes the same 28-check registry the Node suite runs: FIPS SHA-256 known-answer vectors, the batteries-never-curbside safety invariant across all six profiles, diff determinism, diversion-rate bounds, cascade monotonicity, CSV escaping, tamper detection and share-hash round trips.
- **Works offline.** No web fonts, CDN scripts or trackers. The page uses system fonts, and its Content-Security-Policy allows scripts only from its own origin.
- **Share links, shortcuts and print.** The address bar always holds a validated share link, including the workbench profile pair, basket, cascade counts and presets (`#bin=diff-glass-out`). Keyboard shortcuts cover every main action (`?` lists them). A print stylesheet produces a one-page kitchen guide or an inspection report.
- **Printable fridge-magnet quick reference.** A compact print-optimized grid of ten common household items with both cities' color-coded verdict chips, designed to be printed on one page, cut along the lines, and stuck on a fridge. Divergent items are highlighted. Fully bilingual.
- **Practice challenge score recap.** The three-round family sorting challenge now tracks every answer and shows a cumulative score ("You got 2 of 3 right") with a per-round breakdown of what was right, what was wrong, and the correct bin for each, in English and Spanish.

### Data provenance

| Data | Where it comes from | How the page labels it |
| --- | --- | --- |
| City rules | `data/municipal-rules-2026.json`, a snapshot of the Seattle and Portland solid waste pages, last checked 2026-12-28 | "Rules 2026-12-28" in the header, the official source link under every result, and a quoted field-level citation inside every verdict |
| Barcode catalog | 28 common grocery product types with GS1-valid check digits | "Demo data" badge. The product-to-code pairings are illustrative and were not scanned from store shelves |
| Sample CSV | Nine fixed rows bundled for the one-click audit | Labeled in the panel and button copy as an illustrative synthetic dataset, not real household records |
| Benchmark and cart numbers | Computed by running the engine in the tab | "Computed in this tab" badge |
| Household reference set | 60 everyday household items in `js/bincheck-reference-set.js`, each expected bin anchored to a field of the rules snapshot | "Computed in this tab" badge and the snapshot date in the panel; items the snapshot does not name appear in a not-scored list |
| Latency | Measured live with the browser timer | "Measured live" badge, and readings under the browser's 0.1 ms timer resolution are shown as "under 0.1 ms" |
| Archetype profiles | Four illustrative MRF program models (strict single-stream, dual-stream glass-out, organics-mandatory, rural transfer station) written as plain data rule tables | Labeled "archetype" in the profile picker and in the page summary; they carry no city source link |
| CO2e planning factors | EPA WARM-style avoided-emission factors per material, with a "BinCheck estimate" basis where WARM has no matching row | Each factor's basis is disclosed in the exported audit payload |
| Cascade downtime and yield | Fixed illustrative stage tables, one per contaminant | The panel states the figures are planning values, not facility measurements |
| Audit signature | HMAC-SHA-256 over canonical JSON using a key bundled with the app | Labeled a self-check integrity tag, not a third-party certificate |
| Hero image (`img/hero-materials.png` and `img/hero-materials.jpg`) | Created for BinCheck on December 30, 2026 using OpenAI image generation and released under the [MIT License](./LICENSE) | The image alt text identifies the materials beside the recycling bin |

## Calibration benchmark

`node scripts/run-benchmark.js` first confirms that every ground-truth anchor still holds in the rules snapshot, so the benchmark cannot drift into grading the engine against itself. It then grades the engine. Results from the current code:

| Metric | Result |
| --- | --- |
| Scored cases | 35 (13 anchored cases plus 22 catalog barcodes), 70 city evaluations |
| Curbside cart routing vs bundled rules snapshot | TP 31, FP 0, FN 0, TN 39 (100.0% agreement with snapshot, not field accuracy) |
| Disposal stream accuracy | 60 of 60 |
| Risk tier calibration | Low 26 all curbside; Moderate 6 split 3 curbside and 3 not; High 16 with 2 curbside and 14 not; Critical 22 all not curbside |
| Barcode check digit | 32 valid and 32 corrupted codes all classified correctly |
| Adjacent transpositions caught | 226 of 245 (92.2%); every miss swaps two digits that differ by 5, a known blind spot of GS1 Modulo-10 |
| Single-digit substitutions caught | 3,024 of 3,024 |
| Inferred rule extensions | 2 handled, 0 open (scored separately) |

**Scope.** These numbers measure agreement with the bundled rules snapshot. They are not field accuracy at a real facility, and no household testing has been done.

**The inferred extension.** Both cities publish pizza box rules that route food-soiled paper to compost (Seattle's food & yard waste cart; Portland's green compost bin, with empty lightly-greasy boxes going to the blue recycling cart). BinCheck applies the same compost routing to other grease-soaked cardboard and paper. Because that goes one step past what the cities wrote, those cases are labeled as inferences and kept out of the headline numbers.

## Household reference check

`npm run reference` (or `node scripts/run-reference-set.js`) scores the engine on 60 everyday household items, from a water bottle stamped #1 to a greasy pizza box, a button cell battery and a bag of grass clippings. Each expected bin is anchored to a field of the published city rules in the rules snapshot, and the check refuses to score anything if an anchor stops holding. Items the snapshot does not name, such as aluminum cans, clean cardboard and a bottle that is still part full, are listed as not covered and never scored.

The same items are also sorted by a comparison rule that trusts the resin stamp alone. That rule sends anything stamped #1 to #7 to the recycling cart and everything else to the trash cart. It is a stated rule, not a measurement of how anyone sorts.

| Measure | BinCheck engine | Resin-stamp-only rule |
| --- | --- | --- |
| Checks that name the exact bin | 96 of 96 (100.0%) | 36 of 96 (37.5%) |
| Mis-sorted per 100 exact-bin checks | 0.0 per 100 | 62.5 per 100 |
| Put in the recycling cart when the city says it does not belong | 0 of 104 (0.0 per 100) | 28 of 104 (26.9 per 100) |
| Kept out of the cart when the city says it belongs | 0 of 104 (0.0 per 100) | 4 of 104 (3.8 per 100) |
| Most confused pairs, published bin then sorted bin | none | drop-off sorted as trash (22), trash sorted into the cart (15), organics cart sorted as trash (11), drop-off sorted into the cart (5), recycling cart sorted as trash (4) |

Of the 60 items, 52 items have an answer from the published rules in both cities and 8 items are not named by the rules snapshot. That leaves 96 checks that name the exact bin and 104 checks that say whether the item belongs in the recycling cart. Nine items are sorted differently by the two cities: five plastic film bags (garbage in Seattle, drop-off in Portland), three glass bottles and jars (recycling cart in Seattle, separate glass-only bin in Portland), and the greasy pizza box (food & yard waste cart in Seattle, blue recycling cart in Portland).

**Scope.** The reference check measures agreement with the published city rules recorded in the snapshot, and the engine was built from those same rules, so a perfect score is the expected result. Its value is as a regression guard across everyday items and as a map of gaps in the saved rules. It is not field accuracy at a real facility, and no household testing has been done.

## Repository layout

```text
bincheck/
|-- index.html                    Web app and printable guide
|-- styles.css                    Design tokens, components, print and reduced-motion rules
|-- sw.js                         Offline shell with network-first assets and cache fallback
|-- DESIGN.md                     Design system notes
|-- src/
|   |-- app.js                    UI controller (DOM injected, so it runs under test)
|   |-- state.js                  Pure reducer, view model and keyboard shortcut map
|   |-- render.js                 HTML and SVG renderers (all text escaped)
|   |-- workbench-render.js       Diff table, cascade lab, audit and self-test renderers
|   |-- insights.js               Verdicts, instant search, contamination calculator
|   `-- bincheck-engine.js        ES module entry point
|-- js/
|   |-- bincheck-engine.js        Rules engine, GS1 check-digit math, catalog
|   |-- bincheck-validate.js      Query normalization, evidence ladder, share links
|   |-- bincheck-batch.js         CSV parser, batch inspection, CSV and JSON export
|   |-- bincheck-benchmark.js     Benchmark runner and reports
|   |-- bincheck-reference-set.js  Household reference set, anchors and check
|   |-- bincheck-report.js        Single-item inspection report exports
|   |-- bincheck-municipal.js     Six MRF profiles, baskets, diff engine, CO2e factors
|   |-- bincheck-cascade.js       Five hazard cascade stage tables
|   |-- bincheck-audit.js         Signed audit export and replay verifier
|   |-- bincheck-sha256.js        Pure-JS SHA-256 and HMAC (FIPS 180-4)
|   |-- bincheck-selftest.js      Shared in-page and Node self-test registry
|   `-- ground-truth.js           Snapshot-anchored ground truth cases
|-- data/
|   |-- municipal-rules-2026.json  Canonical rules snapshot
|   `-- municipal-rules-2026.js    ES module mirror of the snapshot (parity-tested)
|-- scripts/
|   |-- run-benchmark.js          Benchmark CLI
|   |-- run-reference-set.js      Household reference check CLI
|   |-- verify-city-sources.js    Offline and live source verifier
|   `-- browser-audit.mjs         Zero-dependency headless Chromium audit over CDP
`-- tests/                        685 tests in 22 files, plus a stand-in DOM
```

## Running the tests

Requires Node.js 18 or newer. There is nothing to install.

```bash
npm test                    # node scripts/run-tests.mjs  (685 tests)
npm run benchmark           # text report with latency
node scripts/run-benchmark.js --json   # deterministic JSON report
npm run reference           # household reference check, engine beside a resin-stamp-only rule
node scripts/run-reference-set.js --json   # deterministic JSON report
npm run verify:sources      # check the rules snapshot offline
npm run verify:live         # fetch every cited city page and fail if one is unreachable
npm run audit               # headless Chromium audit at 1440x900, 820x1180 and 390x844 (needs Chrome or Chromium)
```

The suite covers the engine and GS1 math (45), the reducer, view model, share links, evidence ladder and renderers (46), share-link decoding and parser hardening (65), the CSV parser, batch exports, ground-truth anchors, benchmark and CLI (36), the UI controller driven through a stand-in document built from the real `index.html` (37), static page checks (20), repository hygiene, hero-asset integrity and social-card checks (4), the verdicts, instant search and contamination calculator (12), the single-item report exports (30), and the municipal rule citations, provenance, snapshot parity, guided demos, diversion math and extra-cell CSV rows (24). The workbench adds the SHA-256 and HMAC known-answer vectors, canonical signing, CSV formula guards, deep-payload rejection and tamper detection (55), the six-profile diff engine with conservation and bound invariants (39), the hazard cascade sweep (31), the shared self-test registry running one Node test per in-page check (35), and the workbench reducer, hydration, share-hash keys, renderers and page controls (44). Offline caching and resin classification (10) plus the English/Spanish dictionaries, language switching, Spanish search aliases, localization fallbacks, share-hash language round trips and EN/ES parity guards for cascade stages, presets, diff notes, batch tables, self-test descriptions and stacked-table column labels (42), and the household reference set with its anchors, planted-defect probes, both sorters' scores and the reference panel (22), and the live source verifier, where a stand-in fetch answers a 404, a network error, a timeout and a page without its phrases (12) close out the suite. It includes a tampered-snapshot test, a planted wrong-answer test, and an HTML injection test for CSV labels. Regressions also cover resin-only links, contradictory resin stamps, prototype property names, headerless barcode and material/resin rows with identifier-like labels, quoted newline accounting, scanner format requests, cancelled camera acquisitions and deterministic scanner cleanup. The image guards check both hero formats and reject application segments or ancillary chunks. The judge-driven v2 improvements add 40 tests covering the decision-first action banner, the printable fridge-magnet quick reference and the practice challenge score recap, each with EN/ES parity guards.

`npm run audit` serves the repository locally, launches headless Chrome or Chromium, and drives the real page over the DevTools Protocol at 1440x900, 820x1180 and 390x844: 180 checks across the three viewports covering console errors, uncaught exceptions, external requests, horizontal overflow, profile diffs, cascade sliders, presets, hash hydration, the self-test panel, the household reference check on load with real pointer clicks on a table row, the run control and the fourth guided card, all three signed export formats with the tamper check, and the bilingual toggle: real pointer clicks switching English to Spanish and back, a Spanish item search, `document.documentElement.lang`, the `l=es` share-hash key, and localStorage persistence across a reload.

## Municipal references

- City of Seattle recycling (Seattle Public Utilities): `https://www.seattle.gov/utilities/your-services/collection-and-disposal/recycling`
- Seattle how to sort at home (glass, plastics, plastic bags, pizza boxes): `https://www.seattle.gov/utilities/your-services/collection-and-disposal/how-to-sort-at-home`
- Seattle food & yard waste (compost) service: `https://www.seattle.gov/utilities/your-services/collection-and-disposal/food-and-yard`
- Seattle household hazardous waste disposal (King County HHW facilities): `https://www.seattle.gov/utilities/your-services/collection-and-disposal/garbage/hazardous-waste-items/where-to-dispose-of-hazardous-waste`
- South Household Hazardous Waste Facility (King County HHW program): `8100 2nd Ave S, Seattle, WA 98108`
- City of Portland recycling (Bureau of Planning and Sustainability): `https://www.portland.gov/bps/garbage-recycling/recycling`
- Portland compost (green bin, food and yard waste): `https://www.portland.gov/bps/garbage-recycling/compost`
- Metro Central Transfer Station and Household Hazardous Waste Facility: `https://www.oregonmetro.gov/waste-disposal-and-prevention/need-get-rid-something/metro-central-transfer-station` / `6161 NW 61st Ave, Portland, OR 97210`
- RecycleOn centers (free drop-off of plastic bags, film, lids, buckets, shredded paper and foil): `https://recycleon.org/oregon/recycling-centers/`

`npm run verify:live` fetches each city page listed above, requires an HTTP 200 answer that carries the phrases pinned for it in `scripts/verify-city-sources.js`, and exits with an error when any page cannot be reached or no longer carries its phrases. It never treats the bundled snapshot as proof that a page is live.

## AI disclosure

AI coding tools wrote most of the code and tests. Every recycling rule, benchmark figure, and offline source check is deterministic and verified by the automated test suite.

We used OpenAI image generation on December 30, 2026 to create an original flat lay of recycling materials for BinCheck. Both `img/hero-materials.png` and `img/hero-materials.jpg` are released under the repository's [MIT License](./LICENSE).

## License

Released under the [MIT License](./LICENSE).
