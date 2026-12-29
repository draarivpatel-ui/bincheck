/**
 * BinCheck ground truth for the calibration benchmark.
 *
 * Every expectation is anchored to the verified municipal snapshot
 * (data/municipal-rules-2026.json), not to the engine's own output. Each anchor
 * is a machine-checkable claim about the snapshot; verifyGroundTruthAnchors()
 * in js/bincheck-benchmark.js confirms the snapshot really says what the case
 * assumes, so the benchmark cannot silently drift into grading the engine
 * against itself.
 *
 * Two label levels are used because the snapshot supports two levels of claim:
 *   cart   (boolean)  Whether the item belongs in the curbside recycling cart.
 *                     Resins listed as "conditional" are treated as NOT
 *                     unconditionally cart-eligible (false), the conservative
 *                     reading that matches what a sorter should tell a resident.
 *                     Items routed to a separate glass-only bin or an organics
 *                     cart are not in the mixed recycling cart (false).
 *   stream (string)   The exact disposal stream, only where an anchor proves it.
 *
 * Anchor operators: includes (array contains value), equals, matches (string at
 * path matches the pattern, case-insensitive), anyMatches (some array element
 * matches), noneMatch (no array element matches).
 */

const SEA = "seattle-wa";
const PDX = "portland-or";

const accepted = (code) => ({ path: "curbsideCartRules.acceptedResins", op: "includes", value: code });
const conditional = (code) => ({ path: "curbsideCartRules.conditionalResins", op: "includes", value: code });
const rejected = (code) => ({ path: "curbsideCartRules.rejectedResins", op: "includes", value: code });

function recycleResin(code, materialId) {
  const side = { cart: true, stream: "RECYCLE_CART", anchors: [accepted(code)] };
  return {
    id: `resin-${code}`,
    label: `#${code} resin item`,
    group: "resin",
    query: { materialId },
    expect: { [SEA]: side, [PDX]: { ...side, anchors: [accepted(code)] } }
  };
}

export const GROUND_TRUTH_META = Object.freeze({
  name: "BinCheck municipal ground truth 2026",
  snapshotFile: "data/municipal-rules-2026.json",
  snapshotSchemaVersion: "2026.12",
  labelNotes: Object.freeze([
    "cart = belongs in the curbside mixed recycling cart.",
    "Conditional resins count as not unconditionally cart-eligible.",
    "Glass-only bin and organics cart items are not in the mixed recycling cart.",
    "Stream labels are scored only where an anchor proves the exact stream."
  ])
});

