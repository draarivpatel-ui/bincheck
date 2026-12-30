import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInitialState, reduce, selectViewModel, selectPracticeView, PRACTICE_ROUNDS } from "../src/state.js";
import { searchItems, parseSearchIntent } from "../src/insights.js";
import { inspectionBlocker, assessEvidence } from "../js/bincheck-validate.js";
import { buildInspectionReport, inspectionReportToCsv, inspectionReportToJson } from "../js/bincheck-report.js";
import { runBatchFromCsv } from "../js/bincheck-batch.js";
import { runReferenceCheck, HOUSEHOLD_REFERENCE_ITEMS } from "../js/bincheck-reference-set.js";
import { VERIFIED_BARCODE_CATALOG, MATERIAL_CATEGORIES, evaluateItemDisposal } from "../js/bincheck-engine.js";
import { referenceLabelEs, t, UI_STRINGS } from "../js/bincheck-i18n.js";
import { renderIdentificationPrompt, renderPractice, renderSearchResults } from "../src/render.js";
import { createFakeDom, FakeElement } from "./fake-dom.js";
import { createApp } from "../src/app.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

/* ================= Change #1: Block misleading barcode verdicts ================= */

test("top3 #1: inspectionBlocker flags conflict, invalid and unknown", () => {
  // Catalog battery barcode + conflicting PET material -> conflict
  const conflict = assessEvidence({ barcode: "039800084118", materialId: "resin-1-pet" });
  assert.equal(inspectionBlocker(conflict).kind, "conflict");
  // Valid but uncatalogued code, nothing else -> unknown
  const unknown = assessEvidence({ barcode: "036000291452" });
  assert.equal(inspectionBlocker(unknown).kind, "unknown");
  // Invalid check digit, nothing else -> invalid
  const invalid = assessEvidence({ barcode: "041220576464" });
  assert.equal(inspectionBlocker(invalid).kind, "invalid");
  // Clean catalog match -> not blocked
  const clean = assessEvidence({ barcode: "041220576463" });
  assert.equal(inspectionBlocker(clean), null);
  // Explicit material only -> not blocked
  const material = assessEvidence({ materialId: "resin-5-pp" });
  assert.equal(inspectionBlocker(material), null);
  // Explicit material + mistyped code -> not blocked (warning preserved)
  const mistyped = assessEvidence({ barcode: "041220576464", materialId: "resin-1-pet" });
  assert.equal(inspectionBlocker(mistyped), null);
});

test("top3 #1: COMMIT_BARCODE clears inherited identifiers on unmatched and invalid codes", () => {
  // Battery then miss: commit a catalog battery, then an uncatalogued code
  let s = reduce(createInitialState(), { type: "COMMIT_BARCODE", raw: "039800084118" });
  assert.equal(s.materialId, "lithium-household-battery");
  s = reduce(s, { type: "COMMIT_BARCODE", raw: "036000291452" });
  assert.equal(s.materialId, "", "uncatalogued code must clear the battery material");
  assert.equal(s.resinCode, null);
  assert.equal(selectViewModel(s).identificationBlock.kind, "unknown");

  // Invalid code clears too
  const bad = reduce(createInitialState(), { type: "COMMIT_BARCODE", raw: "041220576464" });
  assert.equal(bad.materialId, "");
  assert.equal(selectViewModel(bad).identificationBlock.kind, "invalid");

  // The judge's exact scenario: #b=039800084118&m=resin-1-pet must never say Recycle
  const judge = reduce(createInitialState(), {
    type: "HYDRATE",
    patch: { barcode: "039800084118", materialId: "resin-1-pet" }
  });
  const vm = selectViewModel(judge);
  assert.ok(vm.identificationBlock, "battery barcode + PET material must block");
  assert.equal(vm.identificationBlock.kind, "conflict");
  assert.equal(vm.evaluation, null, "no verdict while blocked");
});

