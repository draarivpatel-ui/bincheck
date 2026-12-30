import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInitialState, reduce, selectPracticeView, selectPracticeScore, PRACTICE_ROUNDS } from "../src/state.js";
import { decisionDirective, buildFridgeMagnetItems, FRIDGE_MAGNET_MATERIAL_IDS, verdictFor } from "../src/insights.js";
import { renderDecisionBanner, renderCompareDecisionBanners, renderFridgeMagnet, renderPractice, renderSingleEvaluation, renderComparisonView, escapeHtml } from "../src/render.js";
import { runReferenceCheck } from "../js/bincheck-reference-set.js";
import { evaluateItemDisposal, MATERIAL_CATEGORIES } from "../js/bincheck-engine.js";
import { t, UI_STRINGS } from "../js/bincheck-i18n.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

/* ============ Change 1: Decision-first action banner ============ */

test("v2 #1: decisionDirective maps every stream to its i18n key in EN", () => {
  const cases = [
    ["RECYCLE_CART", "decision.recycleCart"],
    ["TRASH_CART", "decision.trashCart"],
    ["SPECIAL_DROPOFF", "decision.dropoff"],
    ["ORGANICS_CART", "decision.organics"],
    ["GLASS_BIN", "decision.glassBin"],
    ["SPLIT_DISPOSAL", "decision.split"],
    ["GREEN_WASTE", "decision.yard"]
  ];
  for (const [stream, expectedKey] of cases) {
    const d = decisionDirective(stream, "Seattle", "en");
    assert.equal(d.key, expectedKey, `${stream} should map to ${expectedKey}`);
    assert.equal(d.stream, stream);
    assert.ok(d.text.length > 0, `${stream} directive text is non-empty`);
    assert.ok(d.text.includes("Seattle"), `${stream} directive names the city`);
  }
});

test("v2 #1: decisionDirective produces Spanish text in ES", () => {
  const en = decisionDirective("RECYCLE_CART", "Seattle", "en");
  const es = decisionDirective("RECYCLE_CART", "Seattle", "es");
  assert.notEqual(en.text, es.text, "EN and ES directives differ");
  assert.ok(es.text.includes("Seattle"), "ES directive still names the city");
  assert.ok(es.text.includes("reciclaje"), "ES directive uses Spanish vocabulary");
});

test("v2 #1: decisionDirective falls back to trash for unknown streams", () => {
  const d = decisionDirective("NOT_A_STREAM", "Portland", "en");
  assert.equal(d.key, "decision.trashCart");
  assert.ok(d.text.includes("Portland"));
});

test("v2 #1: decisionDirective handles null/undefined city name gracefully", () => {
  const d = decisionDirective("RECYCLE_CART", null, "en");
  assert.equal(typeof d.text, "string");
  assert.ok(d.text.length > 0);
});

test("v2 #1: renderDecisionBanner produces color-coded HTML with directive text", () => {
  const ev = evaluateItemDisposal({ materialId: "resin-1-pet", condition: "clean", city: "seattle-wa" });
  const out = renderDecisionBanner(ev, "en");
  assert.match(out, /decision-banner/);
  assert.match(out, /verdict-recycle/);
  assert.match(out, /data-stream="RECYCLE_CART"/);
  assert.match(out, /Do this now/);
  assert.match(out, /Seattle/);
  assert.match(out, /recycling cart/);
});

test("v2 #1: renderDecisionBanner escapes hostile city names", () => {
  const ev = { ...evaluateItemDisposal({ materialId: "resin-1-pet", condition: "clean", city: "seattle-wa" }), shortCityName: "<script>alert(1)</script>" };
  const out = renderDecisionBanner(ev, "en");
  assert.ok(!out.includes("<script>"), "hostile city name is escaped");
  assert.ok(out.includes("&lt;script&gt;"), "escaped entities present");
});

test("v2 #1: renderDecisionBanner renders Spanish text in ES", () => {
  const ev = evaluateItemDisposal({ materialId: "resin-1-pet", condition: "clean", city: "seattle-wa" });
  const out = renderDecisionBanner(ev, "es");
  assert.match(out, /Haga esto ahora/);
  assert.match(out, /reciclaje/);
});

