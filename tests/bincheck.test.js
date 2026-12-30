import test from "node:test";
import assert from "node:assert/strict";
import {
  SUPPORTED_CITIES,
  RESIN_CODE_METADATA,
  MATERIAL_CATEGORIES,
  VERIFIED_BARCODE_CATALOG,
  computeUpcCheckDigit,
  validateBarcodeCheckDigit,
  lookupProductByBarcode,
  getContaminationTier,
  resolveMaterialProfile,
  evaluateItemDisposal,
  compareJurisdictions,
  scoreCartBatch
} from "../src/bincheck-engine.js";
import {
  normalizeTextTokens,
  verifySnapshotIntegrity
} from "../scripts/verify-city-sources.js";

test("engine: inherited material and resin names use the default profile without throwing", () => {
  for (const token of ["constructor", "__proto__", "toString", "valueOf"]) {
    for (const city of ["seattle-wa", "portland-or"]) {
      for (const query of [
        { materialId: token },
        { resinCode: token },
        { materialId: token, resinCode: 3 },
        { materialId: token, barcode: "041220576463" }
      ]) {
        const expected = evaluateItemDisposal({ city, materialId: "resin-1-pet", barcode: query.barcode });
        assert.deepEqual(evaluateItemDisposal({ ...query, city }), expected, token + " in " + city);
        assert.equal(resolveMaterialProfile(query).category, MATERIAL_CATEGORIES["resin-1-pet"]);
      }
    }
  }
});

test("engine: comparisons and cart scoring reject inherited material names through the direct API", () => {
  const items = ["constructor", "__proto__", "toString", "valueOf"].map((materialId) => ({ materialId }));
  for (const query of items) {
    const compared = compareJurisdictions(query);
    assert.equal(compared.materialId, "resin-1-pet");
    assert.equal(compared.seattle.stream, "RECYCLE_CART");
    assert.equal(compared.portland.stream, "RECYCLE_CART");
  }
  for (const city of ["seattle-wa", "portland-or"]) {
    const cart = scoreCartBatch(items, city);
    assert.equal(cart.itemCount, items.length);
    assert.ok(cart.evaluations.every((item) => item.materialId === "resin-1-pet"));
    assert.equal(cart.loadStatus, "CLEAN_CURBSIDE_LOAD");
  }
});

test("1. SUPPORTED_CITIES defines Seattle and Portland municipal metadata", () => {
  assert.equal(SUPPORTED_CITIES["seattle-wa"].shortName, "Seattle, WA");
  assert.equal(SUPPORTED_CITIES["portland-or"].shortName, "Portland, OR");
  assert.ok(SUPPORTED_CITIES["seattle-wa"].dropOffAddress.includes("8100 2nd Ave S"));
  assert.ok(SUPPORTED_CITIES["portland-or"].dropOffAddress.includes("6161 NW 61st Ave"));
});

test("2. RESIN_CODE_METADATA accurately flags curbside acceptance for codes #1 through #7", () => {
  assert.equal(RESIN_CODE_METADATA[1].curbsideAcceptedSeattle, true);
  assert.equal(RESIN_CODE_METADATA[1].curbsideAcceptedPortland, true);
  assert.equal(RESIN_CODE_METADATA[2].curbsideAcceptedSeattle, true);
  assert.equal(RESIN_CODE_METADATA[2].curbsideAcceptedPortland, true);
  assert.equal(RESIN_CODE_METADATA[3].curbsideAcceptedSeattle, false);
  assert.equal(RESIN_CODE_METADATA[3].curbsideAcceptedPortland, false);
  assert.equal(RESIN_CODE_METADATA[4].curbsideAcceptedSeattle, false);
  assert.equal(RESIN_CODE_METADATA[4].curbsideAcceptedPortland, false);
  assert.equal(RESIN_CODE_METADATA[5].curbsideAcceptedSeattle, true);
  assert.equal(RESIN_CODE_METADATA[5].curbsideAcceptedPortland, true);
  assert.equal(RESIN_CODE_METADATA[6].curbsideAcceptedSeattle, false);
  assert.equal(RESIN_CODE_METADATA[6].curbsideAcceptedPortland, false);
  assert.equal(RESIN_CODE_METADATA[7].curbsideAcceptedSeattle, false);
  assert.equal(RESIN_CODE_METADATA[7].curbsideAcceptedPortland, false);
});