test("top3 #1: HYDRATE clears stale pairs from old links but keeps resin-only links", () => {
  // Old link with a stale pair: uncatalogued barcode + attached material
  const stale = reduce(createInitialState(), {
    type: "HYDRATE",
    patch: { barcode: "036000291452", materialId: "resin-1-pet" }
  });
  assert.equal(stale.materialId, "", "old stale pair must be cleared");

  // Resin-only link still works
  const resinOnly = reduce(createInitialState(), { type: "HYDRATE", patch: { resinCode: 4 } });
  assert.equal(resinOnly.materialId, "resin-4-ldpe-film");
  assert.equal(resinOnly.resinCode, 4);
  assert.equal(selectViewModel(resinOnly).identificationBlock, null);

  // Catalog barcode only still backfills
  const catalogOnly = reduce(createInitialState(), { type: "HYDRATE", patch: { barcode: "041220576463" } });
  assert.equal(catalogOnly.materialId, "resin-1-pet");
  assert.equal(selectViewModel(catalogOnly).identificationBlock, null);
});

test("top3 #1: HYDRATE does not re-apply a link resin code after an unmatched or invalid barcode clears identity", () => {
  // Unmatched but valid barcode + resin code: the resin code must not resurrect
  // a material pairing. The link stays blocked as unknown.
  const unmatched = reduce(createInitialState(), {
    type: "HYDRATE",
    patch: { barcode: "036000291452", resinCode: 1 }
  });
  assert.equal(unmatched.materialId, "", "unmatched barcode + resin must leave materialId empty");
  assert.equal(unmatched.resinCode, null, "unmatched barcode + resin must leave resinCode null");
  const unmatchedVm = selectViewModel(unmatched);
  assert.ok(unmatchedVm.identificationBlock, "unmatched barcode + resin must block");
  assert.equal(unmatchedVm.identificationBlock.kind, "unknown");
  assert.equal(unmatchedVm.evaluation, null, "no RECYCLE_CART verdict while blocked");

  // Invalid barcode + resin code: same protection, blocked as invalid.
  const invalid = reduce(createInitialState(), {
    type: "HYDRATE",
    patch: { barcode: "041220576464", resinCode: 1 }
  });
  assert.equal(invalid.materialId, "");
  assert.equal(invalid.resinCode, null);
  const invalidVm = selectViewModel(invalid);
  assert.ok(invalidVm.identificationBlock, "invalid barcode + resin must block");
  assert.equal(invalidVm.identificationBlock.kind, "invalid");
  assert.equal(invalidVm.evaluation, null);

  // Resin-only link (no barcode) still resolves normally.
  const resinOnly = reduce(createInitialState(), { type: "HYDRATE", patch: { resinCode: 4 } });
  assert.equal(resinOnly.materialId, "resin-4-ldpe-film");
  assert.equal(resinOnly.resinCode, 4);
  assert.equal(selectViewModel(resinOnly).identificationBlock, null);

  // Catalog barcode + resin code keeps the existing override behavior.
  const catalogResin = reduce(createInitialState(), {
    type: "HYDRATE",
    patch: { barcode: "041220576463", resinCode: 3 }
  });
  assert.equal(catalogResin.materialId, "resin-1-pet");
  assert.equal(catalogResin.resinCode, 3);
});

test("top3 #1: blocked view model suppresses evaluation, comparison and live verdict", () => {
  const s = reduce(createInitialState(), { type: "COMMIT_BARCODE", raw: "036000291452" });
  const vm = selectViewModel(s);
  assert.ok(vm.identificationBlock);
  assert.equal(vm.evaluation, null);
  assert.equal(vm.comparison, null);
  assert.match(vm.liveSummary, /Code valid\. Item unknown\./);
  // Check-digit math stays visible
  assert.ok(vm.barcodeCheck, "barcode check math is still computed");
});

