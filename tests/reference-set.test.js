import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  HOUSEHOLD_REFERENCE_ITEMS,
  REFERENCE_ROOMS,
  REFERENCE_META,
  runReferenceCheck,
  verifyReferenceAnchors,
  stampOnlyBin,
  referenceCheckToJson,
  referenceCheckToText
} from "../js/bincheck-reference-set.js";
import { MUNICIPAL_RULES_SNAPSHOT } from "../data/municipal-rules-2026.js";
import { MATERIAL_CATEGORIES } from "../js/bincheck-engine.js";
import { VALID_CONDITIONS, CITY_IDS } from "../js/bincheck-validate.js";
import { UI_STRINGS, REFERENCE_ITEMS_ES, t } from "../js/bincheck-i18n.js";
import { createFakeDom } from "./fake-dom.js";
import { createApp, GUIDED_DEMOS } from "../src/app.js";
import { createInitialState, reduce } from "../src/state.js";
import { renderReferenceCheck, referenceRowRank } from "../src/workbench-render.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");

const clone = (value) => JSON.parse(JSON.stringify(value));
const fresh = () => runReferenceCheck();

function boot() {
  const dom = createFakeDom(html);
  const app = createApp({ document: dom.document, window: dom.window, deps: { download: () => {}, now: () => 0 } });
  return { dom, app, el: (id) => dom.byId.get(id) };
}

function control(attributes) {
  return { getAttribute: (name) => (Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null), closest() { return this; } };
}

/* ---------------- the labelled set ---------------- */

test("reference: sixty unique everyday items with valid queries, rooms and stamps", () => {
  assert.equal(HOUSEHOLD_REFERENCE_ITEMS.length, 60);
  assert.equal(new Set(HOUSEHOLD_REFERENCE_ITEMS.map((entry) => entry.id)).size, 60);
  for (const entry of HOUSEHOLD_REFERENCE_ITEMS) {
    assert.ok(entry.label.length > 0, entry.id);
    assert.ok(REFERENCE_ROOMS.includes(entry.room), `${entry.id} has room ${entry.room}`);
    assert.ok(Object.hasOwn(MATERIAL_CATEGORIES, entry.query.materialId), `${entry.id} queries unknown material ${entry.query.materialId}`);
    assert.ok(VALID_CONDITIONS.includes(entry.query.condition), `${entry.id} has condition ${entry.query.condition}`);
    assert.ok(entry.stamp === null || (Number.isInteger(entry.stamp) && entry.stamp >= 1 && entry.stamp <= 7), `${entry.id} has stamp ${entry.stamp}`);
    for (const side of Object.values(entry.expect)) {
      assert.ok(Array.isArray(side.anchors) && side.anchors.length > 0, `${entry.id} has a label with no anchor`);
      assert.ok(side.bin === undefined || side.bin === "RECYCLE_CART" || side.bin === "TRASH_CART" || side.bin === "SPECIAL_DROPOFF" || side.bin === "GREEN_WASTE" || side.bin === "SPLIT_DISPOSAL" || side.bin === "ORGANICS_CART" || side.bin === "GLASS_BIN", `${entry.id} has unknown bin ${side.bin}`);
    }
  }
  for (const room of REFERENCE_ROOMS) {
    assert.ok(HOUSEHOLD_REFERENCE_ITEMS.some((entry) => entry.room === room), `room ${room} is empty`);
  }
});

test("reference: every label anchor holds in the shipped rules snapshot", () => {
  assert.deepEqual(verifyReferenceAnchors(clone(MUNICIPAL_RULES_SNAPSHOT)), []);
});