test("3. computeUpcCheckDigit rejects empty or non-numeric inputs", () => {
  assert.equal(computeUpcCheckDigit(""), null);
  assert.equal(computeUpcCheckDigit("   "), null);
  assert.equal(computeUpcCheckDigit(null), null);
  assert.equal(computeUpcCheckDigit("0412205764A"), null);
});

test("4. computeUpcCheckDigit rejects unsupported payload lengths (not 7, 11, 12, or 13)", () => {
  assert.equal(computeUpcCheckDigit("12345"), null);
  assert.equal(computeUpcCheckDigit("123456"), null);
  assert.equal(computeUpcCheckDigit("12345678"), null);
  assert.equal(computeUpcCheckDigit("1234567890"), null);
  assert.equal(computeUpcCheckDigit("12345678901234"), null);
});

test("5. computeUpcCheckDigit computes valid check digits for 7, 11, 12, and 13 digit payloads", () => {
  assert.equal(computeUpcCheckDigit("04122057646"), 3);
  assert.equal(computeUpcCheckDigit("004122057646"), 3);
  assert.equal(computeUpcCheckDigit("1234567"), 0);
  assert.equal(computeUpcCheckDigit("1234567890123"), 1);
});

test("6. validateBarcodeCheckDigit handles empty input", () => {
  const res = validateBarcodeCheckDigit("   ");
  assert.equal(res.valid, false);
  assert.equal(res.format, "EMPTY");
  assert.equal(res.normalized, "");
});

test("7. validateBarcodeCheckDigit rejects non-numeric characters", () => {
  const res = validateBarcodeCheckDigit("041220-57646X");
  assert.equal(res.valid, false);
  assert.equal(res.format, "NON_NUMERIC");
});

test("8. validateBarcodeCheckDigit rejects invalid barcode lengths", () => {
  const shortRes = validateBarcodeCheckDigit("0412205764");
  assert.equal(shortRes.valid, false);
  assert.equal(shortRes.format, "INVALID_LENGTH");
  const nineRes = validateBarcodeCheckDigit("123456789");
  assert.equal(nineRes.valid, false);
  assert.equal(nineRes.format, "INVALID_LENGTH");
});

test("9. validateBarcodeCheckDigit validates 12-digit UPC-A with spaces/hyphens", () => {
  const res = validateBarcodeCheckDigit("0-41220-57646-3");
  assert.equal(res.valid, true);
  assert.equal(res.format, "UPC-A");
  assert.equal(res.normalized, "041220576463");
  assert.equal(res.ean13, "0041220576463");
  assert.equal(res.expectedCheckDigit, 3);
  assert.equal(res.actualCheckDigit, 3);
});

test("10. validateBarcodeCheckDigit detects tampered 12-digit UPC-A check digits", () => {
  const res = validateBarcodeCheckDigit("041220576469");
  assert.equal(res.valid, false);
  assert.equal(res.format, "UPC-A");
  assert.equal(res.expectedCheckDigit, 3);
  assert.equal(res.actualCheckDigit, 9);
  assert.ok(res.reason.includes("Invalid UPC-A check digit"));
});

test("11. validateBarcodeCheckDigit validates 13-digit EAN-13 with leading zero", () => {
  const res = validateBarcodeCheckDigit("0041220576463");
  assert.equal(res.valid, true);
  assert.equal(res.format, "EAN-13");
  assert.equal(res.normalized, "041220576463");
  assert.equal(res.ean13, "0041220576463");
});

test("12. validateBarcodeCheckDigit validates 13-digit EAN-13 without leading zero", () => {
  const payload = "400638133393";
  const cd = computeUpcCheckDigit(payload);
  const ean13 = `${payload}${cd}`;
  const res = validateBarcodeCheckDigit(ean13);
  assert.equal(res.valid, true);
  assert.equal(res.format, "EAN-13");
  assert.equal(res.normalized, ean13);
  assert.equal(res.ean13, ean13);
});

test("13. validateBarcodeCheckDigit validates 8-digit EAN-8 barcode", () => {
  const res = validateBarcodeCheckDigit("12345670");
  assert.equal(res.valid, true);
  assert.equal(res.format, "EAN-8");
  assert.equal(res.normalized, "12345670");
  assert.equal(res.ean13, "");
});

test("14. All 28 barcodes in VERIFIED_BARCODE_CATALOG pass GS1 Modulo-10 verification", () => {
  assert.equal(VERIFIED_BARCODE_CATALOG.length, 28);
  for (const item of VERIFIED_BARCODE_CATALOG) {
    const check = validateBarcodeCheckDigit(item.upc);
    assert.equal(check.valid, true, `Failed check digit for ${item.upc} (${item.productName})`);
  }
});