test("top3 #1: blocked report carries diagnostics but no city decisions", () => {
  const report = buildInspectionReport({ barcode: "039800084118", materialId: "resin-1-pet" });
  assert.equal(report.identification.blocked, "conflict");
  assert.equal(report.cities, null);
  assert.equal(report.comparison, null);
  const csv = inspectionReportToCsv(report);
  assert.ok(csv.includes("identification,blocked,conflict"));
  assert.ok(!csv.includes("result,stream"), "no result rows in a blocked CSV");
  const json = JSON.parse(inspectionReportToJson(report));
  assert.equal(json.cities, null);
});

test("top3 #1: valid report format is unchanged", () => {
  const report = buildInspectionReport({ barcode: "041220576463" });
  assert.equal(report.identification.blocked, null);
  assert.ok(report.cities["seattle-wa"].stream);
  assert.ok(report.comparison);
  const csv = inspectionReportToCsv(report);
  assert.ok(csv.includes("result,stream"));
});

test("top3 #1: batch conflict is an ERROR with null cities; explicit material + mistyped code stays WARN", () => {
  // Both conflict directions
  const csv = "label,barcode,material\nBattery as PET,039800084118,resin-1-pet\nPET as battery,041220576463,lithium-household-battery\n";
  const result = runBatchFromCsv(csv);
  assert.equal(result.totals.errors, 2);
  assert.equal(result.totals.evaluated, 0);
  for (const row of result.rows) {
    assert.equal(row.status, "ERROR");
    assert.equal(row.cities, null);
    assert.equal(row.engineInput, null);
    assert.ok(row.issues.some((e) => e.code === "BARCODE_MATERIAL_CONFLICT"));
  }

  // Explicit material + mistyped code stays a warning, not an error
  const warn = runBatchFromCsv("label,barcode,material\nMistyped,041220576464,resin-1-pet\n");
  assert.equal(warn.rows[0].status, "WARN");
  assert.ok(warn.rows[0].cities, "explicit material still evaluates");

  // Resin conflict stays a warning
  const resin = runBatchFromCsv("barcode,resin\n041220576463,3\n");
  assert.equal(resin.rows[0].status, "WARN");
  assert.ok(resin.rows[0].issues.some((e) => e.code === "RESIN_MATERIAL_CONFLICT"));
});

test("top3 #1: every demo battery UPC against every mismatched material is blocked", () => {
  const batteryUpcs = VERIFIED_BARCODE_CATALOG
    .filter((item) => item.materialId === "lithium-household-battery")
    .map((item) => item.upc);
  assert.ok(batteryUpcs.length >= 2, "at least two battery UPCs in the demo catalog");
  const otherMaterials = Object.keys(MATERIAL_CATEGORIES).filter((id) => id !== "lithium-household-battery");
  for (const upc of batteryUpcs) {
    for (const materialId of otherMaterials) {
      const assessment = assessEvidence({ barcode: upc, materialId });
      const blocker = inspectionBlocker(assessment);
      assert.ok(blocker, `${upc} + ${materialId} must block`);
      assert.equal(blocker.kind, "conflict");
      // The engine must never route a blocked conflict to RECYCLE_CART
      const report = buildInspectionReport({ barcode: upc, materialId });
      assert.equal(report.cities, null);
    }
  }
});

test("top3 #1: renderIdentificationPrompt shows the prompt with recovery actions", () => {
  const s = reduce(createInitialState(), { type: "COMMIT_BARCODE", raw: "036000291452" });
  const vm = selectViewModel(s);
  const htmlOut = renderIdentificationPrompt(vm.identificationBlock, vm, "en");
  assert.match(htmlOut, /Code valid\. Item unknown\./);
  assert.match(htmlOut, /data-action="identify-choose-material"/);
  assert.ok(!htmlOut.includes("verdict-banner"), "no verdict banner in the prompt");

  // Conflict shows the use-catalog action
  const conflictState = reduce(createInitialState(), {
    type: "HYDRATE",
    patch: { barcode: "039800084118", materialId: "resin-1-pet" }
  });
  const conflictVm = selectViewModel(conflictState);
  const conflictHtml = renderIdentificationPrompt(conflictVm.identificationBlock, conflictVm, "en");
  assert.match(conflictHtml, /data-action="identify-use-catalog"/);

  // Spanish
  const esHtml = renderIdentificationPrompt(vm.identificationBlock, vm, "es");
  assert.match(esHtml, /Código válido\. Artículo desconocido\./);
});

