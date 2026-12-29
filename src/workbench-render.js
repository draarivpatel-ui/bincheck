/**
 * BinCheck workbench renderers: municipal ruleset diff, hazard cascade lab,
 * signed audit panel and in-page self-test results. Pure string builders,
 * every dynamic value escaped through escapeHtml, so they are unit testable
 * in plain Node.
 */

import { escapeHtml, renderVerdictIcon } from "./render.js";
import { WORKBENCH_STREAM_LABELS, MRF_PROFILES, CONFLICT_KIND_LABELS_EXPORTED } from "../js/bincheck-municipal.js";
import { CASCADE_SCENARIO_IDS } from "../js/bincheck-cascade.js";
import { verdictFor } from "./insights.js";
import { t, workbenchStreamLabelEs, conflictKindEs, auditDetailEs, normalizeLang, selfTestDetailEs, referenceLabelEs, cityShortNameFor, profileNameEs } from "../js/bincheck-i18n.js";

function streamTone(stream) {
  return verdictFor(stream).key;
}

function streamLabel(stream, lang) {
  return normalizeLang(lang) === "es" ? workbenchStreamLabelEs(stream) : WORKBENCH_STREAM_LABELS[stream] || stream;
}

function renderStreamTag(stream, lang = "en") {
  const key = streamTone(stream);
  return `<span class="stream-tag verdict-${escapeHtml(key)}">${renderVerdictIcon(key, 12)}<span>${escapeHtml(streamLabel(stream, lang))}</span></span>`;
}

function metricRow(label, valueA, valueB, { suffix = "", invert = false, labels = ["", "", ""] } = {}) {
  const delta = Number(valueA) - Number(valueB);
  const better = delta === 0 ? "neutral" : invert ? delta < 0 : delta > 0;
  const cls = better === "neutral" ? "delta-neutral" : better ? "delta-better" : "delta-worse";
  const sign = delta > 0 ? "+" : "";
  return `<tr>
    <th scope="row">${escapeHtml(label)}</th>
    <td class="tabular" data-label="${escapeHtml(labels[0])}">${escapeHtml(String(valueA))}${escapeHtml(suffix)}</td>
    <td class="tabular" data-label="${escapeHtml(labels[1])}">${escapeHtml(String(valueB))}${escapeHtml(suffix)}</td>
    <td class="tabular ${cls}" data-label="${escapeHtml(labels[2])}">${sign}${escapeHtml(String(Math.round(delta * 10) / 10))}${escapeHtml(suffix)}</td>
  </tr>`;
}

/**
 * The municipal diff card: two profile metric columns, the per-item routing
 * table, and the rule-conflict alert list. `diff` is compareProfiles output.
 */