test("15. lookupProductByBarcode finds catalog items by 12-digit UPC-A and 13-digit EAN-13", () => {
  const byUpc = lookupProductByBarcode("041220576463");
  assert.equal(byUpc.found, true);
  assert.equal(byUpc.product.brand, "Crystal Geyser");
  const byEan = lookupProductByBarcode("0041220576463");
  assert.equal(byEan.found, true);
  assert.equal(byEan.product.upc, "041220576463");
});

test("16. lookupProductByBarcode returns found=false for invalid or unlisted barcodes", () => {
  const invalid = lookupProductByBarcode("041220576460");
  assert.equal(invalid.found, false);
  assert.equal(invalid.validation.valid, false);
  assert.equal(invalid.product, null);

  const unlisted = lookupProductByBarcode("012345678905");
  assert.equal(unlisted.validation.valid, true);
  assert.equal(unlisted.found, false);
  assert.equal(unlisted.product, null);
});

test("17. getContaminationTier maps exact boundary scores (0, 24, 25, 54, 55, 84, 85, 100)", () => {
  assert.equal(getContaminationTier(0), "LOW");
  assert.equal(getContaminationTier(24), "LOW");
  assert.equal(getContaminationTier(25), "MODERATE");
  assert.equal(getContaminationTier(54), "MODERATE");
  assert.equal(getContaminationTier(55), "HIGH");
  assert.equal(getContaminationTier(84), "HIGH");
  assert.equal(getContaminationTier(85), "CRITICAL");
  assert.equal(getContaminationTier(100), "CRITICAL");
});

test("18. resolveMaterialProfile prioritizes explicit materialId or resolves from barcode/resinCode", () => {
  const fromBarcode = resolveMaterialProfile({ barcode: "039800084118" });
  assert.equal(fromBarcode.category.id, "lithium-household-battery");
  assert.equal(fromBarcode.resolvedProduct.brand, "Energizer");

  const fromResin = resolveMaterialProfile({ resinCode: 6 });
  assert.equal(fromResin.category.id, "resin-6-ps-foam");

  const fallbackDefault = resolveMaterialProfile({});
  assert.equal(fallbackDefault.category.id, "resin-1-pet");
});

test("19. resolveMaterialProfile escalates liquid-full #1/#2 bottles and broken glass", () => {
  const liquidPet = resolveMaterialProfile({ materialId: "resin-1-pet", condition: "liquid-full" });
  assert.equal(liquidPet.category.id, "liquid-full-bottle");

  const liquidHdpe = resolveMaterialProfile({ materialId: "resin-2-hdpe", condition: "liquid-full" });
  assert.equal(liquidHdpe.category.id, "liquid-full-bottle");

  const brokenGlass = resolveMaterialProfile({ materialId: "glass-jar-bottle", condition: "broken" });
  assert.equal(brokenGlass.category.id, "broken-glass-ceramic");
});

test("20. evaluateItemDisposal evaluates #1 PET bottle in Seattle vs Portland", () => {
  const sea = evaluateItemDisposal({ barcode: "041220576463", city: "seattle-wa" });
  assert.equal(sea.city, "seattle-wa");
  assert.equal(sea.stream, "RECYCLE_CART");
  assert.equal(sea.contaminationRiskScore, 10);
  assert.equal(sea.contaminationTier, "LOW");

  const pdx = evaluateItemDisposal({ barcode: "041220576463", city: "portland-or" });
  assert.equal(pdx.city, "portland-or");
  assert.equal(pdx.stream, "RECYCLE_CART");
  assert.ok(pdx.operator.includes("BPS"));
});

test("21. evaluateItemDisposal routes #6 Polystyrene foam to the garbage cart in both cities", () => {
  const seaFoam = evaluateItemDisposal({ materialId: "resin-6-ps-foam", city: "seattle-wa" });
  assert.equal(seaFoam.stream, "TRASH_CART");
  assert.equal(seaFoam.contaminationRiskScore, 86);

  const pdxFoam = evaluateItemDisposal({ materialId: "resin-6-ps-foam", city: "portland-or" });
  assert.equal(pdxFoam.stream, "TRASH_CART");
  assert.equal(pdxFoam.contaminationRiskScore, 86);
});