test("v2 #1: renderCompareDecisionBanners shows both cities side by side", () => {
  const sea = evaluateItemDisposal({ materialId: "glass-jar-bottle", condition: "clean", city: "seattle-wa" });
  const pdx = evaluateItemDisposal({ materialId: "glass-jar-bottle", condition: "clean", city: "portland-or" });
  const comp = { seattle: sea, portland: pdx, sameStream: sea.stream === pdx.stream };
  const out = renderCompareDecisionBanners(comp, "en");
  assert.match(out, /decision-compare/);
  assert.match(out, /Do this in each city/);
  // Glass jar: Seattle recycles, Portland uses glass bin - two different directives
  assert.equal((out.match(/class="decision-banner verdict-/g) || []).length, 2, "two decision banners rendered");
});

test("v2 #1: renderSingleEvaluation includes decision banner before verdict banner", () => {
  const ev = evaluateItemDisposal({ materialId: "resin-1-pet", condition: "clean", city: "seattle-wa" });
  const assessment = { basis: "catalog", confidence: "HIGH", confidenceReason: "", issues: [], basisLabel: "Catalog", catalogProduct: null };
  const out = renderSingleEvaluation(ev, assessment, "en");
  const decisionIdx = out.indexOf("decision-banner");
  const verdictIdx = out.indexOf("verdict-banner");
  assert.ok(decisionIdx > 0, "decision banner present");
  assert.ok(verdictIdx > 0, "verdict banner present");
  assert.ok(decisionIdx < verdictIdx, "decision banner precedes verdict banner");
});

test("v2 #1: renderComparisonView includes compare decision banners", () => {
  const sea = evaluateItemDisposal({ materialId: "glass-jar-bottle", condition: "clean", city: "seattle-wa" });
  const pdx = evaluateItemDisposal({ materialId: "glass-jar-bottle", condition: "clean", city: "portland-or" });
  const comp = {
    itemTitle: "Glass jar",
    seattle: sea,
    portland: pdx,
    sameStream: false,
    riskDelta: 10,
    divergenceSummary: "Glass rules differ."
  };
  const assessment = { basis: "catalog", confidence: "HIGH", confidenceReason: "", issues: [], basisLabel: "Catalog" };
  const out = renderComparisonView(comp, assessment, "en");
  assert.match(out, /decision-compare/);
  assert.match(out, /Do this in each city/);
});

test("v2 #1: decision i18n keys exist in both languages with distinct values", () => {
  const keys = [
    "decision.heading", "decision.recycleCart", "decision.trashCart", "decision.dropoff",
    "decision.organics", "decision.glassBin", "decision.split", "decision.yard", "decision.compareHeading"
  ];
  for (const key of keys) {
    assert.ok(key in UI_STRINGS.en, `${key} missing in EN`);
    assert.ok(key in UI_STRINGS.es, `${key} missing in ES`);
    assert.notEqual(UI_STRINGS.en[key], UI_STRINGS.es[key], `${key} must be translated`);
  }
});

/* ============ Change 2: Printable fridge-magnet quick reference ============ */

test("v2 #2: FRIDGE_MAGNET_MATERIAL_IDS are all valid material categories", () => {
  assert.ok(FRIDGE_MAGNET_MATERIAL_IDS.length >= 8, "at least 8 fridge items");
  for (const id of FRIDGE_MAGNET_MATERIAL_IDS) {
    assert.ok(MATERIAL_CATEGORIES[id], `${id} exists in MATERIAL_CATEGORIES`);
  }
});

test("v2 #2: buildFridgeMagnetItems returns one row per material with both cities", () => {
  const items = buildFridgeMagnetItems("en");
  assert.equal(items.length, FRIDGE_MAGNET_MATERIAL_IDS.length);
  for (const item of items) {
    assert.ok(item.materialId, "has materialId");
    assert.ok(item.title.length > 0, "has title");
    assert.ok(item.seattle.stream, "has Seattle stream");
    assert.ok(item.portland.stream, "has Portland stream");
    assert.ok(item.seattle.verdict.word.length > 0, "has Seattle verdict word");
    assert.ok(item.portland.verdict.word.length > 0, "has Portland verdict word");
    assert.equal(typeof item.citiesDiffer, "boolean");
  }
});

test("v2 #2: buildFridgeMagnetItems computes verdicts from the engine, not hardcoded", () => {
  const items = buildFridgeMagnetItems("en");
  for (const item of items) {
    const sea = evaluateItemDisposal({ materialId: item.materialId, condition: "clean", city: "seattle-wa" });
    const pdx = evaluateItemDisposal({ materialId: item.materialId, condition: "clean", city: "portland-or" });
    assert.equal(item.seattle.stream, sea.stream, `${item.materialId} Seattle matches engine`);
    assert.equal(item.portland.stream, pdx.stream, `${item.materialId} Portland matches engine`);
    assert.equal(item.citiesDiffer, sea.stream !== pdx.stream, `${item.materialId} citiesDiffer matches engine`);
  }
});

test("v2 #2: buildFridgeMagnetItems localizes titles in ES", () => {
  const en = buildFridgeMagnetItems("en");
  const es = buildFridgeMagnetItems("es");
  assert.equal(en.length, es.length);
  let differs = 0;
  for (let i = 0; i < en.length; i++) {
    if (en[i].title !== es[i].title) differs += 1;
  }
  assert.ok(differs > 0, "at least some ES titles differ from EN");
});

test("v2 #2: buildFridgeMagnetItems marks known divergent items", () => {
  const items = buildFridgeMagnetItems("en");
  const glass = items.find((i) => i.materialId === "glass-jar-bottle");
  assert.ok(glass, "glass jar is in the fridge set");
  assert.equal(glass.citiesDiffer, true, "glass jar diverges between cities");
  assert.equal(glass.seattle.stream, "RECYCLE_CART");
  assert.equal(glass.portland.stream, "GLASS_BIN");
});

test("v2 #2: renderFridgeMagnet produces a grid with all items and headers", () => {
  const items = buildFridgeMagnetItems("en");
  const out = renderFridgeMagnet(items, "en");
  assert.match(out, /fridge-magnet/);
  assert.match(out, /fridge-head/);
  assert.match(out, /Fridge magnet quick reference/);
  assert.match(out, /Seattle/);
  assert.match(out, /Portland/);
  const rowCount = (out.match(/class="fridge-row[ "]/g) || []).length;
  assert.equal(rowCount, items.length, "one row per item");
});

test("v2 #2: renderFridgeMagnet flags divergent rows with a class", () => {
  const items = buildFridgeMagnetItems("en");
  const out = renderFridgeMagnet(items, "en");
  const divergentCount = items.filter((i) => i.citiesDiffer).length;
  const flaggedCount = (out.match(/fridge-row-differ/g) || []).length;
  assert.equal(flaggedCount, divergentCount, "divergent rows are flagged");
  assert.ok(divergentCount > 0, "at least one divergent item exists");
});

test("v2 #2: renderFridgeMagnet returns empty string for empty or null input", () => {
  assert.equal(renderFridgeMagnet([], "en"), "");
  assert.equal(renderFridgeMagnet(null, "en"), "");
  assert.equal(renderFridgeMagnet(undefined, "en"), "");
});

test("v2 #2: renderFridgeMagnet escapes hostile titles", () => {
  const items = [{ materialId: "x", title: "<img src=x onerror=alert(1)>", seattle: { stream: "RECYCLE_CART", verdict: verdictFor("RECYCLE_CART", "en") }, portland: { stream: "TRASH_CART", verdict: verdictFor("TRASH_CART", "en") }, citiesDiffer: true }];
  const out = renderFridgeMagnet(items, "en");
  assert.ok(!out.includes("<img"), "hostile title is escaped");
  assert.ok(out.includes("&lt;img"), "escaped entities present");
});

test("v2 #2: renderFridgeMagnet renders Spanish headers in ES", () => {
  const items = buildFridgeMagnetItems("es");
  const out = renderFridgeMagnet(items, "es");
  assert.match(out, /Referencia rápida/);
  assert.match(out, /Artículo/);
});

test("v2 #2: fridge i18n keys exist in both languages", () => {
  const keys = ["fridge.heading", "fridge.subheading", "fridge.col.item", "fridge.col.sea", "fridge.col.pdx", "fridge.print", "fridge.footer", "fridge.badge"];
  for (const key of keys) {
    assert.ok(key in UI_STRINGS.en, `${key} missing in EN`);
    assert.ok(key in UI_STRINGS.es, `${key} missing in ES`);
  }
  // City name columns are proper nouns and stay identical across languages.
  assert.equal(UI_STRINGS.en["fridge.col.sea"], UI_STRINGS.es["fridge.col.sea"]);
  assert.equal(UI_STRINGS.en["fridge.col.pdx"], UI_STRINGS.es["fridge.col.pdx"]);
  // All other fridge keys must be translated.
  for (const key of keys) {
    if (key === "fridge.col.sea" || key === "fridge.col.pdx") continue;
    assert.notEqual(UI_STRINGS.en[key], UI_STRINGS.es[key], `${key} must be translated`);
  }
});

test("v2 #2: index.html contains the fridge magnet section and grid container", () => {
  assert.match(html, /id="fridge-magnet-section"/);
  assert.match(html, /id="fridge-magnet-grid"/);
  assert.match(html, /id="fridge-heading"/);
  assert.match(html, /data-i18n="fridge\.heading"/);
  assert.match(html, /data-action="print-guide"/);
});

/* ============ Change 3: Practice challenge score recap ============ */

test("v2 #3: initial state has empty practiceAnswers", () => {
  const s = createInitialState();
  assert.deepEqual(s.practiceAnswers, []);
});

test("v2 #3: PRACTICE_ANSWER appends to practiceAnswers", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  assert.equal(s.practiceAnswers.length, 1);
  assert.equal(s.practiceAnswers[0].roundIndex, 0);
  assert.equal(s.practiceAnswers[0].stream, "GLASS_BIN");
});

test("v2 #3: PRACTICE_ANSWER rejects duplicate and invalid streams without recording", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  const before = s;
  // Duplicate answer on same round
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "TRASH_CART" });
  assert.equal(s, before, "duplicate answer returns same state");
  assert.equal(s.practiceAnswers.length, 1);
  // Invalid stream
  const s2 = reduce(createInitialState(), { type: "PRACTICE_ANSWER", stream: "NOT_A_STREAM" });
  assert.equal(s2.practiceAnswers.length, 0);
});