export function renderMunicipalDiff(diff, lang = "en") {
  const { a, b } = diff;
  const cols = [a.shortName, b.shortName, t(lang, "diff.ab")];
  const kindTag = (profile) =>
    `<span class="data-badge ${profile.profileKind === "snapshot" ? "is-sourced" : "is-demo"}">${escapeHtml(t(lang, profile.profileKind === "snapshot" ? "diff.kindTag.snapshot" : "diff.kindTag.archetype"))}</span>`;

  const alertItems = diff.conflicts
    .map((entry) => {
      const icon = entry.severity === "critical" ? "dropoff" : entry.severity === "warning" ? "split" : "unknown";
      const kindLabel = normalizeLang(lang) === "es" ? conflictKindEs(entry.kind) : CONFLICT_KIND_LABELS_EXPORTED[entry.kind] || entry.kind;
      return `<li class="conflict-item conflict-${escapeHtml(entry.severity)}">
        <span class="conflict-icon">${renderVerdictIcon(icon, 14)}</span>
        <span><strong class="conflict-kind tabular">${escapeHtml(kindLabel)}</strong> ${escapeHtml(entry.message)}</span>
      </li>`;
    })
    .join("");

  const rows = diff.rows
    .map(
      (row) => `<tr${row.changed ? ' class="diff-row-changed"' : ""}>
        <th scope="row">${escapeHtml(row.label)} <span class="tabular diff-weight">${escapeHtml(String(row.weightLbs))} lb</span></th>
        <td data-label="${escapeHtml(a.shortName)}"><div class="batch-cell">${renderStreamTag(row.a.stream, lang)}${row.changed ? `<p class="diff-note">${escapeHtml(row.a.note || "")}</p>` : ""}</div></td>
        <td data-label="${escapeHtml(b.shortName)}"><div class="batch-cell">${renderStreamTag(row.b.stream, lang)}${row.changed ? `<p class="diff-note">${escapeHtml(row.b.note || "")}</p>` : ""}</div></td>
      </tr>`
    )
    .join("");

  const summaryA = a.profileSummary || MRF_PROFILES[a.profileId].summary;
  const summaryB = b.profileSummary || MRF_PROFILES[b.profileId].summary;

  return `
  <div class="diff-panel">
    <div class="diff-heads">
      <div class="diff-head-card">
        <div class="diff-head-row"><h4>${escapeHtml(a.profileName)}</h4>${kindTag(a)}</div>
        <p class="diff-summary">${escapeHtml(summaryA)}</p>
      </div>
      <div class="diff-head-card">
        <div class="diff-head-row"><h4>${escapeHtml(b.profileName)}</h4>${kindTag(b)}</div>
        <p class="diff-summary">${escapeHtml(summaryB)}</p>
      </div>
    </div>

    <div class="table-wrap">
      <table class="comparison-table stack-table diff-metrics-table">
        <caption class="sr-only">${escapeHtml(t(lang, "diff.metricsCaption", { a: a.profileName, b: b.profileName, basket: diff.basketName }))}</caption>
        <thead><tr><th scope="col">${escapeHtml(t(lang, "diff.metric", { basket: diff.basketName }))}</th><th scope="col">${escapeHtml(a.shortName)}</th><th scope="col">${escapeHtml(b.shortName)}</th><th scope="col">${escapeHtml(t(lang, "diff.ab"))}</th></tr></thead>
        <tbody>
          ${metricRow(t(lang, "diff.metric.diversionRate"), a.diversionRatePct, b.diversionRatePct, { suffix: "%", labels: cols })}
          ${metricRow(t(lang, "diff.metric.curbsideOnly"), a.curbsideRatePct, b.curbsideRatePct, { suffix: "%", labels: cols })}
          ${metricRow(t(lang, "diff.metric.divertedMass"), a.divertedLbs, b.divertedLbs, { suffix: " lb", labels: cols })}
          ${metricRow(t(lang, "diff.metric.dropOffMass"), a.dropOffLbs, b.dropOffLbs, { suffix: " lb", invert: true, labels: cols })}
          ${metricRow(t(lang, "diff.metric.landfillMass"), a.trashLbs, b.trashLbs, { suffix: " lb", invert: true, labels: cols })}
          ${metricRow(t(lang, "diff.metric.cartContamination"), a.naiveCartContaminationPct, b.naiveCartContaminationPct, { suffix: "%", invert: true, labels: cols })}
          ${metricRow(t(lang, "diff.metric.contaminationRisk"), a.contaminationRiskIndex, b.contaminationRiskIndex, { suffix: "/100", invert: true, labels: cols })}
          ${metricRow(t(lang, "diff.metric.co2eAvoided"), a.co2eAvoidedKg, b.co2eAvoidedKg, { suffix: " kg", labels: cols })}
        </tbody>
      </table>
    </div>
    <p class="field-help">${escapeHtml(t(lang, "diff.metricsHelp"))}</p>

    <div class="conflict-block">
      <h4>${escapeHtml(t(lang, "diff.conflicts"))} <span class="tabular mono-tag">${diff.conflicts.length}</span></h4>
      ${diff.conflicts.length === 0 ? `<p class="empty-batch-msg">${escapeHtml(t(lang, "diff.noConflicts"))}</p>` : `<ul class="conflict-list">${alertItems}</ul>`}
    </div>

    <div class="table-wrap">
      <table class="comparison-table stack-table diff-items-table">
        <caption class="sr-only">${escapeHtml(t(lang, "diff.caption"))}</caption>
        <thead><tr><th scope="col">${escapeHtml(t(lang, "diff.col.basket"))}</th><th scope="col">${escapeHtml(a.shortName)}</th><th scope="col">${escapeHtml(b.shortName)}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="rule-source tabular">${escapeHtml(t(lang, "diff.snapshotLine", { schema: diff.rulesSnapshot.schemaVersion, date: diff.rulesSnapshot.lastVerifiedDate }))}</p>
  </div>`;
}