test("top3 #1: i18n identify keys exist in both languages", () => {
  for (const key of ["identify.unknown", "identify.invalid", "identify.conflict", "identify.chooseMaterial", "identify.useCatalog", "identify.promptAria"]) {
    assert.ok(key in UI_STRINGS.en, `${key} missing in EN`);
    assert.ok(key in UI_STRINGS.es, `${key} missing in ES`);
    assert.notEqual(UI_STRINGS.en[key], UI_STRINGS.es[key], `${key} must be translated`);
  }
  assert.equal(t("en", "identify.unknown"), "Code valid. Item unknown.");
  assert.equal(t("es", "identify.unknown"), "Código válido. Artículo desconocido.");
});

/* ================= Change #2: Condition-aware bilingual search ================= */

test("top3 #2: parseSearchIntent detects conditions in EN and ES with negation", () => {
  assert.equal(parseSearchIntent("broken glass jar").condition, "broken");
  assert.equal(parseSearchIntent("frasco roto").condition, "broken");
  assert.equal(parseSearchIntent("half full water bottle").condition, "liquid-full");
  assert.equal(parseSearchIntent("botella de agua llena").condition, "liquid-full");
  assert.equal(parseSearchIntent("greasy cardboard").condition, "greasy");
  assert.equal(parseSearchIntent("carton grasoso").condition, "greasy");
  // Negation: unbroken must not trigger broken
  assert.notEqual(parseSearchIntent("unbroken glass jar").condition, "broken");
  // Negation: sin grasa must not trigger greasy
  assert.notEqual(parseSearchIntent("sin grasa").condition, "greasy");
  // Clean searches have no condition
  assert.equal(parseSearchIntent("water bottle").condition, null);
  // Exceptions
  assert.equal(parseSearchIntent("dirty plastic bag").exception.id, "soiledFilm");
  assert.equal(parseSearchIntent("bolsa de plastico sucia").exception.id, "soiledFilm");
  assert.equal(parseSearchIntent("food-soiled pizza box").exception.id, "soiledPizza");
  assert.equal(parseSearchIntent("frozen pizza box").exception.id, "frozenPizza");
  assert.equal(parseSearchIntent("caja de pizza congelada").exception.id, "frozenPizza");
});

test("top3 #2: parseSearchIntent detects grasiento and grasienta as greasy, negation still respected", () => {
  assert.equal(parseSearchIntent("carton grasiento").condition, "greasy");
  assert.equal(parseSearchIntent("carton grasienta").condition, "greasy");
  // Negation still wins: sin grasa must not trigger greasy
  assert.notEqual(parseSearchIntent("carton sin grasa").condition, "greasy");
  assert.equal(parseSearchIntent("carton sin grasa").condition, null);
});

test("top3 #2: broken glass search resolves TRASH_CART in both cities, EN and ES", () => {
  for (const [query, lang] of [["broken glass jar", "en"], ["frasco roto", "es"]]) {
    const r = searchItems(query, { lang });
    assert.ok(r.results.length > 0, `no results for "${query}"`);
    const hit = r.results[0];
    assert.equal(hit.seattle.stream, "TRASH_CART", `${query} Seattle`);
    assert.equal(hit.portland.stream, "TRASH_CART", `${query} Portland`);
    assert.equal(r.condition, "broken");
  }
});

