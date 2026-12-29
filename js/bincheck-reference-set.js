/**
 * BinCheck household reference set.
 *
 * A labelled set of everyday household items used to measure how often a
 * sorter names the same bin as the two cities' published recycling rules.
 * Two sorters are scored on the same items:
 *
 *   engine     the BinCheck rules engine.
 *   stampOnly  a comparison rule, not a measurement of how anyone sorts. An
 *              item stamped with a resin code (#1 to #7) goes in the recycling
 *              cart and every other item goes in the trash cart.
 *
 * Labels never come from the engine. Each expected bin is anchored to a field
 * of the municipal rules snapshot (data/municipal-rules-2026.json), the record
 * of the City of Seattle and City of Portland published rules, and
 * runReferenceCheck() refuses to score anything once an anchor stops holding.
 * Where the snapshot does not name an item, that item is reported as not
 * covered and stays out of every denominator.
 *
 * Two label levels are used, as in js/ground-truth.js:
 *   bin   the exact disposal stream, only where an anchor proves it.
 *   cart  whether the item belongs in the curbside recycling cart, which a
 *         resin the rules reject or list as conditional also proves.
 *
 * Pure and deterministic: no DOM, no clock, no network.
 */

import { RESIN_CODE_METADATA, SUPPORTED_CITIES, evaluateItemDisposal } from "./bincheck-engine.js";
import { CITY_IDS, RULES_SNAPSHOT_META } from "./bincheck-validate.js";
import { checkAnchor } from "./bincheck-benchmark.js";
import { MUNICIPAL_RULES_SNAPSHOT } from "../data/municipal-rules-2026.js";

const SEA = "seattle-wa";
const PDX = "portland-or";

export const REFERENCE_ROOMS = Object.freeze(["kitchen", "bathroom", "paper", "garage", "yard"]);

export const REFERENCE_META = Object.freeze({
  name: "BinCheck household reference set",
  snapshotFile: "data/municipal-rules-2026.json",
  stampOnlyRule:
    "An item stamped with a resin code (#1 to #7) goes in the recycling cart and every other item goes in the trash cart. It is a stated rule used for comparison, not a measurement of how anyone sorts.",
  labelNotes: Object.freeze([
    "bin = the exact disposal stream, scored only where an anchor in the published rules proves it.",
    "cart = whether the item belongs in the curbside recycling cart. Resins the rules reject or list as conditional are not cart-eligible.",
    "Items the published rules snapshot does not name are listed as not covered and are never scored."
  ])
});

function anchor(path, op, value) {
  return Object.freeze({ path, op, value });
}

const accepted = (code) => anchor("curbsideCartRules.acceptedResins", "includes", code);
const conditional = (code) => anchor("curbsideCartRules.conditionalResins", "includes", code);
const rejected = (code) => anchor("curbsideCartRules.rejectedResins", "includes", code);
const bagsNotAllowed = anchor("curbsideCartRules.plasticBagsAllowedInCart", "equals", false);
const cleanGlassAccepted = anchor("curbsideCartRules.acceptsCleanGlassCurbside", "equals", true);
const dropOffAccepts = (pattern) => anchor("dropOffCenter.accepts", "anyMatches", pattern);

function freezeSide(side) {
  return Object.freeze({ ...side, anchors: Object.freeze([...side.anchors]) });
}

function inBothCities(side) {
  const frozen = freezeSide(side);
  return Object.freeze({ [SEA]: frozen, [PDX]: frozen });
}

