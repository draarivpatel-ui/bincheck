import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateItemDisposal,
  compareJurisdictions,
  buildRuleCitations,
  MATERIAL_CATEGORIES,
  SUPPORTED_CITIES,
  resolveMaterialProfile
} from "../src/bincheck-engine.js";
import { MUNICIPAL_RULES_SNAPSHOT } from "../data/municipal-rules-2026.js";
import { runBatchFromCsv, SAMPLE_BATCH_CSV, batchResultToCsv } from "../js/bincheck-batch.js";
import { renderRuleCitations, renderSingleEvaluation, renderComparisonView } from "../src/render.js";
import { assessEvidence } from "../js/bincheck-validate.js";
import { createFakeDom } from "./fake-dom.js";
import { createApp, DEMO_SCENARIOS, GUIDED_DEMOS } from "../src/app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const snapshotJson = JSON.parse(fs.readFileSync(path.join(root, "data", "municipal-rules-2026.json"), "utf8"));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

const CITY_IDS = ["seattle-wa", "portland-or"];

/* ---------------- Snapshot parity ---------------- */

test("citations: the JS snapshot mirror is deep-equal to the canonical JSON", () => {
  assert.deepEqual(MUNICIPAL_RULES_SNAPSHOT, snapshotJson);
});

test("citations: municipal provenance uses coherent verified jurisdiction identities", () => {
  assert.deepEqual(Object.keys(snapshotJson.jurisdictions).sort(), [...CITY_IDS].sort());
  const expected = {
    "seattle-wa": {
      sourceHost: "www.seattle.gov",
      name: "City of Seattle, WA",
      county: "King County",
      provider: /Seattle Public Utilities/,
      dropOff: /Household Hazardous Waste Facility/,
      location: /8100 2nd Ave S, Seattle, WA 98108/
    },
    "portland-or": {
      sourceHost: "www.portland.gov",
      name: "City of Portland, OR",
      county: "Multnomah County",
      provider: /Bureau of Planning and Sustainability/,
      dropOff: /Metro Central Transfer Station/,
      location: /6161 NW 61st Ave, Portland, OR 97210/
    }
  };
  for (const [id, want] of Object.entries(expected)) {
    const city = snapshotJson.jurisdictions[id];
    assert.equal(city.id, id);
    assert.equal(city.name, want.name);
    assert.equal(city.county, want.county);
    assert.match(city.provider, want.provider);
    const source = new URL(city.officialSourceUrl);
    assert.equal(source.protocol, "https:");
    assert.equal(source.hostname, want.sourceHost);
    assert.match(city.dropOffCenter.name, want.dropOff);
    assert.match(city.dropOffCenter.location, want.location);
    assert.equal(SUPPORTED_CITIES[id].sourceUrl, city.officialSourceUrl, `${id} engine source diverges from the snapshot`);
    assert.equal(SUPPORTED_CITIES[id].county, city.county, `${id} engine county diverges from the snapshot`);
    assert.ok(!/\bcounty\s+county\b/i.test(JSON.stringify(city)), `${id} duplicated county label`);
  }
});

/* ---------------- Rule citation coverage ---------------- */

test("citations: every material category produces at least one citation in both cities", () => {
  for (const materialId of Object.keys(MATERIAL_CATEGORIES)) {
    for (const city of CITY_IDS) {
      const ev = evaluateItemDisposal({ materialId, city });
      assert.ok(Array.isArray(ev.ruleCitations), `${materialId}/${city} has no citation array`);
      assert.ok(ev.ruleCitations.length >= 1, `${materialId}/${city} has zero citations`);
      for (const entry of ev.ruleCitations) {
        assert.ok(entry.ruleId.startsWith(`jurisdictions.${city}.`), `${materialId}: bad ruleId ${entry.ruleId}`);
        assert.ok(typeof entry.label === "string" && entry.label.length > 0);
        assert.ok(typeof entry.quote === "string" && entry.quote.length > 0);
        assert.ok(["verbatim", "interpretation", "inference"].includes(entry.kind), `${materialId}: bad kind ${entry.kind}`);
        assert.equal(entry.source, "data/municipal-rules-2026.json");
      }
    }
  }
});