test("22. evaluateItemDisposal applies greasy condition penalty (+35) to non-pizza items", () => {
  const cleanCardboard = evaluateItemDisposal({ materialId: "clean-cardboard-paper", condition: "clean" });
  assert.equal(cleanCardboard.contaminationRiskScore, 10);

  const cleanTub = evaluateItemDisposal({ materialId: "resin-5-pp", condition: "clean" });
  const greasyTub = evaluateItemDisposal({ materialId: "resin-5-pp", condition: "greasy" });
  assert.equal(greasyTub.contaminationRiskScore, Math.min(100, cleanTub.contaminationRiskScore + 35));
});

test("22b. grease-soaked cardboard follows the food-soiled paper rule in both cities", () => {
  for (const city of ["seattle-wa", "portland-or"]) {
    const ev = evaluateItemDisposal({ materialId: "clean-cardboard-paper", condition: "greasy", city });
    assert.equal(ev.stream, "ORGANICS_CART");
    assert.equal(ev.materialId, "soiled-cardboard-paper");
    assert.equal(ev.contaminationRiskScore, 68, "no double grease penalty on the soiled profile");
    assert.equal(ev.contaminationTier, "HIGH");
    assert.ok(ev.prepSteps.every((step) => !/pizza|crust/i.test(step)), "generic steps, not pizza-specific ones");
  }
});

test("23. evaluateItemDisposal does not double-penalize greasy-pizza-box when condition is greasy", () => {
  const pizzaClean = evaluateItemDisposal({ materialId: "greasy-pizza-box", condition: "clean" });
  const pizzaGreasy = evaluateItemDisposal({ materialId: "greasy-pizza-box", condition: "greasy" });
  assert.equal(pizzaClean.contaminationRiskScore, 68);
  assert.equal(pizzaGreasy.contaminationRiskScore, 68);
  assert.equal(pizzaGreasy.stream, "ORGANICS_CART");

  const pizzaGreasyPortland = evaluateItemDisposal({ materialId: "greasy-pizza-box", condition: "greasy", city: "portland-or" });
  assert.equal(pizzaGreasyPortland.contaminationRiskScore, 68);
  assert.equal(pizzaGreasyPortland.stream, "RECYCLE_CART");
});

test("24. evaluateItemDisposal routes #4 film bags to garbage in Seattle and drop-off in Portland, and batteries to drop-off", () => {
  const bag = evaluateItemDisposal({ barcode: "041220400126", city: "seattle-wa" });
  assert.equal(bag.stream, "TRASH_CART");
  assert.equal(bag.contaminationRiskScore, 95);
  assert.equal(bag.contaminationTier, "CRITICAL");

  const bagPortland = evaluateItemDisposal({ barcode: "041220400126", city: "portland-or" });
  assert.equal(bagPortland.stream, "SPECIAL_DROPOFF");

  const battery = evaluateItemDisposal({ barcode: "039800084118", city: "portland-or" });
  assert.equal(battery.stream, "SPECIAL_DROPOFF");
  assert.equal(battery.contaminationRiskScore, 100);
  assert.equal(battery.contaminationTier, "CRITICAL");
});

test("25. evaluateItemDisposal verifies glass bottle acceptance vs broken glass rejection", () => {
  const intact = evaluateItemDisposal({ barcode: "021131500269", city: "seattle-wa", condition: "clean" });
  assert.equal(intact.stream, "RECYCLE_CART");
  assert.equal(intact.contaminationRiskScore, 25);

  const broken = evaluateItemDisposal({ barcode: "021131500269", city: "seattle-wa", condition: "broken" });
  assert.equal(broken.stream, "TRASH_CART");
  assert.equal(broken.contaminationRiskScore, 92);
});

test("26. evaluateItemDisposal verifies yard waste rules across Seattle and Portland", () => {
  const seaYard = evaluateItemDisposal({ materialId: "yard-trimmings-brush", city: "seattle-wa" });
  assert.equal(seaYard.stream, "ORGANICS_CART");
  assert.ok(seaYard.prepSteps.some((s) => s.includes("food & yard waste cart")));

  const pdxYard = evaluateItemDisposal({ materialId: "yard-trimmings-brush", city: "portland-or" });
  assert.equal(pdxYard.stream, "ORGANICS_CART");
  assert.ok(pdxYard.prepSteps.some((s) => s.includes("green compost bin")));
});