/* Expected bins, each tied to the published-rule field that proves it. */
const CART_RESIN = Object.freeze(
  Object.fromEntries([1, 2, 5].map((code) => [code, inBothCities({ bin: "RECYCLE_CART", anchors: [accepted(code)] })]))
);
const NOT_CART_RESIN = Object.freeze(
  Object.fromEntries(
    [3, 7].map((code) => [code, inBothCities({ anchors: [conditional(code)] })])
  )
);
const FILM = Object.freeze({
  [SEA]: freezeSide({
    bin: "TRASH_CART",
    anchors: [rejected(4), bagsNotAllowed, anchor("curbsideCartRules.bagNote", "matches", "garbage")]
  }),
  [PDX]: freezeSide({
    bin: "SPECIAL_DROPOFF",
    anchors: [rejected(4), bagsNotAllowed, anchor("curbsideCartRules.bagNote", "matches", "drop-off")]
  })
});
const FOAM = inBothCities({
  bin: "TRASH_CART",
  anchors: [rejected(6), anchor("dropOffCenter.accepts", "noneMatch", "polystyrene|foam|styrofoam")]
});
const CLEAN_GLASS = Object.freeze({
  [SEA]: freezeSide({ bin: "RECYCLE_CART", anchors: [cleanGlassAccepted] }),
  [PDX]: freezeSide({
    bin: "GLASS_BIN",
    anchors: [
      anchor("curbsideCartRules.acceptsCleanGlassCurbside", "equals", false),
      anchor("curbsideCartRules.glassNote", "matches", "yellow glass-only bin")
    ]
  })
});
const BROKEN_GLASS = inBothCities({
  bin: "TRASH_CART",
  anchors: [anchor("curbsideCartRules.glassNote", "matches", "not accepted")]
});
const PIZZA_BOX = Object.freeze({
  [SEA]: freezeSide({ bin: "ORGANICS_CART", anchors: [anchor("curbsideCartRules.greasyPizzaBoxRule", "matches", "food & yard waste")] }),
  [PDX]: freezeSide({ bin: "RECYCLE_CART", anchors: [anchor("curbsideCartRules.greasyPizzaBoxRule", "matches", "blue recycling cart")] })
});
const YARD = inBothCities({ bin: "ORGANICS_CART", anchors: [anchor("curbsideCartRules.greenWasteProgram", "matches", "yard")] });
const BATTERY = inBothCities({ bin: "SPECIAL_DROPOFF", anchors: [dropOffAccepts("batter")] });
const ELECTRONICS = inBothCities({ bin: "SPECIAL_DROPOFF", anchors: [dropOffAccepts("electronic")] });
/* The snapshot names none of these items, so nothing is scored for them. */
const NOT_COVERED = Object.freeze({});

function stampedItem(id, label, room, code) {
  const expect = code === 4 ? FILM : code === 6 ? FOAM : CART_RESIN[code] || NOT_CART_RESIN[code];
  return Object.freeze({
    id,
    label,
    room,
    stamp: code,
    query: Object.freeze({
      materialId: RESIN_CODE_METADATA[code].defaultMaterialId,
      resinCode: code,
      condition: "clean"
    }),
    expect
  });
}

function namedItem(id, label, room, materialId, expect, { condition = "clean", stamp = null, resinCode = null } = {}) {
  return Object.freeze({
    id,
    label,
    room,
    stamp,
    query: Object.freeze({ materialId, resinCode, condition }),
    expect
  });
}

/**
 * Sixty everyday household items. A plastic item is defined by the resin code
 * stamped on it, because that stamp is what a resident sees and what the
 * stamp-only rule reads. `stamp` is that code, or null for an item that
 * carries none.
 */