test("reference: planted snapshot edits break exactly the anchors they should", () => {
  const brokenIds = (snapshot) => [...new Set(verifyReferenceAnchors(snapshot).map((entry) => `${entry.itemId}:${entry.city}`))];

  const noSeaFoamReject = clone(MUNICIPAL_RULES_SNAPSHOT);
  noSeaFoamReject.jurisdictions["seattle-wa"].curbsideCartRules.rejectedResins = [];
  const seaFoam = brokenIds(noSeaFoamReject);
  assert.ok(seaFoam.includes("ps-foam-cup:seattle-wa"));
  assert.ok(!seaFoam.includes("ps-foam-cup:portland-or"));
  assert.ok(!seaFoam.includes("pet-water-bottle:seattle-wa"));

  const pdxGlassFlag = clone(MUNICIPAL_RULES_SNAPSHOT);
  pdxGlassFlag.jurisdictions["portland-or"].curbsideCartRules.acceptsCleanGlassCurbside = true;
  const pdxGlass = brokenIds(pdxGlassFlag);
  assert.ok(pdxGlass.includes("glass-salsa-jar:portland-or"));
  assert.ok(!pdxGlass.includes("glass-salsa-jar:seattle-wa"));

  const seaFoamDropOff = clone(MUNICIPAL_RULES_SNAPSHOT);
  seaFoamDropOff.jurisdictions["seattle-wa"].dropOffCenter.accepts.push("Polystyrene foam drop-off");
  const seaFoamDropOffIds = brokenIds(seaFoamDropOff);
  assert.ok(seaFoamDropOffIds.includes("ps-foam-clamshell:seattle-wa"), "a foam entry in the drop-off list breaks the noneMatch anchor");
  assert.ok(!seaFoamDropOffIds.includes("ps-foam-clamshell:portland-or"));

  const pdxFilmNote = clone(MUNICIPAL_RULES_SNAPSHOT);
  pdxFilmNote.jurisdictions["portland-or"].curbsideCartRules.bagNote = "Place film in the cart.";
  assert.ok(brokenIds(pdxFilmNote).includes("ldpe-grocery-bag:portland-or"));

  const pdxBrokenGlass = clone(MUNICIPAL_RULES_SNAPSHOT);
  pdxBrokenGlass.jurisdictions["portland-or"].curbsideCartRules.glassNote = "Clean glass bottles and jars are accepted.";
  assert.deepEqual(brokenIds(pdxBrokenGlass), [
    "glass-salsa-jar:portland-or",
    "glass-beverage-bottle:portland-or",
    "glass-pickle-jar:portland-or",
    "glass-broken-tumbler:portland-or"
  ]);
});

test("reference: a broken anchor refuses to score instead of grading stale labels", () => {
  const tampered = clone(MUNICIPAL_RULES_SNAPSHOT);
  tampered.jurisdictions["portland-or"].curbsideCartRules.acceptedResins = [1, 2];
  const broken = verifyReferenceAnchors(tampered).length;
  assert.ok(broken >= 1);
  assert.throws(() => runReferenceCheck({ snapshot: tampered }), new RegExp(`Reference anchors broken: ${broken}\\. First: pp-yogurt-cup \\(portland-or\\)`));
});

test("reference: a planted wrong label is reported as an engine disagreement", () => {
  const planted = HOUSEHOLD_REFERENCE_ITEMS.map((entry) =>
    entry.id === "ps-foam-cup"
      ? { ...entry, expect: { ...entry.expect, "seattle-wa": { ...entry.expect["seattle-wa"], bin: "SPECIAL_DROPOFF" } } }
      : entry
  );
  const result = runReferenceCheck({ items: planted });
  assert.deepEqual(
    result.failures.map((failure) => `${failure.itemId}:${failure.city}:${failure.field}`),
    ["ps-foam-cup:seattle-wa:bin"]
  );
  assert.equal(result.engine.binCorrect, result.engine.binScored - 1);
  assert.equal(referenceCheckToText(result).includes("FAILURES: 1"), true);
});

/* ---------------- scoring ---------------- */

test("reference: every item and city check is scored or uncovered exactly once", () => {
  const result = fresh();
  const cityChecks = result.meta.items * result.meta.cities;
  assert.equal(cityChecks, 120);
  assert.equal(result.totals.cartChecks + result.coverage.uncoveredCityChecks, cityChecks);
  assert.ok(result.totals.binChecks <= result.totals.cartChecks);
  for (const entry of result.items) {
    for (const cityId of CITY_IDS) {
      const row = entry.cities[cityId];
      if (row.covered) {
        assert.notEqual(row.guideCart, null, `${entry.id} ${cityId}`);
        assert.equal(row.guideCart, row.guideBin === "RECYCLE_CART");
      } else {
        assert.equal(row.guideBin, null);
        assert.equal(row.guideCart, null);
      }
    }
  }
});