test("27. compareJurisdictions detects aligned vs divergent streams and computes riskDelta", () => {
  const petComp = compareJurisdictions({ materialId: "resin-1-pet" });
  assert.equal(petComp.sameStream, true);
  assert.equal(petComp.riskDelta, 0);

  const foamComp = compareJurisdictions({ materialId: "resin-6-ps-foam" });
  assert.equal(foamComp.sameStream, true);
  assert.equal(foamComp.riskDelta, 0);
  assert.equal(foamComp.seattle.stream, "TRASH_CART");
  assert.equal(foamComp.portland.stream, "TRASH_CART");

  const glassComp = compareJurisdictions({ materialId: "glass-jar-bottle" });
  assert.equal(glassComp.sameStream, false);
  assert.equal(glassComp.riskDelta, 0);
  assert.equal(glassComp.seattle.stream, "RECYCLE_CART");
  assert.equal(glassComp.portland.stream, "GLASS_BIN");
});

test("28. scoreCartBatch handles empty arrays and non-arrays safely", () => {
  const empty = scoreCartBatch([], "seattle-wa");
  assert.equal(empty.itemCount, 0);
  assert.equal(empty.loadStatus, "EMPTY_BATCH");
  assert.equal(empty.averageRiskScore, 0);

  const invalid = scoreCartBatch(null, "portland-or");
  assert.equal(invalid.itemCount, 0);
  assert.equal(invalid.loadStatus, "EMPTY_BATCH");
});

test("29. scoreCartBatch scores a clean curbside load as CLEAN_CURBSIDE_LOAD", () => {
  const cleanBatch = scoreCartBatch(
    [
      { materialId: "resin-1-pet", condition: "clean" },
      { materialId: "aluminum-steel-can", condition: "clean" },
      { materialId: "clean-cardboard-paper", condition: "clean" }
    ],
    "seattle-wa"
  );
  assert.equal(cleanBatch.itemCount, 3);
  assert.equal(cleanBatch.loadStatus, "CLEAN_CURBSIDE_LOAD");
  assert.equal(cleanBatch.criticalHazards.length, 0);
  assert.equal(cleanBatch.maxRiskScore, 12 < 10 ? 12 : 10);
});

test("30. scoreCartBatch flags NEEDS_SORTING_FIXES when maxRiskScore is between 55 and 84", () => {
  const fixBatch = scoreCartBatch(
    [
      { materialId: "resin-1-pet", condition: "clean" },
      { materialId: "soiled-foil-tray", condition: "clean" }
    ],
    "seattle-wa"
  );
  assert.equal(fixBatch.maxRiskScore, 55);
  assert.equal(fixBatch.loadStatus, "NEEDS_SORTING_FIXES");
});

test("31. scoreCartBatch flags REJECTED_CONTAMINATED_LOAD when maxRiskScore >= 85", () => {
  const contaminated = scoreCartBatch(
    [
      { materialId: "resin-1-pet", condition: "clean" },
      { materialId: "resin-4-ldpe-film", condition: "clean" },
      { materialId: "lithium-household-battery", condition: "clean" }
    ],
    "portland-or"
  );
  assert.equal(contaminated.maxRiskScore, 100);
  assert.equal(contaminated.loadStatus, "REJECTED_CONTAMINATED_LOAD");
  assert.equal(contaminated.criticalHazards.length, 2);
});

test("32. verifySnapshotIntegrity validates offline municipal rules JSON for both cities", () => {
  const report = verifySnapshotIntegrity();
  assert.equal(report.allPassed, true);
  assert.equal(report.jurisdictionsVerified, 2);
  assert.equal(report.details["seattle-wa"].passed, true);
  assert.equal(report.details["portland-or"].passed, true);
  assert.equal(normalizeTextTokens("  #1 PET -- & Bags! "), "#1 pet bags");
});

test("33. evaluateItemDisposal handles #2 HDPE milk and detergent jugs accurately", () => {
  const res = evaluateItemDisposal({ barcode: "041220948321", city: "seattle-wa" });
  assert.equal(res.materialId, "resin-2-hdpe");
  assert.equal(res.resinCode, 2);
  assert.equal(res.stream, "RECYCLE_CART");
  assert.equal(res.contaminationRiskScore, 12);
});

test("34. evaluateItemDisposal rejects #3 PVC vinyl packaging in both jurisdictions", () => {
  const sea = evaluateItemDisposal({ resinCode: 3, city: "seattle-wa" });
  const pdx = evaluateItemDisposal({ resinCode: 3, city: "portland-or" });
  assert.equal(sea.stream, "TRASH_CART");
  assert.equal(pdx.stream, "TRASH_CART");
  assert.equal(sea.contaminationRiskScore, 88);
  assert.equal(sea.contaminationTier, "CRITICAL");
});