export const HOUSEHOLD_REFERENCE_ITEMS = Object.freeze([
  stampedItem("pet-water-bottle", "Water bottle stamped #1 (PET)", "kitchen", 1),
  stampedItem("pet-soda-bottle", "Soda bottle stamped #1 (PET)", "kitchen", 1),
  stampedItem("pet-juice-bottle", "Juice bottle stamped #1 (PET)", "kitchen", 1),
  stampedItem("pet-peanut-butter-jar", "Peanut butter jar stamped #1 (PET)", "kitchen", 1),
  stampedItem("pet-salad-dressing-bottle", "Salad dressing bottle stamped #1 (PET)", "kitchen", 1),
  stampedItem("hdpe-milk-jug", "Milk jug stamped #2 (HDPE)", "kitchen", 2),
  stampedItem("hdpe-detergent-jug", "Laundry detergent jug stamped #2 (HDPE)", "kitchen", 2),
  stampedItem("hdpe-juice-jug", "Orange juice jug stamped #2 (HDPE)", "kitchen", 2),
  stampedItem("pp-yogurt-cup", "Yogurt cup stamped #5 (PP)", "kitchen", 5),
  stampedItem("pp-butter-tub", "Margarine tub stamped #5 (PP)", "kitchen", 5),
  stampedItem("pp-takeout-container", "Rigid takeout container stamped #5 (PP)", "kitchen", 5),
  stampedItem("pp-deli-container", "Deli container stamped #5 (PP)", "kitchen", 5),
  stampedItem("pp-sour-cream-tub", "Sour cream tub stamped #5 (PP)", "kitchen", 5),
  stampedItem("pvc-blister-pack", "Rigid blister pack stamped #3 (PVC)", "kitchen", 3),
  stampedItem("ldpe-grocery-bag", "Grocery bag stamped #4 (LDPE film)", "kitchen", 4),
  stampedItem("ldpe-bread-bag", "Bread bag stamped #4 (LDPE film)", "kitchen", 4),
  stampedItem("ldpe-produce-bag", "Produce bag stamped #4 (LDPE film)", "kitchen", 4),
  stampedItem("ps-foam-clamshell", "Foam takeout clamshell stamped #6 (PS)", "kitchen", 6),
  stampedItem("ps-foam-cup", "Foam coffee cup stamped #6 (PS)", "kitchen", 6),
  stampedItem("ps-foam-egg-carton", "Foam egg carton stamped #6 (PS)", "kitchen", 6),
  stampedItem("ps-foam-meat-tray", "Foam meat tray stamped #6 (PS)", "kitchen", 6),
  stampedItem("other-food-pouch", "Multi-layer food pouch stamped #7 (other)", "kitchen", 7),
  stampedItem("other-rigid-bottle", "Rigid water bottle stamped #7 (other)", "kitchen", 7),
  namedItem("glass-salsa-jar", "Glass salsa jar, empty and rinsed", "kitchen", "glass-jar-bottle", CLEAN_GLASS),
  namedItem("glass-beverage-bottle", "Glass beverage bottle, empty and rinsed", "kitchen", "glass-jar-bottle", CLEAN_GLASS),
  namedItem("glass-pickle-jar", "Glass pickle jar, empty and rinsed", "kitchen", "glass-jar-bottle", CLEAN_GLASS),
  namedItem("glass-broken-tumbler", "Broken drinking glass", "kitchen", "broken-glass-ceramic", BROKEN_GLASS),
  namedItem("pizza-box-greasy", "Greasy pizza box", "kitchen", "greasy-pizza-box", PIZZA_BOX, { condition: "greasy" }),
  namedItem("can-aluminum", "Aluminum beverage can", "kitchen", "aluminum-steel-can", NOT_COVERED),
  namedItem("can-steel-soup", "Steel soup can, rinsed", "kitchen", "aluminum-steel-can", NOT_COVERED),
  namedItem("foil-tray-soiled", "Foil baking tray with food residue", "kitchen", "soiled-foil-tray", NOT_COVERED),
  namedItem("pet-bottle-still-full", "Soda bottle stamped #1, still a third full", "kitchen", "liquid-full-bottle", NOT_COVERED, {
    condition: "liquid-full",
    stamp: 1,
    resinCode: 1
  }),
  stampedItem("hdpe-shampoo-bottle", "Shampoo bottle stamped #2 (HDPE)", "bathroom", 2),
  stampedItem("pet-mouthwash-bottle", "Mouthwash bottle stamped #1 (PET)", "bathroom", 1),
  stampedItem("hdpe-bleach-bottle", "Bleach bottle stamped #2 (HDPE)", "bathroom", 2),
  stampedItem("pp-medicine-bottle", "Prescription medicine bottle stamped #5 (PP)", "bathroom", 5),
  namedItem("cardboard-shipping-box", "Cardboard shipping box, flattened", "paper", "clean-cardboard-paper", NOT_COVERED),
  namedItem("cereal-box", "Cardboard cereal box", "paper", "clean-cardboard-paper", NOT_COVERED),
  namedItem("newspaper", "Newspaper", "paper", "clean-cardboard-paper", NOT_COVERED),
  namedItem("junk-mail", "Junk mail envelopes", "paper", "clean-cardboard-paper", NOT_COVERED),
  stampedItem("ldpe-bubble-wrap", "Bubble wrap stamped #4 (LDPE film)", "paper", 4),
  stampedItem("ldpe-dry-cleaning-bag", "Dry cleaning bag stamped #4 (LDPE film)", "paper", 4),
  stampedItem("ps-packing-peanuts", "Foam packing peanuts stamped #6 (PS)", "paper", 6),
  stampedItem("pvc-pipe-offcut", "Plumbing pipe offcut stamped #3 (PVC)", "garage", 3),
  namedItem("battery-aa", "AA alkaline batteries", "garage", "lithium-household-battery", BATTERY),
  namedItem("battery-button-cell", "Button cell battery", "garage", "lithium-household-battery", BATTERY),
  namedItem("battery-phone-lithium", "Lithium-ion phone battery", "garage", "lithium-household-battery", BATTERY),
  namedItem("battery-power-tool", "Rechargeable power tool battery pack", "garage", "lithium-household-battery", BATTERY),
  namedItem("battery-laptop-pack", "Laptop battery pack", "garage", "lithium-household-battery", BATTERY),
  namedItem("electronics-charger", "Phone charger with its cable", "garage", "electronics-ewaste", ELECTRONICS),
  namedItem("electronics-extension-cord", "Extension cord", "garage", "electronics-ewaste", ELECTRONICS),
  namedItem("electronics-laptop", "Old laptop", "garage", "electronics-ewaste", ELECTRONICS),
  namedItem("electronics-desktop", "Desktop computer", "garage", "electronics-ewaste", ELECTRONICS),
  namedItem("electronics-monitor", "Computer monitor", "garage", "electronics-ewaste", ELECTRONICS),
  namedItem("electronics-television", "Old television", "garage", "electronics-ewaste", ELECTRONICS),
  namedItem("yard-grass-clippings", "Grass clippings", "yard", "yard-trimmings-brush", YARD),
  namedItem("yard-leaves", "Fallen leaves", "yard", "yard-trimmings-brush", YARD),
  namedItem("yard-brush", "Brush and small branches", "yard", "yard-trimmings-brush", YARD),
  namedItem("yard-prunings", "Hedge prunings", "yard", "yard-trimmings-brush", YARD),
  namedItem("yard-twigs", "Fallen twigs", "yard", "yard-trimmings-brush", YARD)
]);