test("top3 #2: liquid-full bottle search resolves SPLIT_DISPOSAL in both cities", () => {
  for (const [query, lang] of [["half full water bottle", "en"], ["botella de agua llena", "es"]]) {
    const r = searchItems(query, { lang });
    assert.ok(r.results.length > 0, `no results for "${query}"`);
    const hit = r.results[0];
    assert.equal(hit.seattle.stream, "SPLIT_DISPOSAL", `${query} Seattle`);
    assert.equal(hit.portland.stream, "SPLIT_DISPOSAL", `${query} Portland`);
    assert.equal(r.condition, "liquid-full");
  }
});

test("top3 #2: greasy non-pizza cardboard resolves ORGANICS_CART in both cities", () => {
  for (const [query, lang] of [["greasy cardboard", "en"], ["carton grasoso", "es"]]) {
    const r = searchItems(query, { lang });
    assert.ok(r.results.length > 0, `no results for "${query}"`);
    const hit = r.results[0];
    assert.equal(hit.seattle.stream, "ORGANICS_CART", `${query} Seattle`);
    assert.equal(hit.portland.stream, "ORGANICS_CART", `${query} Portland`);
    assert.equal(r.condition, "greasy");
  }
});

test("top3 #2: clean bottle after a liquid search stays clean", () => {
  const liquid = searchItems("half full water bottle");
  assert.equal(liquid.condition, "liquid-full");
  const clean = searchItems("water bottle");
  assert.equal(clean.condition, null);
  const hit = clean.results.find((r) => r.value === "resin-1-pet");
  assert.ok(hit, "clean water bottle search surfaces PET");
  assert.equal(hit.seattle.stream, "RECYCLE_CART");
});

test("top3 #2: incompatible candidates are filtered by condition", () => {
  // broken condition must not surface a PET bottle
  const r = searchItems("broken bottle");
  for (const hit of r.results) {
    assert.notEqual(hit.value, "resin-1-pet", "broken must filter out PET bottles");
  }
});

test("top3 #2: exception searches return the exception, not guessed results", () => {
  const r = searchItems("dirty plastic bag");
  assert.ok(r.exception);
  assert.equal(r.exception.id, "soiledFilm");
  assert.equal(r.results.length, 0);
  const htmlOut = renderSearchResults(r, "en");
  assert.match(htmlOut, /Soiled film/);
  assert.match(htmlOut, /Choose the matching item/);
});

test("top3 #2: search condition i18n keys exist in both languages", () => {
  for (const key of ["search.condition", "search.chooseMatch", "search.soiledFilm", "search.soiledPizza", "search.frozenPizza", "search.noSavedClause", "search.savedRule"]) {
    assert.ok(key in UI_STRINGS.en, `${key} missing in EN`);
    assert.ok(key in UI_STRINGS.es, `${key} missing in ES`);
  }
});

test("top3 #2: search hit carries a fresh normalized query with the condition", () => {
  const r = searchItems("broken glass jar");
  const hit = r.results[0];
  assert.ok(hit.query, "hit carries a query");
  assert.equal(hit.query.condition, "broken");
  // The query is a fresh object, not the shared index entry
  const r2 = searchItems("broken glass jar");
  assert.notEqual(hit.query, r2.results[0].query, "each search returns fresh query objects");
});

test("top3 #2: reference-label diagnostic reaches the guide bin for eligible items", () => {
  const reference = runReferenceCheck();
  const eligible = reference.items.filter((entry) => {
    const sea = entry.cities["seattle-wa"];
    const pdx = entry.cities["portland-or"];
    return sea && pdx && sea.guideBin !== null && pdx.guideBin !== null;
  });
  assert.ok(eligible.length >= 40, "enough eligible items for the diagnostic");
  let enMatches = 0;
  let esMatches = 0;
  for (const entry of eligible) {
    const item = HOUSEHOLD_REFERENCE_ITEMS.find((i) => i.id === entry.id);
    const seaGuide = entry.cities["seattle-wa"].guideBin;
    const pdxGuide = entry.cities["portland-or"].guideBin;
    // English label
    const enResult = searchItems(item.label, { lang: "en" });
    if (enResult.results.length > 0) {
      const top = enResult.results[0];
      if (top.seattle.stream === seaGuide && top.portland.stream === pdxGuide) enMatches += 1;
    }
    // Spanish label
    const esLabel = referenceLabelEs(entry.id, item.label);
    const esResult = searchItems(esLabel, { lang: "es" });
    if (esResult.results.length > 0) {
      const top = esResult.results[0];
      if (top.seattle.stream === seaGuide && top.portland.stream === pdxGuide) esMatches += 1;
    }
  }
  const total = eligible.length;
  assert.ok(enMatches / total >= 0.9, `EN diagnostic: ${enMatches}/${total}`);
  assert.ok(esMatches / total >= 0.85, `ES diagnostic: ${esMatches}/${total}`);
});