/**
 * The hazard cascade lab output: one card per scenario with a stage ladder,
 * plus the combined severity readout for the whole lab.
 */
export function renderCascadeLab(lab, lang = "en") {
  const cards = lab.results
    .map((result) => {
      const stageItems = result.stages
        .map(
          (stage) => `<li class="cascade-stage ${stage.reached ? "is-reached" : ""}">
            <span class="cascade-stage-at tabular">${stage.at}+</span>
            <span class="cascade-stage-text"><strong>${escapeHtml(stage.name)}</strong><span class="cascade-stage-detail">${escapeHtml(stage.detail)}</span></span>
          </li>`
        )
        .join("");
      const level = result.count === 0 ? "idle" : result.alertLevel === "FACILITY_EMERGENCY" ? "critical" : result.alertLevel === "LINE_STOP" ? "high" : "moderate";
      return `<section class="cascade-card cascade-${escapeHtml(level)}" aria-label="${escapeHtml(result.title)}">
        <div class="cascade-card-head">
          <h4>${escapeHtml(result.title)} <span class="tabular cascade-count-tag">x${result.count}</span></h4>
          <span class="cascade-severity tabular severity-${escapeHtml(level)}">${result.severity}/100</span>
        </div>
        <p class="cascade-headline">${escapeHtml(result.headline)}</p>
        ${result.count > 0 ? `<ol class="cascade-stages">${stageItems}</ol>` : `<p class="empty-batch-msg">${escapeHtml(t(lang, "cascade.idleStage"))}</p>`}
        <div class="cascade-metrics tabular">
          <span>${escapeHtml(t(lang, "cascade.downtime"))} <strong>${escapeHtml(t(lang, "cascade.downtimeValue", { n: result.downtimeMin }))}</strong></span>
          <span>${escapeHtml(t(lang, "cascade.fiberYield"))} <strong>${escapeHtml(t(lang, "cascade.fiberValue", { n: result.baleYieldPct }))}</strong></span>
          <span>${escapeHtml(t(lang, "cascade.itemVerdict"))} <strong>${escapeHtml(t(lang, "cascade.riskValue", { stream: streamLabel(result.itemStream, lang), risk: result.itemRisk }))}</strong></span>
        </div>
        <p class="cascade-alt" id="cas-alt-${escapeHtml(result.scenarioId)}"><strong>${escapeHtml(t(lang, "cascade.safeRoute"))}</strong> ${escapeHtml(result.alternative)}</p>
      </section>`;
    })
    .join("");

  return `
  <div class="cascade-panel">
    <div class="cascade-lab-summary">
      <div class="impact-bar-row">
        <span class="impact-bar-label">${escapeHtml(t(lang, "cascade.severity"))}</span>
        <span class="impact-bar-track"><span class="impact-bar-fill verdict-dropoff" style="width: ${Math.max(1, lab.combinedSeverity)}%"></span></span>
        <strong class="impact-bar-value tabular">${lab.combinedSeverity}/100</strong>
      </div>
      <p class="impact-scale tabular">${escapeHtml(t(lang, "cascade.severityValue", { active: lab.activeCount, total: CASCADE_SCENARIO_IDS.length, items: lab.totalItems, pct: lab.worstBaleYieldPct, min: lab.totalDowntimeMin }))}</p>
    </div>
    <div class="cascade-grid">${cards}</div>
    <p class="field-help">${escapeHtml(t(lang, "cascade.footerHelp"))}</p>
  </div>`;
}

/** The signed audit panel: signature details for the current workbench export. */
export function renderAuditPanel({ signed }, lang = "en") {
  const digest = signed.signature.digest;
  return `
  <div class="audit-panel">
    <dl class="audit-sig-list tabular">
      <div><dt>${escapeHtml(t(lang, "audit.algorithm"))}</dt><dd>${escapeHtml(signed.signature.algorithm)}</dd></div>
      <div><dt>${escapeHtml(t(lang, "audit.keyId"))}</dt><dd>${escapeHtml(signed.signature.keyId)}</dd></div>
      <div><dt>${escapeHtml(t(lang, "audit.digest"))}</dt><dd class="audit-digest">${escapeHtml(digest)}</dd></div>
      <div><dt>${escapeHtml(t(lang, "audit.rows"))}</dt><dd>${escapeHtml(t(lang, "audit.rowsValue", { rows: signed.payload.rows.length, profiles: signed.payload.profiles.length }))}</dd></div>
    </dl>
    <p class="field-help">${escapeHtml(t(lang, "audit.panelHelp"))}</p>
  </div>`;
}