/**
 * Confirms every anchor behind every expected label holds in the supplied
 * snapshot. Returns [{ itemId, city, anchor }] for anchors that do not hold.
 */
export function verifyReferenceAnchors(snapshot, items = HOUSEHOLD_REFERENCE_ITEMS) {
  const broken = [];
  for (const referenceItem of items) {
    for (const [cityId, side] of Object.entries(referenceItem.expect)) {
      const cityObject = snapshot?.jurisdictions?.[cityId];
      for (const itemAnchor of side.anchors || []) {
        if (!cityObject || !checkAnchor(cityObject, itemAnchor)) {
          broken.push({ itemId: referenceItem.id, city: cityId, anchor: itemAnchor });
        }
      }
    }
  }
  return broken;
}

/** The stamp-only comparison rule. */
export function stampOnlyBin(stamp) {
  return Number.isInteger(stamp) && stamp >= 1 && stamp <= 7 ? "RECYCLE_CART" : "TRASH_CART";
}

function ratio(numerator, denominator) {
  return denominator === 0 ? null : numerator / denominator;
}

/** Mis-sorts per 100 checks, to one decimal. */
function per100(count, total) {
  return total === 0 ? null : Math.round((1000 * count) / total) / 10;
}

function scoreSorter(rows, pick) {
  let binScored = 0;
  let binCorrect = 0;
  let cartScored = 0;
  let cartCorrect = 0;
  let contaminating = 0;
  let missed = 0;
  const confused = new Map();

  for (const row of rows) {
    const sortedBin = pick(row);
    if (row.guideBin !== null) {
      binScored += 1;
      if (sortedBin === row.guideBin) {
        binCorrect += 1;
      } else {
        const key = `${row.guideBin}>${sortedBin}`;
        if (!confused.has(key)) {
          confused.set(key, { guide: row.guideBin, sorted: sortedBin, count: 0, examples: [] });
        }
        const entry = confused.get(key);
        entry.count += 1;
        // Keep up to three distinct items; an item counted in both cities appears once.
        const example = entry.examples.find((candidate) => candidate.itemId === row.itemId);
        if (example) {
          example.cities.push(row.city);
        } else if (entry.examples.length < 3) {
          entry.examples.push({ itemId: row.itemId, label: row.label, cities: [row.city] });
        }
      }
    }
    if (row.guideCart !== null) {
      cartScored += 1;
      const sortedCart = sortedBin === "RECYCLE_CART";
      if (sortedCart === row.guideCart) {
        cartCorrect += 1;
      } else if (sortedCart) {
        contaminating += 1;
      } else {
        missed += 1;
      }
    }
  }

  const mostConfused = [...confused.values()].sort(
    (a, b) => b.count - a.count || `${a.guide}>${a.sorted}`.localeCompare(`${b.guide}>${b.sorted}`)
  );

  return {
    binScored,
    binCorrect,
    binAccuracy: ratio(binCorrect, binScored),
    binMisSorted: binScored - binCorrect,
    misSortedPer100: per100(binScored - binCorrect, binScored),
    cartScored,
    cartCorrect,
    cartAccuracy: ratio(cartCorrect, cartScored),
    contaminating,
    contaminatingPer100: per100(contaminating, cartScored),
    missed,
    missedPer100: per100(missed, cartScored),
    confusedPairs: mostConfused.length,
    mostConfused
  };
}