/* ================= Change #3: Interactive family sorting challenge ================= */

test("top3 #3: practice view reads answers from the reference check, never a typed key", () => {
  const reference = runReferenceCheck();
  const state = { ...createInitialState(), referenceResult: reference };
  const view = selectPracticeView(state);
  assert.ok(view, "practice view is available with a passing reference check");
  assert.equal(view.done, false);
  assert.equal(view.round.itemId, "glass-salsa-jar");
  // The correct answer comes from the reference guideBin, not a constant
  const jarItem = reference.items.find((e) => e.id === "glass-salsa-jar");
  assert.equal(view.correctStream, jarItem.cities["portland-or"].guideBin);
  assert.equal(view.correctStream, "GLASS_BIN");
});

test("top3 #3: practice hides when the reference check fails or lacks an answer", () => {
  // No reference result
  assert.equal(selectPracticeView(createInitialState()), null);
  // Error result
  assert.equal(selectPracticeView({ ...createInitialState(), referenceResult: { error: "boom" } }), null);
  // Planted engine mismatch hides the round
  const reference = runReferenceCheck();
  const planted = JSON.parse(JSON.stringify(reference));
  const jarItem = planted.items.find((e) => e.id === "glass-salsa-jar");
  jarItem.cities["portland-or"].engineBin = "TRASH_CART";
  assert.equal(selectPracticeView({ ...createInitialState(), referenceResult: planted }), null);
});

test("top3 #3: practice answer, next and reset flow through all three rounds", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };

  // Round 1: jar in Portland, correct answer is GLASS_BIN
  let view = selectPracticeView(s);
  assert.equal(view.round.itemId, "glass-salsa-jar");
  assert.equal(view.selected, null, "no answer revealed before selection");

  // Wrong answer
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "TRASH_CART" });
  view = selectPracticeView(s);
  assert.equal(view.selected, "TRASH_CART");
  assert.notEqual(view.selected, view.correctStream);

  // Duplicate answer is rejected
  const before = s;
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  assert.equal(s, before, "duplicate answer returns the same state");

  // Invalid stream is rejected
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "NOT_A_STREAM" });
  assert.equal(s, before);

  // Next advances
  s = reduce(s, { type: "PRACTICE_NEXT" });
  view = selectPracticeView(s);
  assert.equal(view.round.itemId, "ldpe-grocery-bag");
  assert.equal(view.selected, null);

  // Round 2: film in Seattle, correct answer is TRASH_CART
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "TRASH_CART" });
  view = selectPracticeView(s);
  assert.equal(view.selected, view.correctStream, "correct answer matches");
  s = reduce(s, { type: "PRACTICE_NEXT" });

  // Round 3: battery in Seattle, correct answer is SPECIAL_DROPOFF
  view = selectPracticeView(s);
  assert.equal(view.round.itemId, "battery-phone-lithium");
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "SPECIAL_DROPOFF" });
  s = reduce(s, { type: "PRACTICE_NEXT" });

  // All done
  view = selectPracticeView(s);
  assert.equal(view.done, true);

  // Reset returns to round 1
  s = reduce(s, { type: "PRACTICE_RESET" });
  view = selectPracticeView(s);
  assert.equal(view.done, false);
  assert.equal(view.round.itemId, "glass-salsa-jar");
});