test("v2 #3: PRACTICE_RESET clears practiceAnswers", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  assert.equal(s.practiceAnswers.length, 1);
  s = reduce(s, { type: "PRACTICE_RESET" });
  assert.deepEqual(s.practiceAnswers, []);
  assert.equal(s.practiceRound, 0);
  assert.equal(s.practiceSelected, null);
});

test("v2 #3: selectPracticeScore returns null with no answers", () => {
  const reference = runReferenceCheck();
  const s = { ...createInitialState(), referenceResult: reference };
  assert.equal(selectPracticeScore(s), null);
});

test("v2 #3: selectPracticeScore returns null without reference result", () => {
  const s = { ...createInitialState(), practiceAnswers: [{ roundIndex: 0, stream: "GLASS_BIN" }] };
  assert.equal(selectPracticeScore(s), null);
});

test("v2 #3: selectPracticeScore computes correct and total across all rounds", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };

  // Round 0: glass jar in Portland, correct = GLASS_BIN. Answer correctly.
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  s = reduce(s, { type: "PRACTICE_NEXT" });
  // Round 1: film in Seattle, correct = TRASH_CART. Answer wrong.
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "RECYCLE_CART" });
  s = reduce(s, { type: "PRACTICE_NEXT" });
  // Round 2: battery in Seattle, correct = SPECIAL_DROPOFF. Answer correctly.
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "SPECIAL_DROPOFF" });
  s = reduce(s, { type: "PRACTICE_NEXT" });

  const score = selectPracticeScore(s);
  assert.ok(score, "score is available after all rounds");
  assert.equal(score.total, 3);
  assert.equal(score.correct, 2);
  assert.equal(score.rounds.length, 3);
  assert.equal(score.rounds[0].isCorrect, true);
  assert.equal(score.rounds[1].isCorrect, false);
  assert.equal(score.rounds[2].isCorrect, true);
  assert.equal(score.rounds[0].correctStream, "GLASS_BIN");
  assert.equal(score.rounds[1].correctStream, "TRASH_CART");
  assert.equal(score.rounds[2].correctStream, "SPECIAL_DROPOFF");
  assert.equal(score.rounds[1].selected, "RECYCLE_CART");
});