/**
 * Runs the reference check. Options: { items, snapshot }.
 * Throws when any anchor behind a label no longer holds in the snapshot, so a
 * drifted snapshot can never be scored against stale labels.
 */
export function runReferenceCheck(options = {}) {
  const items = options.items || HOUSEHOLD_REFERENCE_ITEMS;
  const snapshot = options.snapshot || MUNICIPAL_RULES_SNAPSHOT;
  const broken = verifyReferenceAnchors(snapshot, items);
  if (broken.length > 0) {
    const first = broken[0];
    throw new Error(`Reference anchors broken: ${broken.length}. First: ${first.itemId} (${first.city}) ${first.anchor.path} ${first.anchor.op} ${first.anchor.value}`);
  }

  const rows = [];
  const itemResults = [];
  const failures = [];
  let coveredItems = 0;
  let partiallyCoveredItems = 0;
  let notCoveredItems = 0;
  let uncoveredCityChecks = 0;

  for (const referenceItem of items) {
    const cities = {};
    const uncoveredCities = [];
    const guideBins = [];
    for (const cityId of CITY_IDS) {
      const side = referenceItem.expect[cityId] || null;
      const evaluation = evaluateItemDisposal({ ...referenceItem.query, city: cityId });
      const guideBin = side && side.bin ? side.bin : null;
      const guideCart = side ? guideBin === "RECYCLE_CART" : null;
      const engineBin = evaluation.stream;
      const engineCart = engineBin === "RECYCLE_CART";
      const row = {
        itemId: referenceItem.id,
        label: referenceItem.label,
        city: cityId,
        guideBin,
        guideCart,
        covered: Boolean(side),
        engineBin,
        engineCart,
        stampOnlyBin: stampOnlyBin(referenceItem.stamp),
        engineCitationKinds: [...new Set(evaluation.ruleCitations.map((citation) => citation.kind))].sort()
      };
      cities[cityId] = row;
      if (!side) {
        uncoveredCities.push(cityId);
        uncoveredCityChecks += 1;
        continue;
      }
      rows.push(row);
      if (guideBin !== null) {
        guideBins.push(guideBin);
        if (engineBin !== guideBin) {
          failures.push({ itemId: referenceItem.id, label: referenceItem.label, city: cityId, field: "bin", expected: guideBin, actual: engineBin });
        }
      }
      if (guideCart !== engineCart) {
        failures.push({ itemId: referenceItem.id, label: referenceItem.label, city: cityId, field: "cart", expected: guideCart, actual: engineCart });
      }
    }
    const covered = uncoveredCities.length === 0 ? "both" : uncoveredCities.length === CITY_IDS.length ? "none" : "partial";
    if (covered === "both") {
      coveredItems += 1;
    } else if (covered === "none") {
      notCoveredItems += 1;
    } else {
      partiallyCoveredItems += 1;
    }
    itemResults.push({
      id: referenceItem.id,
      label: referenceItem.label,
      room: referenceItem.room,
      stamp: referenceItem.stamp,
      covered,
      uncoveredCities,
      citiesDiffer: guideBins.length === CITY_IDS.length && guideBins[0] !== guideBins[1],
      cities
    });
  }

  return {
    meta: {
      reference: REFERENCE_META.name,
      rulesSnapshot: { ...RULES_SNAPSHOT_META },
      items: items.length,
      cities: CITY_IDS.length,
      rooms: Object.fromEntries(REFERENCE_ROOMS.map((room) => [room, items.filter((entry) => entry.room === room).length]))
    },
    coverage: {
      coveredItems,
      partiallyCoveredItems,
      notCoveredItems,
      uncoveredCityChecks,
      notCovered: itemResults.filter((entry) => entry.covered === "none").map((entry) => entry.label),
      partiallyCovered: itemResults
        .filter((entry) => entry.covered === "partial")
        .map((entry) => ({ label: entry.label, notCoveredIn: [...entry.uncoveredCities] }))
    },
    totals: {
      cityChecks: items.length * CITY_IDS.length,
      binChecks: rows.filter((row) => row.guideBin !== null).length,
      cartChecks: rows.filter((row) => row.guideCart !== null).length,
      citiesDifferItems: itemResults.filter((entry) => entry.citiesDiffer).length
    },
    engine: scoreSorter(rows, (row) => row.engineBin),
    stampOnly: scoreSorter(rows, (row) => row.stampOnlyBin),
    failures,
    items: itemResults
  };
}