test("top3 #3: practice reveal shows both city bins without mutating cart or hash", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  const hashBefore = selectViewModel(s).shareHash;
  const cartBefore = s.batchItems.length;
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  const view = selectPracticeView(s);
  assert.ok(view.seaBin, "Seattle bin is revealed");
  assert.ok(view.pdxBin, "Portland bin is revealed");
  assert.equal(view.seaBin, "RECYCLE_CART");
  assert.equal(view.pdxBin, "GLASS_BIN");
  // No mutation of cart or hash from a guess
  assert.equal(s.batchItems.length, cartBefore);
  assert.equal(selectViewModel(s).shareHash, hashBefore);
});

test("top3 #3: renderPractice shows question, choices, and reveal", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  // Before answering: question and choices, no reveal
  let htmlOut = renderPractice(selectPracticeView(s), "en");
  assert.match(htmlOut, /Clean salsa jar in Portland\. Which bin\?/);
  assert.match(htmlOut, /data-action="practice-answer"/);
  assert.ok(!htmlOut.includes("practice-why"), "no explanation before a guess");
  // After answering: both city bins and the explanation
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  htmlOut = renderPractice(selectPracticeView(s), "en");
  assert.match(htmlOut, /Correct\./);
  assert.match(htmlOut, /Seattle: Recycle/);
  assert.match(htmlOut, /Portland: Glass bin/);
  assert.match(htmlOut, /yellow glass-only bin/);
  assert.match(htmlOut, /data-action="practice-next"/);
  assert.match(htmlOut, /data-action="inspect-reference-item"/);
  // Spanish
  const esHtml = renderPractice(selectPracticeView(s), "es");
  assert.match(esHtml, /Frasco de salsa limpio en Portland/);
  assert.match(esHtml, /Correcto\./);
});

test("top3 #3: practice i18n keys exist in both languages", () => {
  for (const key of ["practice.jar", "practice.film", "practice.battery", "practice.correct", "practice.tryAgain", "practice.whyJar", "practice.whyFilm", "practice.whyBattery", "practice.rules", "practice.next", "practice.reset", "practice.find"]) {
    assert.ok(key in UI_STRINGS.en, `${key} missing in EN`);
    assert.ok(key in UI_STRINGS.es, `${key} missing in ES`);
    assert.notEqual(UI_STRINGS.en[key], UI_STRINGS.es[key], `${key} must be translated`);
  }
  assert.equal(t("en", "practice.rules"), "See saved rules");
  assert.equal(t("es", "practice.rules"), "Ver reglas guardadas");
});

test("top3 #3: practice container exists in index.html before the metrics", () => {
  const practiceIdx = html.indexOf('id="practice-container"');
  const metricsIdx = html.indexOf("spec-telemetry-strip");
  assert.ok(practiceIdx > 0, "practice container exists");
  assert.ok(metricsIdx > 0, "metrics strip exists");
  assert.ok(practiceIdx < metricsIdx, "practice precedes the metrics");
});

/* ================= Shared: i18n parity after all additions ================= */

test("top3 shared: EN and ES key sets are identical after all additions", () => {
  const en = Object.keys(UI_STRINGS.en).sort();
  const es = Object.keys(UI_STRINGS.es).sort();
  assert.deepEqual(en, es);
});

test("top3 shared: placeholder names match between EN and ES for all new keys", () => {
  const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  const newPrefixes = ["identify.", "practice.", "search.condition", "search.chooseMatch", "search.soiledFilm", "search.soiledPizza", "search.frozenPizza", "search.noSavedClause", "search.savedRule"];
  for (const key of Object.keys(UI_STRINGS.en)) {
    if (!newPrefixes.some((p) => key === p || key.startsWith(p))) continue;
    assert.deepEqual(placeholders(UI_STRINGS.es[key]), placeholders(UI_STRINGS.en[key]), `${key} placeholders differ`);
  }
});