test("citations: resin-list cites are interpretation, since the snapshot stores arrays not prose", () => {
  for (const city of CITY_IDS) {
    const ev = evaluateItemDisposal({ materialId: "resin-1-pet", city });
    const cite = ev.ruleCitations.find((c) => c.ruleId.endsWith("acceptedResins"));
    assert.ok(cite, `${city}: no acceptedResins citation`);
    assert.equal(cite.kind, "interpretation", "acceptedResins is a JSON array; the sentence is generated");
    assert.match(cite.quote, /#1/);
  }
});

test("citations: #6 foam cites rejected resins in both cities and no drop-off list names foam", () => {
  for (const city of CITY_IDS) {
    const ev = evaluateItemDisposal({ materialId: "resin-6-ps-foam", city });
    const rejected = ev.ruleCitations.find((c) => c.ruleId.endsWith("rejectedResins"));
    assert.ok(rejected && rejected.kind === "interpretation", `${city}: foam should cite rejectedResins`);
    assert.equal(
      ev.ruleCitations.some((c) => c.ruleId.includes("dropOffCenter.accepts")),
      false,
      `${city} drop-off list does not name foam`
    );
  }
});

test("citations: #3 PVC is conditional in both cities", () => {
  for (const city of CITY_IDS) {
    const ev = evaluateItemDisposal({ materialId: "resin-3-pvc", city });
    const cond = ev.ruleCitations.find((c) => c.ruleId.endsWith("conditionalResins"));
    assert.ok(cond, `${city}: PVC should cite conditionalResins`);
    assert.equal(cond.kind, "interpretation");
    assert.equal(ev.ruleCitations.some((c) => c.ruleId.endsWith("rejectedResins")), false, `${city}: PVC is conditional, not rejected`);
  }
});

test("citations: plastic film cites the verbatim bag note plus the boolean flag as interpretation", () => {
  for (const city of CITY_IDS) {
    const ev = evaluateItemDisposal({ materialId: "resin-4-ldpe-film", city });
    const bag = ev.ruleCitations.find((c) => c.ruleId.endsWith("bagNote"));
    assert.ok(bag, `${city}: no bagNote citation`);
    assert.equal(bag.kind, "verbatim");
    const flag = ev.ruleCitations.find((c) => c.ruleId.endsWith("plasticBagsAllowedInCart"));
    assert.ok(flag, `${city}: no plasticBagsAllowedInCart citation`);
    assert.equal(flag.kind, "interpretation");
    assert.match(flag.quote, /plasticBagsAllowedInCart = false/);
  }
});

test("citations: clean glass cites the glass note and broken glass cites it verbatim in both cities", () => {
  const seaClean = evaluateItemDisposal({ materialId: "glass-jar-bottle", city: "seattle-wa" });
  const seaFlag = seaClean.ruleCitations.find((c) => c.ruleId.endsWith("acceptsCleanGlassCurbside"));
  assert.ok(seaFlag && seaFlag.kind === "interpretation");
  assert.match(seaFlag.quote, /acceptsCleanGlassCurbside = true/);

  const pdxClean = evaluateItemDisposal({ materialId: "glass-jar-bottle", city: "portland-or" });
  const pdxFlag = pdxClean.ruleCitations.find((c) => c.ruleId.endsWith("acceptsCleanGlassCurbside"));
  assert.ok(pdxFlag && pdxFlag.kind === "interpretation");
  assert.match(pdxFlag.quote, /acceptsCleanGlassCurbside = false/);
  const pdxNote = pdxClean.ruleCitations.find((c) => c.ruleId.endsWith("glassNote"));
  assert.ok(pdxNote && pdxNote.kind === "verbatim");
  assert.match(pdxNote.quote, /yellow glass-only bin/);

  const seaBroken = evaluateItemDisposal({ materialId: "broken-glass-ceramic", city: "seattle-wa" });
  const seaGlass = seaBroken.ruleCitations.find((c) => c.ruleId.endsWith("glassNote"));
  assert.ok(seaGlass);
  assert.equal(seaGlass.kind, "verbatim", "the Seattle glass note names ceramics as not accepted");
  assert.match(seaGlass.quote, /not accepted/i);

  const pdxBroken = evaluateItemDisposal({ materialId: "broken-glass-ceramic", city: "portland-or" });
  const pdxGlass = pdxBroken.ruleCitations.find((c) => c.ruleId.endsWith("glassNote"));
  assert.ok(pdxGlass);
  assert.equal(pdxGlass.kind, "verbatim");
  assert.match(pdxGlass.quote, /not accepted/i);
});

test("citations: greasy pizza box is verbatim and other soiled fiber is interpretation", () => {
  const pizza = evaluateItemDisposal({ materialId: "greasy-pizza-box", city: "portland-or" });
  const pizzaCite = pizza.ruleCitations.find((c) => c.ruleId.endsWith("greasyPizzaBoxRule"));
  assert.ok(pizzaCite && pizzaCite.kind === "verbatim");

  const { category } = resolveMaterialProfile({ materialId: "clean-cardboard-paper", condition: "greasy" });
  assert.equal(category.id, "soiled-cardboard-paper");
  const soiled = evaluateItemDisposal({ materialId: "clean-cardboard-paper", condition: "greasy", city: "seattle-wa" });
  const soiledCite = soiled.ruleCitations.find((c) => c.ruleId.endsWith("greasyPizzaBoxRule"));
  assert.ok(soiledCite && soiledCite.kind === "interpretation");
});

test("citations: yard waste quotes the city green waste program verbatim", () => {
  const sea = evaluateItemDisposal({ materialId: "yard-trimmings-brush", city: "seattle-wa" });
  const seaCite = sea.ruleCitations.find((c) => c.ruleId.endsWith("greenWasteProgram"));
  assert.ok(seaCite && seaCite.kind === "verbatim");
  assert.match(seaCite.quote, /food & yard waste cart/i);
  const pdx = evaluateItemDisposal({ materialId: "yard-trimmings-brush", city: "portland-or" });
  const pdxCite = pdx.ruleCitations.find((c) => c.ruleId.endsWith("greenWasteProgram"));
  assert.match(pdxCite.quote, /green compost bin/i);
  assert.match(pdxCite.quote, /36 inches long/i);
});

test("citations: a lithium battery cites the drop-off accepted list in both cities", () => {
  for (const city of CITY_IDS) {
    const ev = evaluateItemDisposal({ materialId: "lithium-household-battery", city });
    const cite = ev.ruleCitations.find((c) => c.ruleId.includes("dropOffCenter.accepts"));
    assert.ok(cite, `${city}: no drop-off citation for batteries`);
    assert.equal(cite.kind, "verbatim");
    assert.match(cite.quote, /batter/i);
  }
});

test("citations: liquid-full bottles and unlisted materials carry an honest inference marker", () => {
  const liquid = evaluateItemDisposal({ materialId: "liquid-full-bottle", city: "seattle-wa" });
  assert.ok(liquid.ruleCitations.some((c) => c.kind === "inference"), "liquid fill needs an inference citation");
  const can = evaluateItemDisposal({ materialId: "aluminum-steel-can", city: "portland-or" });
  assert.ok(can.ruleCitations.every((c) => c.kind === "inference"), "unlisted metal can is inference only");
  const cites = buildRuleCitations("not-a-city", MATERIAL_CATEGORIES["resin-1-pet"]);
  assert.deepEqual(cites, []);
});

/* ---------------- Rule trace rendering ---------------- */

test("render: single evaluation shows the municipal rule trace with escaped quotes", () => {
  const ev = evaluateItemDisposal({ materialId: "resin-6-ps-foam", city: "seattle-wa" });
  const htmlOut = renderSingleEvaluation(ev, assessEvidence({ materialId: "resin-6-ps-foam" }));
  assert.match(htmlOut, /Municipal rule trace/);
  assert.match(htmlOut, /curbsideCartRules\.rejectedResins/);
  assert.match(htmlOut, /cite-kind-interpretation/);

  const battery = evaluateItemDisposal({ materialId: "lithium-household-battery", city: "seattle-wa" });
  const batteryHtml = renderSingleEvaluation(battery, assessEvidence({ materialId: "lithium-household-battery" }));
  assert.match(batteryHtml, /cite-kind-verbatim/, "the drop-off list quote is verbatim");
  assert.match(batteryHtml, /&quot;/, "quotes inside the citation are HTML-escaped");
  assert.equal(batteryHtml.includes('"Household batteries'), false);
});

test("render: malicious text inside a citation is escaped", () => {
  const out = renderRuleCitations([
    { ruleId: "x.<script>", label: "t", quote: '<img src=x onerror="boom()">', kind: "verbatim", source: "s" }
  ]);
  assert.equal(out.includes("<script>"), false);
  assert.match(out, /&lt;img src=x/);
  assert.equal(renderRuleCitations([]), "");
  assert.equal(renderRuleCitations(null), "");
});

/* ---------------- Verdict flip banner ---------------- */

test("render: compare view shows the flip banner only when the streams diverge", () => {
  const glass = compareJurisdictions({ materialId: "glass-jar-bottle" });
  assert.equal(glass.sameStream, false);
  const flipHtml = renderComparisonView(glass, assessEvidence({ materialId: "glass-jar-bottle" }));
  assert.match(flipHtml, /verdict-flip/);
  assert.match(flipHtml, /Same item\. Different verdict\./);

  const pet = compareJurisdictions({ materialId: "resin-1-pet" });
  assert.equal(pet.sameStream, true);
  const sameHtml = renderComparisonView(pet, assessEvidence({ materialId: "resin-1-pet" }));
  assert.equal(sameHtml.includes("verdict-flip"), false);
});

test("render: compare columns embed a rule trace per city", () => {
  const comp = compareJurisdictions({ materialId: "lithium-household-battery" });
  const htmlOut = renderComparisonView(comp, assessEvidence({ materialId: "lithium-household-battery" }));
  assert.match(htmlOut, /jurisdictions\.seattle-wa\.dropOffCenter\.accepts/);
  assert.match(htmlOut, /jurisdictions\.portland-or\.dropOffCenter\.accepts/);
});

/* ---------------- CSV edge cases ---------------- */

test("csv: headerless rows wider than five cells report EXTRA_CELLS but still evaluate", () => {
  const result = runBatchFromCsv("041220576463,resin-1-pet,,clean,label one,EXTRA,ANOTHER");
  const extra = result.parse.errors.find((e) => e.code === "EXTRA_CELLS");
  assert.ok(extra, "no EXTRA_CELLS warning");
  assert.match(extra.message, /2 extra cell/);
  assert.equal(result.totals.evaluated, 1);
  assert.equal(result.rows[0].label, "label one");
});

test("csv: a data row wider than its header reports EXTRA_CELLS", () => {
  const csv = ["label,barcode,material", "Bottle,041220576463,,unexpected,extra"].join("\n");
  const result = runBatchFromCsv(csv);
  assert.ok(result.parse.errors.some((e) => e.code === "EXTRA_CELLS"));
  assert.equal(result.totals.evaluated, 1);
});

test("csv: unicode labels survive parse, inspection and export without mangling", () => {
  const csv = ["label,barcode,material,resin,condition", "Botella de agua \u00f1and\u00fa \ud83e\udeb4,041220576463,,,clean"].join("\n");
  const result = runBatchFromCsv(csv);
  assert.equal(result.totals.evaluated, 1);
  assert.equal(result.rows[0].label, "Botella de agua \u00f1and\u00fa \ud83e\udeb4");
  const exported = batchResultToCsv(result);
  assert.match(exported, /Botella de agua/);
  const renderCheck = JSON.stringify(result.rows[0]);
  assert.ok(renderCheck.includes("\u00f1"));
});

test("csv: deterministic diversion math on the synthetic sample batch", () => {
  const result = runBatchFromCsv(SAMPLE_BATCH_CSV);
  const sea = result.cities["seattle-wa"];
  const pdx = result.cities["portland-or"];
  assert.equal(sea.itemCount, 9);
  assert.equal(sea.cartEligible, 4);
  assert.equal(sea.cartEligiblePct, 44);
  assert.equal(sea.notCartEligible, 5);
  assert.equal(pdx.cartEligible, 5);
  assert.equal(pdx.cartEligiblePct, 56);
  assert.equal(pdx.notCartEligible, 4);
  const again = runBatchFromCsv(SAMPLE_BATCH_CSV);
  assert.deepEqual(again.cities["seattle-wa"], sea);
});

/* ---------------- Guided demos ---------------- */

function boot() {
  const dom = createFakeDom(html);
  const app = createApp({
    document: dom.document,
    window: dom.window,
    deps: { download: () => {}, now: () => 0.1 }
  });
  return { dom, app, el: (id) => dom.byId.get(id) };
}

test("guided: city-flip demo forces compare mode on the divergent foam item", () => {
  const { dom, el, app } = boot();
  const card = dom.all.find((node) => node.getAttribute && node.getAttribute("data-guided") === "city-flip");
  assert.ok(card, "city-flip guided card not found in index.html");
  dom.click(card);
  const out = el("evaluation-output").innerHTML;
  assert.match(out, /verdict-flip/);
  assert.match(out, /Same item\. Different verdict\./);
  assert.match(out, /King|Special drop-off/i);
  app.destroy();
});

test("guided: contamination trap loads the lithium battery into the calculator at 30 clean bottles", () => {
  const { dom, el, app } = boot();
  const card = dom.all.find((node) => node.getAttribute && node.getAttribute("data-guided") === "contamination-trap");
  assert.ok(card);
  dom.click(card);
  assert.equal(el("impact-clean").value, "30");
  assert.equal(el("impact-count").value, "1");
  const out = el("impact-output").innerHTML;
  assert.match(out, /Batteries/);
  assert.match(out, /Contaminated load alert/);
  app.destroy();
});

test("guided: csv audit loads the synthetic sample and runs the inspection in one click", () => {
  const { dom, el, app } = boot();
  const card = dom.all.find((node) => node.getAttribute && node.getAttribute("data-guided") === "csv-audit");
  assert.ok(card);
  dom.click(card);
  assert.match(el("csv-input").value, /Spring water bottle/);
  const out = el("csv-results").innerHTML;
  assert.match(out, /cart-eligible/);
  assert.match(out, /44%/);
  app.destroy();
});

test("guided: all three demo ids in the rail resolve to a defined guided demo", () => {
  for (const id of Object.keys(GUIDED_DEMOS)) {
    const el = html.match(new RegExp(`data-guided="${id}"`));
    assert.ok(el, `guided demo ${id} missing from index.html`);
    const spec = GUIDED_DEMOS[id];
    if (spec.scenario) {
      assert.ok(DEMO_SCENARIOS[spec.scenario], `guided demo ${id} points at an unknown scenario`);
    }
  }
});