test("v2 #3: selectPracticeScore returns null when engine disagrees with guideBin", () => {
  const reference = runReferenceCheck();
  const planted = JSON.parse(JSON.stringify(reference));
  const jarItem = planted.items.find((e) => e.id === "glass-salsa-jar");
  jarItem.cities["portland-or"].engineBin = "TRASH_CART";
  const s = {
    ...createInitialState(),
    referenceResult: planted,
    practiceAnswers: [{ roundIndex: 0, stream: "GLASS_BIN" }]
  };
  assert.equal(selectPracticeScore(s), null, "score hides when engine contradicts saved rule");
});

test("v2 #3: selectPracticeView done state carries the score", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  // Answer all three rounds
  for (let i = 0; i < PRACTICE_ROUNDS.length; i++) {
    const view = selectPracticeView(s);
    s = reduce(s, { type: "PRACTICE_ANSWER", stream: view.correctStream });
    s = reduce(s, { type: "PRACTICE_NEXT" });
  }
  const doneView = selectPracticeView(s);
  assert.equal(doneView.done, true);
  assert.ok(doneView.score, "done view carries score");
  assert.equal(doneView.score.correct, 3);
  assert.equal(doneView.score.total, 3);
});

test("v2 #3: selectPracticeView in-progress state has null score", () => {
  const reference = runReferenceCheck();
  const s = { ...createInitialState(), referenceResult: reference };
  const view = selectPracticeView(s);
  assert.equal(view.done, false);
  assert.equal(view.score, null);
});