function stableRound(value) {
  return typeof value === "number" ? Math.round(value * 10000) / 10000 : value;
}

function roundRates(node) {
  if (Array.isArray(node)) {
    return node.map(roundRates);
  }
  if (node && typeof node === "object") {
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, roundRates(value)]));
  }
  return stableRound(node);
}

/** Deterministic JSON report of a reference check result. */
export function referenceCheckToJson(result) {
  return `${JSON.stringify(roundRates(result), null, 2)}\n`;
}

const pct = (value) => (value === null || value === undefined ? "n/a" : `${(value * 100).toFixed(1)}%`);
const rate = (value) => (value === null || value === undefined ? "n/a" : value.toFixed(1));

function sorterLine(name, summary) {
  return `  ${name.padEnd(28)} ${String(summary.binCorrect).padStart(3)}/${String(summary.binScored).padEnd(4)} ${pct(summary.binAccuracy).padStart(7)}   ${rate(summary.misSortedPer100).padStart(5)} per 100        ${rate(summary.contaminatingPer100).padStart(5)} per 100 (${summary.contaminating} of ${summary.cartScored})`;
}

function confusedLines(summary, limit) {
  if (summary.mostConfused.length === 0) {
    return ["    none"];
  }
  return summary.mostConfused.slice(0, limit).map((entry, index) => {
    const examples = entry.examples.map((example) => `${example.label} [${example.cities.map(cityShortName).join(", ")}]`).join("; ");
    return `    ${index + 1}. ${entry.guide} > ${entry.sorted}  ${entry.count}  (${examples}${entry.count > entry.examples.length ? "; ..." : ""})`;
  });
}