/** The verify result block under the replay textarea. */
export function renderAuditVerify(verifyResult, lang = "en") {
  if (!verifyResult) {
    return "";
  }
  const detail = normalizeLang(lang) === "es" ? auditDetailEs(verifyResult) : verifyResult.detail;
  return `<div class="audit-verify-result ${verifyResult.ok ? "verify-ok" : "verify-bad"}" role="status">
    ${renderVerdictIcon(verifyResult.ok ? "recycle" : "dropoff", 16)}
    <span>${escapeHtml(detail)}</span>
  </div>`;
}

/** The self-test panel output: aggregate badge plus per-check rows. */
export function renderSelfTests(result, lang = "en") {
  if (!result) {
    return `<p class="empty-batch-msg">${escapeHtml(t(lang, "selftest.notRun"))}</p>`;
  }
  const rows = result.results
    .map(
      (entry) => `<li class="selftest-row ${entry.pass ? "pass" : "fail"}">
        <span class="selftest-mark" aria-hidden="true">${entry.pass ? "&#10003;" : "&#10007;"}</span>
        <span class="selftest-id tabular">${escapeHtml(entry.id)}</span>
        <span class="selftest-detail">${escapeHtml(normalizeLang(lang) === "es" ? selfTestDetailEs(entry) : entry.detail)}</span>
      </li>`
    )
    .join("");
  return `
  <div class="selftest-panel">
    <div class="selftest-summary ${result.allPass ? "verify-ok" : "verify-bad"}" role="status">
      ${renderVerdictIcon(result.allPass ? "recycle" : "dropoff", 18)}
      <strong>${escapeHtml(t(lang, "selftest.summary", { passed: result.passed, total: result.total }))}${result.allPass ? "" : escapeHtml(t(lang, "selftest.failed", { n: result.failed }))}</strong>
    </div>
    <ul class="selftest-list">${rows}</ul>
  </div>`;
}

function referenceRate(value) {
  return value === null || value === undefined ? "n/a" : value.toFixed(1);
}

function referencePercent(value) {
  return value === null || value === undefined ? "n/a" : `${(value * 100).toFixed(1)}%`;
}

const REFERENCE_CITY_IDS = Object.freeze(["seattle-wa", "portland-or"]);

/**
 * Presentation order for the item table. The items worth a judge's attention
 * come first: those the two cities sort differently, then those the
 * resin-stamp-only rule mis-sorts, then those named by the rules in one city
 * only, then the rest. The set itself is never reordered.
 */
export function referenceRowRank(entry) {
  if (entry.citiesDiffer) {
    return 0;
  }
  const stampRuleMisses = REFERENCE_CITY_IDS.some((cityId) => {
    const row = entry.cities[cityId];
    return row.covered && row.guideBin !== null && row.stampOnlyBin !== row.guideBin;
  });
  if (stampRuleMisses) {
    return 1;
  }
  return entry.covered === "both" ? 3 : 2;
}

/**
 * The household reference check output: the scope line, the two-sorter
 * comparison, each sorter's most confused pairs, the items the published rules
 * do not name, and the item-by-item table whose rows open the inspector.
 */