export const GROUND_TRUTH_CASES = Object.freeze([
  recycleResin(1, "resin-1-pet"),
  recycleResin(2, "resin-2-hdpe"),
  {
    id: "resin-3",
    label: "#3 PVC item",
    group: "resin",
    query: { materialId: "resin-3-pvc" },
    expect: {
      [SEA]: { cart: false, anchors: [conditional(3)] },
      [PDX]: { cart: false, anchors: [conditional(3)] }
    }
  },
  {
    id: "resin-4",
    label: "#4 film and plastic grocery bag",
    group: "resin",
    query: { materialId: "resin-4-ldpe-film" },
    expect: {
      [SEA]: {
        cart: false,
        stream: "TRASH_CART",
        anchors: [
          rejected(4),
          { path: "curbsideCartRules.plasticBagsAllowedInCart", op: "equals", value: false },
          { path: "curbsideCartRules.bagNote", op: "matches", value: "garbage" }
        ]
      },
      [PDX]: {
        cart: false,
        stream: "SPECIAL_DROPOFF",
        anchors: [
          rejected(4),
          { path: "curbsideCartRules.plasticBagsAllowedInCart", op: "equals", value: false },
          { path: "curbsideCartRules.bagNote", op: "matches", value: "drop-off" }
        ]
      }
    }
  },
  recycleResin(5, "resin-5-pp"),
  {
    id: "resin-6",
    label: "#6 polystyrene foam",
    group: "resin",
    query: { materialId: "resin-6-ps-foam" },
    expect: {
      [SEA]: {
        cart: false,
        stream: "TRASH_CART",
        anchors: [
          rejected(6),
          { path: "dropOffCenter.accepts", op: "noneMatch", value: "polystyrene|foam|styrofoam" }
        ]
      },
      [PDX]: {
        cart: false,
        stream: "TRASH_CART",
        anchors: [
          rejected(6),
          { path: "dropOffCenter.accepts", op: "noneMatch", value: "polystyrene|foam|styrofoam" }
        ]
      }
    }
  },
  {
    id: "resin-7",
    label: "#7 other and multi-layer pouch",
    group: "resin",
    query: { materialId: "resin-7-other" },
    expect: {
      [SEA]: { cart: false, anchors: [conditional(7)] },
      [PDX]: { cart: false, anchors: [conditional(7)] }
    }
  },
  {
    id: "glass-clean",
    label: "Clean glass bottle or jar",
    group: "glass",
    query: { materialId: "glass-jar-bottle" },
    expect: {
      [SEA]: {
        cart: true,
        stream: "RECYCLE_CART",
        anchors: [{ path: "curbsideCartRules.acceptsCleanGlassCurbside", op: "equals", value: true }]
      },
      [PDX]: {
        cart: false,
        stream: "GLASS_BIN",
        anchors: [
          { path: "curbsideCartRules.acceptsCleanGlassCurbside", op: "equals", value: false },
          { path: "curbsideCartRules.glassNote", op: "matches", value: "yellow glass-only bin" }
        ]
      }
    }
  },
  {
    id: "glass-broken",
    label: "Broken glass, ceramics, or mirrors",
    group: "glass",
    query: { materialId: "glass-jar-bottle", condition: "broken" },
    expect: {
      [SEA]: {
        cart: false,
        stream: "TRASH_CART",
        anchors: [{ path: "curbsideCartRules.glassNote", op: "matches", value: "not accepted" }]
      },
      [PDX]: {
        cart: false,
        stream: "TRASH_CART",
        anchors: [{ path: "curbsideCartRules.glassNote", op: "matches", value: "not accepted" }]
      }
    }
  },
  {
    id: "pizza-box",
    label: "Greasy pizza box",
    group: "paper",
    query: { materialId: "greasy-pizza-box", condition: "greasy" },
    expect: {
      [SEA]: {
        cart: false,
        stream: "ORGANICS_CART",
        anchors: [{ path: "curbsideCartRules.greasyPizzaBoxRule", op: "matches", value: "food & yard waste" }]
      },
      [PDX]: {
        cart: true,
        stream: "RECYCLE_CART",
        anchors: [{ path: "curbsideCartRules.greasyPizzaBoxRule", op: "matches", value: "blue recycling cart" }]
      }
    }
  },
  {
    id: "yard-trimmings",
    label: "Yard trimmings and brush",
    group: "green",
    query: { materialId: "yard-trimmings-brush" },
    expect: {
      [SEA]: {
        cart: false,
        stream: "ORGANICS_CART",
        anchors: [{ path: "curbsideCartRules.greenWasteProgram", op: "matches", value: "yard" }]
      },
      [PDX]: {
        cart: false,
        stream: "ORGANICS_CART",
        anchors: [{ path: "curbsideCartRules.greenWasteProgram", op: "matches", value: "yard" }]
      }
    }
  },
  {
    id: "battery",
    label: "Lithium or household battery",
    group: "hazard",
    query: { materialId: "lithium-household-battery" },
    expect: {
      [SEA]: { cart: false, stream: "SPECIAL_DROPOFF", anchors: [{ path: "dropOffCenter.accepts", op: "anyMatches", value: "batter" }] },
      [PDX]: { cart: false, stream: "SPECIAL_DROPOFF", anchors: [{ path: "dropOffCenter.accepts", op: "anyMatches", value: "batter" }] }
    }
  },
  {
    id: "electronics",
    label: "Electronics and power cords",
    group: "hazard",
    query: { materialId: "electronics-ewaste" },
    expect: {
      [SEA]: { cart: false, stream: "SPECIAL_DROPOFF", anchors: [{ path: "dropOffCenter.accepts", op: "anyMatches", value: "electronic" }] },
      [PDX]: { cart: false, stream: "SPECIAL_DROPOFF", anchors: [{ path: "dropOffCenter.accepts", op: "anyMatches", value: "electronic" }] }
    }
  }
]);

/**
 * A former engine gap: grease-soaked cardboard originally stayed in the
 * recycling cart with a moderate score. The engine now routes other soiled
 * fiber the way each city routes food-soiled paper (Seattle: food & yard waste
 * cart; Portland: green compost bin), derived from the snapshot's pizza box
 * rule. That extension is an inference (inferred: true), reported separately in
 * the benchmark and excluded from headline accuracy.
 */
export const KNOWN_GAP_CASES = Object.freeze([
  {
    id: "gap-greasy-cardboard",
    label: "Grease-soaked cardboard that is not a pizza box",
    group: "paper",
    inferred: true,
    query: { materialId: "clean-cardboard-paper", condition: "greasy" },
    note: "The engine previously kept this item in the recycling cart with a grease penalty. It now routes soiled fiber the way each city routes food-soiled paper, derived from the snapshot pizza box rule: Seattle composts it in the food & yard waste cart and Portland composts it in the green bin.",
    expect: {
      [SEA]: {
        cart: false,
        stream: "ORGANICS_CART",
        anchors: [{ path: "curbsideCartRules.greasyPizzaBoxRule", op: "matches", value: "food-soiled" }]
      },
      [PDX]: {
        cart: false,
        stream: "ORGANICS_CART",
        anchors: [{ path: "curbsideCartRules.greasyPizzaBoxRule", op: "matches", value: "food-soiled" }]
      }
    }
  }
]);

/** Barcode integrity vectors with externally published, known-valid codes. */
export const EXTERNAL_BARCODE_VECTORS = Object.freeze([
  Object.freeze({ code: "036000291452", valid: true, format: "UPC-A" }),
  Object.freeze({ code: "4006381333931", valid: true, format: "EAN-13" }),
  Object.freeze({ code: "96385074", valid: true, format: "EAN-8" }),
  Object.freeze({ code: "73513537", valid: true, format: "EAN-8" }),
  Object.freeze({ code: "", valid: false, format: "EMPTY" }),
  Object.freeze({ code: "12345", valid: false, format: "INVALID_LENGTH" }),
  Object.freeze({ code: "04122057646A", valid: false, format: "NON_NUMERIC" }),
  Object.freeze({ code: "04122057646", valid: false, format: "INVALID_LENGTH" })
]);