test("v2 #3: renderPractice done state shows score summary and per-round recap", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  // Round 0 correct, round 1 wrong, round 2 correct
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "GLASS_BIN" });
  s = reduce(s, { type: "PRACTICE_NEXT" });
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "RECYCLE_CART" });
  s = reduce(s, { type: "PRACTICE_NEXT" });
  s = reduce(s, { type: "PRACTICE_ANSWER", stream: "SPECIAL_DROPOFF" });
  s = reduce(s, { type: "PRACTICE_NEXT" });

  const view = selectPracticeView(s);
  const out = renderPractice(view, "en");
  assert.match(out, /practice-score-summary/);
  assert.match(out, /You got 2 of 3 right/);
  assert.match(out, /Round by round/);
  assert.match(out, /practice-score-row is-correct/);
  assert.match(out, /practice-score-row is-wrong/);
  assert.match(out, /Round 1: correct/);
  assert.match(out, /Round 2: the correct bin was/);
  assert.match(out, /You chose/);
});

test("v2 #3: renderPractice done state without score shows no recap", () => {
  // Done state but no answers recorded (e.g. hydrated state)
  const view = { done: true, round: null, selected: null, correctStream: null, seaBin: null, pdxBin: null, itemId: null, score: null };
  const out = renderPractice(view, "en");
  assert.ok(!out.includes("practice-score-summary"), "no score recap without score data");
  assert.match(out, /practice-done/);
});

test("v2 #3: renderPractice score recap renders in Spanish", () => {
  const reference = runReferenceCheck();
  let s = { ...createInitialState(), referenceResult: reference };
  for (let i = 0; i < PRACTICE_ROUNDS.length; i++) {
    const view = selectPracticeView(s);
    s = reduce(s, { type: "PRACTICE_ANSWER", stream: view.correctStream });
    s = reduce(s, { type: "PRACTICE_NEXT" });
  }
  const out = renderPractice(selectPracticeView(s), "es");
  assert.match(out, /Acertó 3 de 3/);
  assert.match(out, /Ronda por ronda/);
  assert.match(out, /Ronda 1: correcto/);
});

test("v2 #3: practice score i18n keys exist in both languages with distinct values", () => {
  const keys = ["practice.score", "practice.reviewHeading", "practice.roundCorrect", "practice.roundWrong", "practice.yourAnswer"];
  for (const key of keys) {
    assert.ok(key in UI_STRINGS.en, `${key} missing in EN`);
    assert.ok(key in UI_STRINGS.es, `${key} missing in ES`);
    assert.notEqual(UI_STRINGS.en[key], UI_STRINGS.es[key], `${key} must be translated`);
  }
});

test("v2 #3: practice score i18n placeholder names match between EN and ES", () => {
  const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  const keys = ["practice.score", "practice.reviewHeading", "practice.roundCorrect", "practice.roundWrong", "practice.yourAnswer"];
  for (const key of keys) {
    assert.deepEqual(placeholders(UI_STRINGS.es[key]), placeholders(UI_STRINGS.en[key]), `${key} placeholders differ`);
  }
});

/* ============ Shared: i18n parity for all new keys ============ */

test("v2 shared: EN and ES key sets are identical after all v2 additions", () => {
  const en = Object.keys(UI_STRINGS.en).sort();
  const es = Object.keys(UI_STRINGS.es).sort();
  assert.deepEqual(en, es);
});

test("v2 shared: all new decision and fridge keys have matching placeholders", () => {
  const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  const prefixes = ["decision.", "fridge."];
  for (const key of Object.keys(UI_STRINGS.en)) {
    if (!prefixes.some((p) => key.startsWith(p))) continue;
    assert.deepEqual(placeholders(UI_STRINGS.es[key]), placeholders(UI_STRINGS.en[key]), `${key} placeholders differ`);
  }
});