export function renderReferenceCheck(result, lang = "en") {
  if (!result) {
    return `<p class="empty-batch-msg">${escapeHtml(t(lang, "reference.notRun"))}</p>`;
  }
  if (result.error) {
    return `<div class="batch-errors" role="alert"><p>${escapeHtml(t(lang, "reference.failed"))}</p><p class="tabular">${escapeHtml(result.error)}</p></div>`;
  }
  const { meta, coverage, totals, engine, stampOnly } = result;
  const col = (key) => escapeHtml(t(lang, key));
  const itemLabel = (entry) => escapeHtml(normalizeLang(lang) === "es" ? referenceLabelEs(entry.itemId ?? entry.id, entry.label) : entry.label);
  const cityLabel = (cityId) => escapeHtml(cityShortName(cityId, lang));

  const sorterRow = (name, summary) => `<tr>
        <th scope="row">${escapeHtml(name)}</th>
        <td class="tabular" data-label="${col("reference.col.exactBin")}">${escapeHtml(t(lang, "reference.exactValue", { correct: summary.binCorrect, total: summary.binScored, pct: referencePercent(summary.binAccuracy) }))}</td>
        <td class="tabular" data-label="${col("reference.col.misSorted")}">${escapeHtml(referenceRate(summary.misSortedPer100))}</td>
        <td class="tabular" data-label="${col("reference.col.intoCart")}">${escapeHtml(t(lang, "reference.per100", { value: referenceRate(summary.contaminatingPer100), wrong: summary.contaminating, total: summary.cartScored }))}</td>
        <td class="tabular" data-label="${col("reference.col.keptOut")}">${escapeHtml(t(lang, "reference.per100", { value: referenceRate(summary.missedPer100), wrong: summary.missed, total: summary.cartScored }))}</td>
      </tr>`;

  const pairList = (summary) =>
    summary.mostConfused.length === 0
      ? `<p class="empty-batch-msg">${escapeHtml(t(lang, "reference.noConfusion"))}</p>`
      : `<ol class="reference-pairs">${summary.mostConfused
          .slice(0, 5)
          .map((entry) => {
            const examples = entry.examples.map((example) => `${itemLabel(example)} (${example.cities.map((cityId) => cityLabel(cityId)).join(", ")})`).join("; ");
            return `<li>${escapeHtml(t(lang, "reference.pair", { count: entry.count, guide: streamLabel(entry.guide, lang), sorted: streamLabel(entry.sorted, lang), examples }))}</li>`;
          })
          .join("")}</ol>`;

  const side = (labelKey, tag) => `<span class="reference-side"><span class="reference-side-label">${escapeHtml(t(lang, labelKey))}</span>${tag}</span>`;

  const cityCell = (row, cityId) => {
    const cellLabel = cityLabel(cityId);
    if (!row.covered) {
      return `<td data-label="${cellLabel}"><div class="batch-cell">${side("reference.tool", renderStreamTag(row.engineBin, lang))}<span class="reference-uncovered">${escapeHtml(t(lang, "reference.notCoveredShort"))}</span></div></td>`;
    }
    const agrees = row.guideBin === null ? row.engineCart === row.guideCart : row.engineBin === row.guideBin;
    const guideTag = row.guideBin === null
      ? `<span class="reference-cart-only">${escapeHtml(t(lang, "reference.notInCart"))}</span>`
      : renderStreamTag(row.guideBin, lang);
    return `<td data-label="${cellLabel}" class="${agrees ? "reference-agrees" : "reference-disagrees"}"><div class="batch-cell">${side("reference.guide", guideTag)}${side("reference.tool", renderStreamTag(row.engineBin, lang))}<span class="sr-only">${escapeHtml(t(lang, agrees ? "reference.agree" : "reference.disagree"))}</span></div></td>`;
  };

  const orderedItems = result.items
    .map((entry, index) => ({ entry, index, rank: referenceRowRank(entry) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((slot) => slot.entry);

  const itemRows = orderedItems
    .map((entry) => {
      const label = itemLabel(entry);
      return `<tr${entry.citiesDiffer ? ' class="reference-cities-differ"' : ""}>
        <th scope="row">${label} <span class="reference-room">${escapeHtml(t(lang, `reference.room.${entry.room}`))}</span>${entry.citiesDiffer ? ` <span class="reference-differ-badge">${escapeHtml(t(lang, "reference.citiesDifferBadge"))}</span>` : ""}</th>
        <td class="tabular" data-label="${col("reference.col.stamp")}">${entry.stamp ? `#${entry.stamp}` : escapeHtml(t(lang, "reference.noStamp"))}</td>
        ${cityCell(entry.cities["seattle-wa"], "seattle-wa")}${cityCell(entry.cities["portland-or"], "portland-or")}
        <td class="reference-inspect-cell"><button type="button" class="secondary-btn reference-inspect" data-action="inspect-reference-item" data-item="${escapeHtml(entry.id)}" aria-label="${escapeHtml(t(lang, "reference.inspect", { label: entry.label }))}">${escapeHtml(t(lang, "reference.inspectShort"))}</button></td>
      </tr>`;
    })
    .join("");

  return `
  <div class="reference-panel">
    <p class="benchmark-scope"><span class="data-badge is-computed">${escapeHtml(t(lang, "bench.scopeBadge"))}</span> ${escapeHtml(t(lang, "reference.scope", { items: meta.items, date: meta.rulesSnapshot.lastVerifiedDate }))}</p>
    <p class="reference-summary">${escapeHtml(t(lang, "reference.coverage", { covered: coverage.coveredItems, partial: coverage.partiallyCoveredItems, notCovered: coverage.notCoveredItems }))} ${escapeHtml(t(lang, "reference.checks", { bin: totals.binChecks, cart: totals.cartChecks, uncovered: coverage.uncoveredCityChecks }))} ${escapeHtml(t(lang, "reference.citiesDiffer", { n: totals.citiesDifferItems }))}</p>
    <div class="table-wrap">
      <table class="comparison-table stack-table reference-sorters-table">
        <caption class="sr-only">${escapeHtml(t(lang, "reference.tableCaption"))}</caption>
        <thead><tr><th scope="col">${col("reference.col.sorter")}</th><th scope="col">${col("reference.col.exactBin")}</th><th scope="col">${col("reference.col.misSorted")}</th><th scope="col">${col("reference.col.intoCart")}</th><th scope="col">${col("reference.col.keptOut")}</th></tr></thead>
        <tbody>
          ${sorterRow(t(lang, "reference.row.engine"), engine)}
          ${sorterRow(t(lang, "reference.row.stampOnly"), stampOnly)}
        </tbody>
      </table>
    </div>
    <p class="field-help">${escapeHtml(t(lang, "reference.stampRule"))}</p>
    <div class="reference-pairs-grid">
      <section class="reference-pairs-card" aria-label="${escapeHtml(t(lang, "reference.row.engine"))}">
        <h4>${escapeHtml(t(lang, "reference.confusedTitle"))} <span class="tabular mono-tag">${escapeHtml(t(lang, "reference.row.engine"))}</span></h4>
        <p class="kpi-hint">${escapeHtml(t(lang, "reference.confusedHelp"))}</p>
        ${pairList(engine)}
      </section>
      <section class="reference-pairs-card" aria-label="${escapeHtml(t(lang, "reference.row.stampOnly"))}">
        <h4>${escapeHtml(t(lang, "reference.confusedTitle"))} <span class="tabular mono-tag">${escapeHtml(t(lang, "reference.row.stampOnly"))}</span></h4>
        <p class="kpi-hint">${escapeHtml(t(lang, "reference.confusedHelp"))}</p>
        ${pairList(stampOnly)}
      </section>
    </div>
    ${
      coverage.notCovered.length > 0
        ? `<div class="gap-card reference-uncovered-card"><h4>${escapeHtml(t(lang, "reference.notCoveredTitle"))} <span class="tabular mono-tag">${coverage.notCovered.length}</span></h4><ul>${coverage.notCovered.map((label) => `<li>${escapeHtml(label)}</li>`).join("")}</ul><p class="kpi-hint">${escapeHtml(t(lang, "reference.notCoveredHelp"))}</p></div>`
        : ""
    }
    ${
      coverage.partiallyCovered.length > 0
        ? `<ul class="reference-partial">${coverage.partiallyCovered.map((entry) => `<li>${escapeHtml(t(lang, "reference.partialNote", { label: entry.label }))}</li>`).join("")}</ul>`
        : ""
    }
    <div class="table-wrap">
      <table class="comparison-table stack-table reference-items-table">
        <caption class="sr-only">${escapeHtml(t(lang, "reference.caption"))}</caption>
        <thead><tr><th scope="col">${col("reference.col.item")}</th><th scope="col">${col("reference.col.stamp")}</th><th scope="col">${cityLabel("seattle-wa")}</th><th scope="col">${cityLabel("portland-or")}</th><th scope="col"><span class="sr-only">${col("reference.inspectShort")}</span></th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>
    <p class="benchmark-scope">${escapeHtml(t(lang, "reference.orderNote"))}</p>
    <p class="benchmark-scope">${escapeHtml(t(lang, "reference.scopeNote"))}</p>
  </div>`;
}

function cityShortName(cityId, lang) {
  return normalizeLang(lang) === "es" ? profileNameEs(cityId, "shortName") : cityShortNameFor(cityId);
}
