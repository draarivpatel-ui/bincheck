# BinCheck Devpost submission text

Paste-ready sections for the Devpost project page. Every number in this file was measured on 2026-12-29 (UTC) and matches the README. The table at the end names the command behind each number. Rerun those commands before pasting if the code changes.

Before you paste, read the first-person sentences and make them yours. This file does not name the event you are submitting to, and the README links no recorded demo video, so add both in the Devpost form. Read the limits section under Accomplishments before pasting it, because the better fix is to update the rules snapshot and then shorten that section.

## Tagline

Which bin for this item, for Seattle and Portland, with the city rule quoted beside every answer.

## Inspiration

Seattle and Portland sit about 175 miles apart on I-5, and they do not publish the same recycling rules. An empty pizza box with a small grease stain and no food residue goes in Seattle’s compost cart and Portland’s recycling cart. Faced with that doubt, many people put the item in the recycling cart and hope for the best. Sorting facilities call this wish-cycling. Plastic film wraps around the spinning shafts that separate paper from containers, and a lithium battery crushed in a collection truck can start a fire.

A child who learns to put a clean glass jar in Seattle’s mixed recycling cart needs a different rule in Portland, where glass goes in a separate bin. With BinCheck, children and parents can guess where an item goes, compare the two answers and read the city guidance together.

## What it does

BinCheck is a static web page. Look an item up by barcode, by the resin number stamped on it, or by material, set its condition, and it returns the disposal stream for Seattle, for Portland, or for both cities side by side.

- **A verdict with its evidence.** Every answer names the field of the city rules it came from and quotes that field. Each quote is labelled as the city's own words, as a rule the app applied, or as an estimate where no published rule names the item.
- **A decision-first action banner.** Every result leads with one plain-language sentence: "Do this now: put it in the Seattle recycling cart." Color-coded to the verdict, in English and Spanish, before any technical detail.
- **A printable fridge-magnet quick reference.** Ten common household items with both cities' color-coded verdicts on one printed page, designed to be cut out and stuck on a fridge.
- **A practice challenge with a score recap.** Three sorting questions for families, now with a cumulative score and per-round review at the end.
- **The city line made visible.** When the two cities disagree, a banner says so. Of 60 everyday items, 9 sort differently in the two cities.
- **A contamination calculator and a virtual cart.** Up to 5 copies of an item go into a cart of up to 40 clean bottles. The load status follows the worst item, so one lithium battery among 30 clean bottles still flags the load.
- **Batch inspection.** Paste or upload up to 500 rows of CSV. Rows the app cannot identify are listed as errors and never guessed.
- **A household reference check.** The app scores itself on 60 everyday items against the published rules, beside a comparison rule that trusts the resin stamp alone.
- **A calibration benchmark, a six-profile rule comparator, a hazard cascade lab and a signed audit export** with an in-page tamper check.
- **In-page self-tests.** A Run Self-Tests panel runs the same 28 checks that the test suite runs.

The page works in English and Spanish, loads no third-party scripts, and keeps working offline after the first visit.

## How we built it

BinCheck is plain JavaScript, HTML, CSS and SVG, with no framework, no build step and no dependencies. The interface is a pure reducer plus renderers, and the controller takes its document as a parameter, so the whole interface runs under Node's built-in test runner against a stand-in document built from the real page.

The rules are a dated snapshot of the two cities' published pages, dated 2026-12-28. Two checks keep that snapshot honest.

- **Expected answers come from outside the engine.** Each case in the calibration benchmark points at a field of the snapshot rather than at the engine's own output, and the benchmark refuses to score anything if one of those anchors stops holding.
- **The source pages are checked live.** `npm run verify:live` fetches all 8 city pages that the rules rest on. Each page must answer HTTP 200 and carry the phrases pinned for it, and the command exits with an error when any page cannot be reached. It reads only the text a visitor can see, so a script cannot satisfy a check. A test feeds the command a 404, a network error, a timeout and a page without its phrases, and each one fails the run.

## Challenges

**A source page that moved.** City web teams reorganize their sites, and an address the app linked to began answering 404. The first version of the live check reported the 404 but still returned an overall pass, because it fell back to the bundled snapshot. Every cited address is now verified against the cities' current pages, the live check fails on any page it cannot reach, and a test keeps retired addresses out of the app.