test("35. evaluateItemDisposal accepts #5 PP yogurt and sour cream tubs when clean", () => {
  const chobani = evaluateItemDisposal({ barcode: "818290012630", city: "portland-or" });
  assert.equal(chobani.materialId, "resin-5-pp");
  assert.equal(chobani.stream, "RECYCLE_CART");
  assert.equal(chobani.contaminationRiskScore, 22);
});

test("36. evaluateItemDisposal rejects #7 multi-layer snack bags and drink pouches", () => {
  const chips = evaluateItemDisposal({ barcode: "028400589864", city: "seattle-wa" });
  const pouch = evaluateItemDisposal({ barcode: "075925301129", city: "portland-or" });
  assert.equal(chips.stream, "TRASH_CART");
  assert.equal(pouch.stream, "TRASH_CART");
  assert.equal(chips.contaminationRiskScore, 82);
});

test("37. evaluateItemDisposal routes electronics and cords to special drop-off", () => {
  const seaEwaste = evaluateItemDisposal({ materialId: "electronics-ewaste", city: "seattle-wa" });
  const pdxEwaste = evaluateItemDisposal({ materialId: "electronics-ewaste", city: "portland-or" });
  assert.equal(seaEwaste.stream, "SPECIAL_DROPOFF");
  assert.equal(pdxEwaste.stream, "SPECIAL_DROPOFF");
  assert.equal(seaEwaste.contaminationRiskScore, 96);
});

test("38. evaluateItemDisposal requires emptying liquid-filled bottles before recycling", () => {
  const fullBottle = evaluateItemDisposal({
    barcode: "041220576463",
    condition: "liquid-full",
    city: "seattle-wa"
  });
  assert.equal(fullBottle.materialId, "liquid-full-bottle");
  assert.equal(fullBottle.stream, "SPLIT_DISPOSAL");
  assert.equal(fullBottle.contaminationRiskScore, 74);
});

test("39. evaluateItemDisposal returns non-null resinInfo for numbered resin categories and null for non-plastics", () => {
  const pet = evaluateItemDisposal({ materialId: "resin-1-pet" });
  assert.ok(pet.resinInfo);
  assert.equal(pet.resinInfo.code, 1);

  const can = evaluateItemDisposal({ materialId: "aluminum-steel-can" });
  assert.equal(can.resinInfo, null);
});

test("40. evaluateItemDisposal caps contaminationRiskScore at 100 even when greasy condition is added", () => {
  const greasyBattery = evaluateItemDisposal({
    materialId: "lithium-household-battery",
    condition: "greasy"
  });
  assert.equal(greasyBattery.contaminationRiskScore, 100);
});

test("41. MATERIAL_CATEGORIES defines complete Seattle and Portland rule blocks for all 17 categories", () => {
  const keys = Object.keys(MATERIAL_CATEGORIES);
  assert.equal(keys.length, 17);
  for (const key of keys) {
    const cat = MATERIAL_CATEGORIES[key];
    assert.ok(cat.seattle.stream);
    assert.ok(cat.portland.stream);
    assert.ok(Array.isArray(cat.seattle.prepSteps));
    assert.ok(Array.isArray(cat.portland.prepSteps));
  }
});

test("42. scoreCartBatch accurately computes rounded averageRiskScore across mixed items", () => {
  const batch = scoreCartBatch(
    [
      { materialId: "aluminum-steel-can", condition: "clean" }, // 8
      { materialId: "resin-1-pet", condition: "clean" }, // 10
      { materialId: "glass-jar-bottle", condition: "clean" } // 25
    ],
    "seattle-wa"
  );
  assert.equal(batch.averageRiskScore, Math.round((8 + 10 + 25) / 3));
  assert.equal(batch.maxRiskScore, 25);
});

test("engine: resolveMaterialProfile and evaluateItemDisposal accept null and undefined without throwing", () => {
  for (const input of [null, undefined]) {
    assert.doesNotThrow(() => resolveMaterialProfile(input));
    assert.doesNotThrow(() => evaluateItemDisposal(input));
    const profile = resolveMaterialProfile(input);
    assert.equal(profile.category, MATERIAL_CATEGORIES["resin-1-pet"]);
    const disposal = evaluateItemDisposal(input);
    assert.equal(disposal.city, "seattle-wa");
    assert.equal(disposal.materialId, "resin-1-pet");
    assert.equal(disposal.stream, "RECYCLE_CART");
  }
});