test("reference: the engine agrees with every published-rule check, and the totals are pinned", () => {
  const result = fresh();
  assert.deepEqual(result.failures, []);
  assert.equal(result.engine.binCorrect, result.engine.binScored);
  assert.equal(result.engine.cartCorrect, result.engine.cartScored);
  assert.equal(result.engine.misSortedPer100, 0);
  assert.equal(result.engine.contaminating, 0);
  assert.equal(result.engine.missed, 0);
  assert.deepEqual(result.engine.mostConfused, []);
  assert.deepEqual(
    { ...result.totals },
    { cityChecks: 120, binChecks: 96, cartChecks: 104, citiesDifferItems: 9 }
  );
  assert.deepEqual(
    {
      covered: result.coverage.coveredItems,
      partial: result.coverage.partiallyCoveredItems,
      notCovered: result.coverage.notCoveredItems,
      uncoveredCityChecks: result.coverage.uncoveredCityChecks
    },
    { covered: 52, partial: 0, notCovered: 8, uncoveredCityChecks: 16 }
  );
  assert.equal(result.coverage.notCovered.length, 8);
  assert.deepEqual(result.coverage.partiallyCovered.map((entry) => entry.notCoveredIn), []);
  assert.equal(result.meta.rulesSnapshot.lastVerifiedDate, "2026-12-28");
});

test("reference: the engine verdict on a covered check cites a published or applied rule, never only an estimate", () => {
  for (const entry of fresh().items) {
    for (const row of Object.values(entry.cities)) {
      if (row.covered) {
        assert.ok(row.engineCitationKinds.includes("verbatim") || row.engineCitationKinds.includes("interpretation"), `${entry.id} ${row.city} cites only ${row.engineCitationKinds}`);
      }
    }
  }
});

test("reference: items the rules do not name are the ones the engine itself marks as an estimate", () => {
  for (const entry of fresh().items) {
    if (entry.covered !== "none") continue;
    for (const row of Object.values(entry.cities)) {
      assert.ok(row.engineCitationKinds.includes("inference"), `${entry.id} ${row.city} is unscored but the engine cites ${row.engineCitationKinds}`);
    }
  }
});

test("reference: the resin-stamp-only rule is scored as defined and mis-sorts more than the engine", () => {
  for (let code = 1; code <= 7; code += 1) assert.equal(stampOnlyBin(code), "RECYCLE_CART");
  for (const value of [null, undefined, 0, 8, "3", 4.5]) assert.equal(stampOnlyBin(value), "TRASH_CART");

  const result = fresh();
  assert.equal(result.stampOnly.binCorrect, 36);
  assert.equal(result.stampOnly.misSortedPer100, 62.5);
  assert.equal(result.stampOnly.contaminating, 28);
  assert.equal(result.stampOnly.contaminatingPer100, 26.9);
  assert.equal(result.stampOnly.missed, 4);
  assert.ok(result.stampOnly.misSortedPer100 > result.engine.misSortedPer100);
  assert.ok(result.stampOnly.contaminatingPer100 > result.engine.contaminatingPer100);
  assert.match(REFERENCE_META.stampOnlyRule, /not a measurement of how anyone sorts/);
});

test("reference: most confused pairs are ordered by count and cap their examples", () => {
  const { stampOnly, engine } = fresh();
  const pairs = stampOnly.mostConfused;
  assert.deepEqual(
    pairs.slice(0, 5).map((entry) => `${entry.guide}>${entry.sorted}:${entry.count}`),
    ["SPECIAL_DROPOFF>TRASH_CART:22", "TRASH_CART>RECYCLE_CART:15", "ORGANICS_CART>TRASH_CART:11", "SPECIAL_DROPOFF>RECYCLE_CART:5", "RECYCLE_CART>TRASH_CART:4"]
  );
  assert.equal(pairs.reduce((sum, entry) => sum + entry.count, 0), 60);
  for (const entry of pairs) {
    assert.notEqual(entry.guide, entry.sorted);
    assert.ok(entry.examples.length >= 1 && entry.examples.length <= 3);
    for (const example of entry.examples) {
      assert.ok(HOUSEHOLD_REFERENCE_ITEMS.some((item) => item.id === example.itemId));
    }
  }
  assert.deepEqual(engine.mostConfused, []);
});