function cityShortName(cityId) {
  return SUPPORTED_CITIES[cityId] ? SUPPORTED_CITIES[cityId].shortName : cityId;
}

/** Plain-text report for the CLI. `limit` caps how many confused pairs are listed. */
export function referenceCheckToText(result, { limit = 5 } = {}) {
  const { meta, coverage, totals, engine, stampOnly } = result;
  const lines = [];
  lines.push("BinCheck household reference check");
  lines.push(`Reference set: ${meta.items} everyday household items x ${meta.cities} cities (rules verified ${meta.rulesSnapshot.lastVerifiedDate})`);
  lines.push(
    `Coverage: ${coverage.coveredItems} items have a published-rule answer in both cities, ${coverage.partiallyCoveredItems} in one city, and ${coverage.notCoveredItems} are not named by the rules snapshot and are never scored.`
  );
  lines.push(`Checks: ${totals.binChecks} name the exact bin, ${totals.cartChecks} say whether the item belongs in the recycling cart, ${coverage.uncoveredCityChecks} are not covered.`);
  lines.push("");
  lines.push("Sorter                       Exact bin        Mis-sorted per 100   Put in the cart when the rules say no");
  lines.push(sorterLine("BinCheck engine", engine));
  lines.push(sorterLine("Resin-stamp-only rule", stampOnly));
  lines.push("");
  lines.push(`Most confused pairs (published bin > sorter bin), BinCheck engine:`);
  lines.push(...confusedLines(engine, limit));
  lines.push(`Most confused pairs (published bin > sorter bin), resin-stamp-only rule:`);
  lines.push(...confusedLines(stampOnly, limit));
  lines.push("");
  lines.push(`Items the two cities sort differently: ${totals.citiesDifferItems}`);
  if (coverage.notCovered.length > 0) {
    lines.push("");
    lines.push("Not named by the rules snapshot (not scored):");
    for (const label of coverage.notCovered) {
      lines.push(`  - ${label}`);
    }
  }
  if (coverage.partiallyCovered.length > 0) {
    lines.push("");
    lines.push("Named by the rules in one city only (scored in that city alone):");
    for (const entry of coverage.partiallyCovered) {
      lines.push(`  - ${entry.label} (not covered in ${entry.notCoveredIn.join(", ")})`);
    }
  }
  if (result.failures.length > 0) {
    lines.push("");
    lines.push(`FAILURES: ${result.failures.length}`);
    for (const failure of result.failures) {
      lines.push(`  ${failure.itemId} (${failure.city}) ${failure.field}: expected ${failure.expected}, got ${failure.actual}`);
    }
  }
  lines.push("");
  lines.push(
    "Scope: these numbers measure agreement with the published city rules recorded in the snapshot. They are not field accuracy at a recycling facility, and no household testing has been done. The resin-stamp-only rule is a stated comparison rule, not a measurement of how anyone sorts."
  );
  return `${lines.join("\n")}\n`;
}