**Gaps in the saved rules.** [Portland’s recycling guide](https://www.portland.gov/bps/garbage-recycling/recycling) lists beverage cans, flattened cardboard boxes and newspapers. Our saved rules omit these examples. BinCheck leaves all 8 uncovered items in the 60-item reference set unscored.

**A rule the cities wrote for one item.** Both cities publish pizza box rules that send food-soiled paper to compost (Seattle's food & yard waste cart, Portland's green compost bin). BinCheck applies the same compost routing to other grease-soaked cardboard. Because that goes one step past what the cities wrote, those cases are labelled as inferences and kept out of the headline benchmark numbers.

**Markup that hides a phrase.** The first version of the live check matched phrases against raw page source. A style tag or a character reference inside a sentence split the phrase, so a page could carry a rule and still fail the check. The check now reduces each page to readable text first.

## Accomplishments

- **685 automated tests and 180 headless browser checks pass**, in English and in Spanish, at a desktop, a tablet and a phone width.
- **The engine agrees with the published rules on every scored reference check.** It names the published bin in 96 of 96 checks. A rule that trusts the resin stamp alone names it in 36 of 96.
- **The benchmark reproduces.** It scores 35 cases across 70 city evaluations with 0 false positives and 0 false negatives, catches 3,024 of 3,024 single-digit barcode errors, and catches 226 of 245 adjacent digit swaps. Every swap it misses exchanges two digits that differ by 5, a known blind spot of the barcode's own check formula.
- **Every city page the rules rest on was reachable on 2026-12-28.** All 8 pages answered HTTP 200 and carried their pinned phrases.

**Limits, in plain words.** These numbers measure agreement with rules recorded in the snapshot. They are not accuracy at a real recycling facility, and no household testing has been done. The barcode catalog is illustrative demo data. The live check proves that each cited page exists and is the right page, and that it still carries the pinned phrases. It does not prove that every sentence in the snapshot still matches that page. The app quotes the snapshot, so any answer stays out of date until the snapshot is rewritten and re-verified.

## What we learned

- A check that cannot fail is not a check. The live source check used to report a 404 and still pass. A verifier has to be able to say no, and a test has to prove that it will.
- Expected answers must live outside the thing being tested. Anchoring every benchmark case to a field of the rules, and refusing to score when an anchor breaks, is what stops a benchmark from grading the engine against itself.
- A city guide can cover more than our snapshot. We show estimates for the 8 items outside our saved rules and exclude them from the score.

## What's next

- To test whether children learn the rules, ask families to sort pictures of everyday items before using BinCheck and a different, comparable set afterward without hints. Compare the share of correct bins for each city. This is a proposed test.
- Running the live source check on a schedule, so a moved page is caught on the day it moves.
- Adding more cities along the I-5 corridor.

## AI disclosure

AI coding tools wrote most of the code and tests under solo human direction. The app applies saved rules locally.

## Built with

JavaScript, HTML, CSS and SVG, the Node.js built-in test runner, and headless Chrome for the browser audit. There are no libraries and no runtime dependencies.

## Try it out

- Live app at https://aariv.xyz/bincheck/
- Source code at https://github.com/draarivpatel-ui/bincheck

## Where each number comes from

Measured on 2026-12-29 (UTC) on Node v26.8.1.

| Number | Source |
|---|---|
| 685 automated tests passing | `npm test` |
| 180 headless Chromium checks passing at 1440x900, 820x1180 and 390x844 | `npm run audit` |
| 28 in-page self-tests | `SELF_TESTS` in `js/bincheck-selftest.js`, run by the same file's `run` function |
| 8 city pages answering HTTP 200 and carrying their phrases | `npm run verify:live` |
| A 404, a network error, a timeout and a page without its phrases each fail the live check | `tests/source-verifier.test.js` |
| 35 benchmark cases and 70 city evaluations | `node scripts/run-benchmark.js` |
| 31 true positives, 39 true negatives, 0 false positives, 0 false negatives | `node scripts/run-benchmark.js` |
| 3,024 of 3,024 single-digit errors and 226 of 245 adjacent swaps (92.2%) | `node scripts/run-benchmark.js` |
| 60 reference items, 52 covered in both cities, 0 covered in one city, 8 outside the snapshot | `npm run reference` |
| 96 exact-bin checks and 104 recycling-cart checks | `npm run reference` |
| 96 of 96 for BinCheck against 36 of 96 for the resin-stamp-only rule | `npm run reference` |
| 9 items the two cities sort differently | `npm run reference` |
| Up to 500 rows and 256 KB in a batch | `BATCH_LIMITS` in `js/bincheck-batch.js` |
| Up to 5 item copies among up to 40 bottles, and one battery among 30 bottles | `src/insights.js`, covered by `tests/insights.test.js` |