test("reference: JSON is deterministic and both reports state the scope and the comparison rule", () => {
  const a = referenceCheckToJson(fresh());
  const b = referenceCheckToJson(fresh());
  assert.equal(a, b);
  const parsed = JSON.parse(a);
  assert.equal(parsed.totals.cartChecks, 104);
  assert.equal(parsed.stampOnly.contaminating, 28);
  const text = referenceCheckToText(fresh());
  for (const phrase of ["not field accuracy at a recycling facility", "no household testing has been done", "not a measurement of how anyone sorts", "96/96", "36/96", "62.5 per 100", "26.9 per 100"]) {
    assert.ok(text.includes(phrase), `text report lacks "${phrase}"`);
  }
});

/* ---------------- page, strings and controller ---------------- */

test("reference UI: the page carries the panel, its run control and the fourth guided card", () => {
  for (const id of ["reference-heading", "reference-run-btn", "reference-output", "hero-reference-line"]) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
  assert.ok(html.includes('data-action="run-reference"'));
  assert.ok(html.includes('data-guided="reference-check"'));
  assert.ok(GUIDED_DEMOS["reference-check"]);
  assert.equal(Object.keys(GUIDED_DEMOS).length, 4);
  assert.equal((html.match(/class="guided-card"/g) || []).length, 4);
  for (const selector of [".reference-panel", ".reference-pairs-grid", ".reference-side", ".reference-inspect", ".hero-evidence", ".reference-disagrees"]) {
    assert.ok(css.includes(selector), selector);
  }
  // Without this the absolutely positioned header label of the wide items
  // table escapes the wrapper's scroll area and widens the page at 820px.
  assert.match(css, /\.reference-panel \.table-wrap \{[^}]*position:\s*relative/s);
});

test("reference UI: English and Spanish strings cover every key and item", () => {
  const referenceKeys = Object.keys(UI_STRINGS.en).filter((key) => key.startsWith("reference.") || key.startsWith("guided.reference.") || key === "btn.runReference" || key === "hero.referenceLine");
  assert.ok(referenceKeys.length >= 40);
  for (const key of referenceKeys) {
    assert.ok(key in UI_STRINGS.es, `${key} missing in Spanish`);
    assert.notEqual(UI_STRINGS.es[key], UI_STRINGS.en[key], `${key} is untranslated`);
    const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    assert.deepEqual(placeholders(UI_STRINGS.es[key]), placeholders(UI_STRINGS.en[key]), `${key} placeholders differ`);
  }
  for (const entry of HOUSEHOLD_REFERENCE_ITEMS) {
    assert.ok(REFERENCE_ITEMS_ES[entry.id], `${entry.id} has no Spanish label`);
    assert.ok(t("es", `reference.room.${entry.room}`) !== `reference.room.${entry.room}`, `room ${entry.room} has no Spanish label`);
  }
  assert.equal(Object.keys(REFERENCE_ITEMS_ES).length, HOUSEHOLD_REFERENCE_ITEMS.length);
  assert.ok(t("en", "guided.reference.name").includes(String(HOUSEHOLD_REFERENCE_ITEMS.length)), "guided card name does not match the set size");
  assert.ok(t("es", "guided.reference.name").includes(String(HOUSEHOLD_REFERENCE_ITEMS.length)), "Spanish guided card name does not match the set size");
});

test("reference UI: the check runs on load, so the panel and the hero line never open empty", () => {
  const { app, el } = boot();
  const out = el("reference-output").innerHTML;
  assert.match(out, /Household reference check|Computed in this tab/);
  for (const phrase of ["96 of 96 (100.0%)", "36 of 96 (37.5%)", "62.5", "0.0 per 100 (0 of 104)", "26.9 per 100 (28 of 104)", "Not named by the rules snapshot"]) {
    assert.ok(out.includes(phrase), `panel lacks "${phrase}"`);
  }
  assert.equal((out.match(/data-action="inspect-reference-item"/g) || []).length, 60);
  assert.equal((out.match(/class="reference-cities-differ"/g) || []).length, 9);
  assert.equal(app.getState().notice, "", "the load-time run must be silent");
  const hero = el("hero-reference-line");
  assert.equal(hero.hidden, false);
  assert.ok(hero.textContent.includes("28 of 104"), hero.textContent);
  assert.ok(hero.textContent.endsWith("BinCheck puts 0."), hero.textContent);
  app.destroy();
});

test("reference UI: a row's Inspect control loads that item into the inspector for both cities", () => {
  const { dom, app, el } = boot();
  dom.click(control({ "data-action": "inspect-reference-item", "data-item": "ps-foam-cup" }));
  const state = app.getState();
  assert.equal(state.materialId, "resin-6-ps-foam");
  assert.equal(state.resinCode, 6);
  assert.equal(state.barcode, "");
  assert.equal(state.cityMode, "compare");
  assert.match(state.notice, /Loaded from the reference check: Foam coffee cup stamped #6 \(PS\)\./);
  assert.ok(el("reference-output").innerHTML.length > 0);

  dom.click(control({ "data-action": "inspect-reference-item", "data-item": "glass-salsa-jar" }));
  assert.equal(app.getState().materialId, "glass-jar-bottle");
  assert.match(el("evaluation-output").innerHTML, /verdict-flip/, "clean glass diverges: cart in Seattle, glass bin in Portland");

  dom.click(control({ "data-action": "inspect-reference-item", "data-item": "glass-broken-tumbler" }));
  assert.equal(app.getState().materialId, "broken-glass-ceramic");

  const before = app.getState();
  dom.click(control({ "data-action": "inspect-reference-item", "data-item": "not-a-real-item" }));
  assert.equal(app.getState(), before);
  app.destroy();
});

test("reference UI: the item table leads with the rows worth a judge's attention", () => {
  const byId = (id) => fresh().items.find((entry) => entry.id === id);
  assert.equal(referenceRowRank(byId("ldpe-grocery-bag")), 0);
  assert.equal(referenceRowRank(byId("glass-salsa-jar")), 0);
  assert.equal(referenceRowRank(byId("pizza-box-greasy")), 0);
  assert.equal(referenceRowRank(byId("ps-foam-cup")), 1);
  assert.equal(referenceRowRank(byId("battery-aa")), 1);
  assert.equal(referenceRowRank(byId("yard-leaves")), 1);
  assert.equal(referenceRowRank(byId("can-aluminum")), 2);
  assert.equal(referenceRowRank(byId("glass-broken-tumbler")), 3);
  assert.equal(referenceRowRank(byId("pet-water-bottle")), 3);

  const { el, app } = boot();
  const out = el("reference-output").innerHTML;
  const table = out.slice(out.indexOf("reference-items-table"));
  const ranks = [...table.matchAll(/data-item="([a-z0-9-]+)"/g)].map((match) => referenceRowRank(byId(match[1])));
  assert.equal(ranks.length, 60);
  assert.deepEqual([...new Set(ranks)], [0, 1, 2, 3], "ranks must appear in order and never go back");
  assert.equal(ranks[0], 0);
  assert.equal(ranks.filter((rank) => rank === 0).length, 9);
  assert.ok(out.includes("Rows start with the items the two cities sort differently"));
  app.destroy();
});

test("reference UI: an item whose query carries a resin code keeps it in the inspector", () => {
  for (const id of ["ldpe-grocery-bag", "pvc-blister-pack", "yard-leaves", "pizza-box-greasy", "pet-bottle-still-full"]) {
    const base = createInitialState();
    const next = reduce(base, { type: "INSPECT_REFERENCE_ITEM", itemId: id });
    const item = HOUSEHOLD_REFERENCE_ITEMS.find((entry) => entry.id === id);
    assert.equal(next.materialId, item.query.materialId);
    assert.equal(next.resinCode, item.query.resinCode ?? null);
    assert.equal(next.condition, item.query.condition);
    assert.equal(next.cityMode, "compare");
  }
});

test("reference UI: the run control and the fourth guided card reach the panel", () => {
  const { dom, app, el } = boot();
  dom.click(el("reference-run-btn"));
  assert.match(app.getState().notice, /Reference check finished: 0 disagreements across 104 published-rule checks\./);

  const card = dom.all.find((node) => node.getAttribute && node.getAttribute("data-guided") === "reference-check");
  assert.ok(card);
  assert.ok(html.includes('id="reference-heading"'));
  dom.click(card);
  assert.match(el("reference-output").innerHTML, /Computed in this tab/);
  app.destroy();
});

test("reference UI: Spanish shows translated headings, stream names and item labels with no raw keys", () => {
  const { dom, app, el } = boot();
  dom.click(dom.all.find((node) => node.getAttribute("data-action") === "set-language" && node.getAttribute("data-lang") === "es"));
  const out = el("reference-output").innerHTML;
  assert.equal(el("reference-heading").textContent, "Comprobación de referencia del hogar");
  assert.equal(t("es", "btn.runReference"), "Repetir la comprobación");
  assert.match(out, /Calculado en esta pestaña/);
  assert.match(out, /Motor de BinCheck/);
  assert.match(out, /Regla solo del sello de resina/);
  assert.match(out, /Botella de agua con sello #1 \(PET\)/);
  assert.match(out, /Carrito de reciclaje/);
  assert.match(out, /96 de 96 \(100\.0%\)/);
  assert.ok(!out.includes("Household reference check"), "Spanish panel still shows the English heading");  assert.ok(!/reference\.[a-zA-Z.]+/.test(out), "Spanish panel leaks a raw dictionary key");
  assert.ok(!/reference\.[a-zA-Z.]+/.test(el("hero-reference-line").textContent));
  assert.ok(el("hero-reference-line").textContent.endsWith("BinCheck mete 0."));
  app.destroy();
});

test("reference UI: hostile labels are escaped and a broken anchor renders a failure instead of numbers", () => {
  const result = clone(fresh());
  result.items[0].label = "<b>bad</b>";
  result.coverage.notCovered[0] = "<img src=x onerror=1>";
  result.stampOnly.mostConfused[0].examples[0].label = "<script>bad</script>";
  const out = renderReferenceCheck(result, "en");
  for (const hostile of ["<b>bad</b>", "<img src=x onerror=1>", "<script>bad</script>"]) {
    assert.ok(!out.includes(hostile), `renderer emitted ${hostile}`);
  }
  assert.ok(out.includes("&lt;b&gt;bad&lt;/b&gt;"));

  const failed = renderReferenceCheck({ error: "Reference anchors broken: 2" }, "en");
  assert.match(failed, /did not run because an anchor in the published rules no longer holds/);
  assert.match(failed, /Reference anchors broken: 2/);
  assert.ok(!failed.includes("per 100"));
  assert.match(renderReferenceCheck(null, "en"), /Not run yet in this tab\./);
});

test("reference: the README quotes the numbers the reference check computes", () => {
  const result = fresh();
  const phrases = [
    `${result.totals.binChecks} checks that name the exact bin`,
    `${result.totals.cartChecks} checks that say whether the item belongs`,
    `${result.engine.binCorrect} of ${result.engine.binScored}`,
    `${result.stampOnly.binCorrect} of ${result.stampOnly.binScored}`,
    `${result.engine.misSortedPer100.toFixed(1)} per 100`,
    `${result.stampOnly.misSortedPer100.toFixed(1)} per 100`,
    `${result.stampOnly.contaminating} of ${result.totals.cartChecks}`,
    `${result.stampOnly.contaminatingPer100.toFixed(1)} per 100`,
    `${result.coverage.notCoveredItems} items are not named`,
    `${result.coverage.coveredItems} items have an answer`,
    `npm run reference`
  ];
  for (const phrase of phrases) {
    assert.ok(readme.includes(phrase), `README lacks "${phrase}"`);
  }
  const pairsRow = readme.split("\n").find((line) => line.startsWith("| Most confused pairs"));
  assert.ok(pairsRow, "README lacks the most confused pairs row");
  for (const entry of result.stampOnly.mostConfused.slice(0, 5)) {
    assert.ok(pairsRow.includes(`(${entry.count})`), `README confused pairs row lacks the count ${entry.count}`);
  }
  assert.match(pairsRow, /\| none \|/);
});
