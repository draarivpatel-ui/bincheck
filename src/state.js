/**
 * BinCheck UI state: pure reducer, view-model selector, and keyboard shortcut map.
 * No DOM access. Every transition is unit tested.
 */

import {
  RESIN_CODE_METADATA,
  lookupProductByBarcode,
  validateBarcodeCheckDigit,
  evaluateItemDisposal,
  compareJurisdictions,
  scoreCartBatch
} from "../js/bincheck-engine.js";
import {
  CITY_MODES,
  VALID_CONDITIONS,
  MATERIAL_IDS,
  assessEvidence,
  encodeShareHash,
  inspectionBlocker
} from "../js/bincheck-validate.js";
import { runBatchFromCsv, runBatchFromBytes, SAMPLE_BATCH_CSV } from "../js/bincheck-batch.js";
import {
  normalizeProfileId,
  normalizeBasketId,
  compareProfiles,
  WORKBENCH_PRESETS
} from "../js/bincheck-municipal.js";
import { normalizeCascadeId, clampCascadeCount, runCascadeLab } from "../js/bincheck-cascade.js";
import {
  t,
  normalizeLang,
  SUPPORTED_LANGS,
  barcodeReasonEs,
  parseErrorMessageEs,
  tierLabelEs,
  confidenceLabelEs,
  localizeEvaluation,
  localizeComparison,
  localizeAssessment,
  localizeCartSummary,
  localizeDiff,
  localizeCascadeLab,
  PRESETS_ES,
  referenceLabelEs
} from "../js/bincheck-i18n.js";
import { HOUSEHOLD_REFERENCE_ITEMS } from "../js/bincheck-reference-set.js";

export const MAX_CART_ITEMS = 50;

/**
 * The three opening-screen practice rounds. Each names a reference-set item
 * and the city the question asks about. The correct answer is never typed
 * here: it is read from state.referenceResult.items by id and city, using
 * guideBin, so a drifted snapshot hides the practice block instead of
 * teaching a wrong answer. Distractors are the other plausible streams.
 */
export const PRACTICE_ROUNDS = Object.freeze([
  Object.freeze({
    itemId: "glass-salsa-jar",
    city: "portland-or",
    questionKey: "practice.jar",
    whyKey: "practice.whyJar",
    choices: Object.freeze(["GLASS_BIN", "RECYCLE_CART", "TRASH_CART"])
  }),
  Object.freeze({
    itemId: "ldpe-grocery-bag",
    city: "seattle-wa",
    questionKey: "practice.film",
    whyKey: "practice.whyFilm",
    choices: Object.freeze(["TRASH_CART", "RECYCLE_CART", "SPECIAL_DROPOFF"])
  }),
  Object.freeze({
    itemId: "battery-phone-lithium",
    city: "seattle-wa",
    questionKey: "practice.battery",
    whyKey: "practice.whyBattery",
    choices: Object.freeze(["SPECIAL_DROPOFF", "RECYCLE_CART", "TRASH_CART"])
  })
]);

export const SHORTCUTS = Object.freeze([
  Object.freeze({ key: "/", id: "focus-barcode", description: "Focus the barcode field" }),
  Object.freeze({ key: "s", id: "city-seattle-wa", description: "Show Seattle rules" }),
  Object.freeze({ key: "o", id: "city-portland-or", description: "Show Portland rules" }),
  Object.freeze({ key: "c", id: "city-compare", description: "Compare both cities side by side" }),
  Object.freeze({ key: "a", id: "add-to-cart", description: "Add the current item to the virtual cart" }),
  Object.freeze({ key: "b", id: "goto-batch", description: "Jump to batch CSV inspection" }),
  Object.freeze({ key: "r", id: "run-benchmark", description: "Run the calibration benchmark" }),
  Object.freeze({ key: "d", id: "download-report", description: "Download the inspection report as JSON" }),
  Object.freeze({ key: "p", id: "print-report", description: "Print the inspection report" }),
  Object.freeze({ key: "l", id: "language", description: "Switch between English and Spanish" }),
  Object.freeze({ key: "?", id: "open-help", description: "Show this shortcut list" }),
  Object.freeze({ key: "Escape", id: "close-help", description: "Close the shortcut list" })
]);

export function createInitialState(overrides = {}) {
  return {
    cityMode: "seattle-wa",
    barcode: "041220576463",
    draftBarcode: null,
    materialId: "resin-1-pet",
    resinCode: 1,
    condition: "clean",
    batchItems: [
      { barcode: "041220576463", materialId: "resin-1-pet", condition: "clean" },
      { barcode: "049000006346", materialId: "aluminum-steel-can", condition: "clean" },
      { barcode: "041220794386", materialId: "glass-jar-bottle", condition: "clean" }
    ],
    csvText: "",
    batchResult: null,
    benchmarkResult: null,
    municipalProfileA: "seattle-wa",
    municipalProfileB: "dual-stream-glass-out",
    municipalBasket: "tricky-household",
    cascadeCounts: {},
    workbenchPreset: null,
    selfTestResult: null,
    referenceResult: null,
    auditInput: "",
    auditResult: null,
    singleKeyShortcuts: true,
    language: "en",
    notice: "",
    practiceRound: 0,
    practiceSelected: null,
    practiceAnswers: [],
    ...overrides
  };
}

function resinFromMaterial(materialId) {
  const match = String(materialId).match(/^resin-(\d)/);
  return match ? Number(match[1]) : null;
}

/** Pure reducer. Unknown or invalid actions return the same state object. */
export function reduce(state, action) {
  if (!action || typeof action.type !== "string") {
    return state;
  }
  const lang = state.language === "es" ? "es" : "en";
  const reasonText = (validation) => (lang === "es" ? barcodeReasonEs(validation) : validation.reason);
  switch (action.type) {
    case "SET_LANGUAGE": {
      const language = normalizeLang(action.language);
      if (language === state.language) {
        return state;
      }
      return {
        ...state,
        language,
        notice: t(language, "notice.languageSet")
      };
    }
    case "SET_CITY_MODE": {
      if (!CITY_MODES.includes(action.mode)) {
        return state;
      }
      return { ...state, cityMode: action.mode, notice: "" };
    }
    case "TYPE_BARCODE": {
      return { ...state, draftBarcode: String(action.raw ?? "").slice(0, 40) };
    }
    case "COMMIT_BARCODE": {
      const barcode = String(action.raw ?? "").trim().slice(0, 40);
      const next = { ...state, barcode, draftBarcode: null, notice: "" };
      const lookup = lookupProductByBarcode(barcode);
      if (lookup.found && lookup.product) {
        next.materialId = lookup.product.materialId;
        next.resinCode = lookup.product.resinCode;
        next.notice = t(lang, "notice.matchedProduct", { name: lookup.product.productName });
      } else if (barcode === "") {
        next.notice = t(lang, "notice.barcodeCleared");
      } else {
        // A nonempty code that is invalid or absent from the catalog must never
        // inherit the previous item's material, resin or condition: that stale
        // pair is what made a battery scan recommend the recycling cart.
        next.materialId = "";
        next.resinCode = null;
        next.condition = "clean";
        if (!lookup.validation.valid) {
          next.notice = t(lang, "notice.barcodeRejected", { reason: reasonText(lookup.validation) });
        } else {
          next.notice = t(lang, "notice.barcodeNotInCatalog");
        }
      }
      return next;
    }
    case "SELECT_RESIN": {
      const code = Number(action.code);
      if (!Object.hasOwn(RESIN_CODE_METADATA, code)) {
        return state;
      }
      const meta = RESIN_CODE_METADATA[code];
      return {
        ...state,
        barcode: "",
        draftBarcode: null,
        resinCode: code,
        materialId: meta.defaultMaterialId,
        notice: t(lang, "notice.resinSelected", { code })
      };
    }
    case "SELECT_MATERIAL": {
      if (!MATERIAL_IDS.includes(action.materialId)) {
        return state;
      }
      return {
        ...state,
        barcode: "",
        draftBarcode: null,
        materialId: action.materialId,
        resinCode: resinFromMaterial(action.materialId),
        notice: ""
      };
    }
    case "SET_CONDITION": {
      if (!VALID_CONDITIONS.includes(action.condition)) {
        return state;
      }
      return { ...state, condition: action.condition, notice: "" };
    }
    case "PICK_SEARCH_RESULT": {
      // One atomic pick from the search list: replace every item field
      // together, keep city and language, and clear any pending
      // identification prompt. `hit` is { kind, value, query } where query is
      // the fresh normalized query the search returned for this hit.
      const hit = action.hit;
      if (!hit || typeof hit !== "object" || !hit.query || typeof hit.query !== "object") {
        return state;
      }
      const query = hit.query;
      const next = { ...state, draftBarcode: null, notice: "" };
      if (hit.kind === "barcode" && typeof query.barcode === "string" && query.barcode !== "") {
        const lookup = lookupProductByBarcode(query.barcode);
        if (lookup.found && lookup.product) {
          next.barcode = query.barcode;
          next.materialId = lookup.product.materialId;
          next.resinCode = lookup.product.resinCode;
        } else {
          return state;
        }
      } else if (hit.kind === "material" && MATERIAL_IDS.includes(query.materialId)) {
        next.barcode = "";
        next.materialId = query.materialId;
        next.resinCode = resinFromMaterial(query.materialId);
      } else {
        return state;
      }
      if (VALID_CONDITIONS.includes(query.condition)) {
        next.condition = query.condition;
      }
      if (Number.isInteger(query.resinCode) && Object.hasOwn(RESIN_CODE_METADATA, query.resinCode)) {
        next.resinCode = query.resinCode;
      }
      return next;
    }
    case "APPLY_DEMO": {
      const scenario = action.scenario;
      if (!scenario || !MATERIAL_IDS.includes(scenario.materialId)) {
        return state;
      }
      return {
        ...state,
        barcode: scenario.barcode || "",
        draftBarcode: null,
        materialId: scenario.materialId,
        resinCode: scenario.resinCode ?? null,
        condition: VALID_CONDITIONS.includes(scenario.condition) ? scenario.condition : "clean",
        cityMode: scenario.forceMode && CITY_MODES.includes(scenario.forceMode) ? scenario.forceMode : state.cityMode,
        notice: t(lang, "notice.scenarioLoaded")
      };
    }
    case "ADD_TO_CART": {
      if (state.batchItems.length >= MAX_CART_ITEMS) {
        return { ...state, notice: t(lang, "notice.cartFull", { n: MAX_CART_ITEMS }) };
      }
      return {
        ...state,
        batchItems: [
          ...state.batchItems,
          {
            barcode: state.barcode,
            materialId: state.materialId,
            resinCode: state.resinCode,
            condition: state.condition
          }
        ],
        notice: t(lang, "notice.itemAdded", { n: state.batchItems.length + 1 })
      };
    }
    case "REMOVE_FROM_CART": {
      const index = Number(action.index);
      if (!Number.isInteger(index) || index < 0 || index >= state.batchItems.length) {
        return state;
      }
      return {
        ...state,
        batchItems: state.batchItems.filter((_, position) => position !== index),
        notice: t(lang, "notice.itemRemoved")
      };
    }
    case "CLEAR_CART": {
      return { ...state, batchItems: [], notice: t(lang, "notice.cartEmptied") };
    }
    case "HYDRATE": {
      const patch = action.patch || {};
      const next = { ...state };
      const hasBarcode = typeof patch.barcode === "string";
      const hasMaterial = MATERIAL_IDS.includes(patch.materialId);
      if (SUPPORTED_LANGS.includes(patch.language)) next.language = normalizeLang(patch.language);
      if (CITY_MODES.includes(patch.cityMode)) next.cityMode = patch.cityMode;
      if (hasBarcode) next.barcode = patch.barcode;
      if (hasMaterial) {
        next.materialId = patch.materialId;
        next.resinCode = resinFromMaterial(patch.materialId);
        if (!hasBarcode) next.barcode = "";
      }
      if (VALID_CONDITIONS.includes(patch.condition)) next.condition = patch.condition;
      if (typeof patch.workbenchPreset === "string" && Object.hasOwn(WORKBENCH_PRESETS, patch.workbenchPreset)) {
        const presetPatch = WORKBENCH_PRESETS[patch.workbenchPreset].patch;
        next.workbenchPreset = patch.workbenchPreset;
        if (normalizeProfileId(presetPatch.profileA)) next.municipalProfileA = presetPatch.profileA;
        if (normalizeProfileId(presetPatch.profileB)) next.municipalProfileB = presetPatch.profileB;
        if (normalizeBasketId(presetPatch.basketId)) next.municipalBasket = presetPatch.basketId;
        if (presetPatch.cascadeCounts && typeof presetPatch.cascadeCounts === "object") {
          next.cascadeCounts = { ...presetPatch.cascadeCounts };
        }
      }
      if (normalizeProfileId(patch.municipalProfileA)) {
        next.municipalProfileA = patch.municipalProfileA;
        next.workbenchPreset = null;
      }
      if (normalizeProfileId(patch.municipalProfileB)) {
        next.municipalProfileB = patch.municipalProfileB;
        next.workbenchPreset = null;
      }
      if (normalizeBasketId(patch.municipalBasket)) {
        next.municipalBasket = patch.municipalBasket;
        next.workbenchPreset = null;
      }
      if (patch.cascadeCounts && typeof patch.cascadeCounts === "object") {
        const counts = {};
        for (const [id, value] of Object.entries(patch.cascadeCounts)) {
          if (normalizeCascadeId(id)) {
            counts[id] = clampCascadeCount(value);
          }
        }
        next.cascadeCounts = counts;
        next.workbenchPreset = null;
      }
      let barcodeClearedIdentity = false;
      if (hasBarcode && patch.barcode !== "") {
        const lookup = lookupProductByBarcode(patch.barcode);
        if (lookup.found && lookup.product) {
          // A catalog hit adopts its own identifiers unless the link explicitly
          // named a conflicting material, which stays visible as a conflict.
          if (!hasMaterial) {
            next.materialId = lookup.product.materialId;
            next.resinCode = lookup.product.resinCode;
          }
        } else {
          // An unmatched or invalid nonempty code in an old link must not keep
          // the stale material, resin or condition the previous UI wrote next
          // to it. Clear them so the resident confirms the item afresh.
          next.materialId = "";
          next.resinCode = null;
          next.condition = "clean";
          barcodeClearedIdentity = true;
        }
      }
      // A resin code riding along with a barcode that cleared the item identity
      // must not resurrect a material pairing: the link is blocked until the
      // resident picks a material, exactly like a bare unmatched barcode.
      if (!barcodeClearedIdentity && Number.isInteger(patch.resinCode) && Object.hasOwn(RESIN_CODE_METADATA, patch.resinCode)) {
        next.resinCode = patch.resinCode;
        if (!hasMaterial && (!hasBarcode || patch.barcode === "")) {
          next.barcode = "";
          next.materialId = RESIN_CODE_METADATA[patch.resinCode].defaultMaterialId;
        }
      }
      next.draftBarcode = null;
      return next;
    }
    case "SET_CSV_TEXT": {
      return { ...state, csvText: String(action.text ?? "") };
    }
    case "LOAD_SAMPLE_CSV": {
      return { ...state, csvText: SAMPLE_BATCH_CSV, batchResult: null, notice: t(lang, "notice.sampleLoaded") };
    }
    case "RUN_BATCH": {
      const result = runBatchFromCsv(state.csvText);
      const blocking = result.rows.length === 0 && result.parse.errors.length > 0;
      return {
        ...state,
        batchResult: result,
        notice: blocking
          ? (lang === "es" ? parseErrorMessageEs(result.parse.errors[0]) : result.parse.errors[0].message)
          : t(lang, "notice.batchDone", { rows: result.totals.rows, evaluated: result.totals.evaluated, errors: result.totals.errors })
      };
    }
    case "RUN_BATCH_FILE": {
      const result = runBatchFromBytes(action.bytes);
      const blocking = result.rows.length === 0 && result.parse.errors.length > 0;
      const decodedNote =
        !blocking && result.parse.encoding && result.parse.encoding !== "utf-8"
          ? t(lang, "notice.decodedNote", { enc: result.parse.encoding.toUpperCase() })
          : "";
      return {
        ...state,
        csvText: typeof result.decodedText === "string" ? result.decodedText : state.csvText,
        batchResult: result,
        notice: blocking
          ? (lang === "es" ? parseErrorMessageEs(result.parse.errors[0]) : result.parse.errors[0].message)
          : t(lang, "notice.batchDone", { rows: result.totals.rows, evaluated: result.totals.evaluated, errors: result.totals.errors }) + decodedNote
      };
    }
    case "CLEAR_BATCH": {
      return { ...state, csvText: "", batchResult: null, notice: t(lang, "notice.batchCleared") };
    }
    case "SET_BENCHMARK": {
      if (!action.result || !action.result.cart) {
        return state;
      }
      return {
        ...state,
        benchmarkResult: action.result,
        notice: t(lang, "notice.benchmarkDone", { failures: action.result.failures.length, evaluations: action.result.meta.scoredEvaluations })
      };
    }
    case "SET_MUNICIPAL_PROFILE": {
      const id = normalizeProfileId(action.profileId);
      const slot = action.slot === "B" ? "municipalProfileB" : action.slot === "A" ? "municipalProfileA" : null;
      if (!id || !slot) {
        return state;
      }
      return { ...state, [slot]: id, workbenchPreset: null, notice: "" };
    }
    case "SET_MUNICIPAL_BASKET": {
      const id = normalizeBasketId(action.basketId);
      if (!id) {
        return state;
      }
      return { ...state, municipalBasket: id, workbenchPreset: null, notice: "" };
    }
    case "SET_CASCADE_COUNT": {
      const id = normalizeCascadeId(action.scenarioId);
      if (!id) {
        return state;
      }
      const count = clampCascadeCount(action.count);
      if (count === 0 && !(id in state.cascadeCounts)) {
        return state;
      }
      if (count === state.cascadeCounts[id]) {
        return state;
      }
      const nextCounts = { ...state.cascadeCounts };
      if (count > 0) {
        nextCounts[id] = count;
      } else {
        delete nextCounts[id];
      }
      return { ...state, cascadeCounts: nextCounts, workbenchPreset: null };
    }
    case "RESET_CASCADE": {
      if (Object.keys(state.cascadeCounts).length === 0 && !state.workbenchPreset) {
        return state;
      }
      return { ...state, cascadeCounts: {}, workbenchPreset: null, notice: t(lang, "notice.cascadeReset") };
    }
    case "APPLY_WORKBENCH_PRESET": {
      const preset = WORKBENCH_PRESETS[action.presetId];
      if (!preset) {
        return state;
      }
      const patch = preset.patch;
      return {
        ...state,
        workbenchPreset: preset.id,
        municipalProfileA: normalizeProfileId(patch.profileA) || state.municipalProfileA,
        municipalProfileB: normalizeProfileId(patch.profileB) || state.municipalProfileB,
        municipalBasket: normalizeBasketId(patch.basketId) || state.municipalBasket,
        cascadeCounts: patch.cascadeCounts ? { ...patch.cascadeCounts } : state.cascadeCounts,
        notice: t(lang, "notice.presetLoaded", { name: lang === "es" && PRESETS_ES[preset.id] ? PRESETS_ES[preset.id].label : preset.name })
      };
    }
    case "SET_SELFTEST_RESULT": {
      if (!action.result || !Array.isArray(action.result.results)) {
        return state;
      }
      return {
        ...state,
        selfTestResult: action.result,
        notice: action.result.allPass
          ? t(lang, "notice.selftestPass", { passed: action.result.passed, total: action.result.total })
          : t(lang, "notice.selftestFail", { failed: action.result.failed, total: action.result.total })
      };
    }
    case "SET_REFERENCE_RESULT": {
      if (!action.result || typeof action.result !== "object") {
        return state;
      }
      if (action.silent) {
        return { ...state, referenceResult: action.result };
      }
      if (action.result.error) {
        return { ...state, referenceResult: action.result, notice: t(lang, "notice.referenceFailed") };
      }
      return {
        ...state,
        referenceResult: action.result,
        notice: t(lang, "notice.referenceDone", { failures: action.result.failures.length, checks: action.result.totals.cartChecks })
      };
    }
    case "INSPECT_REFERENCE_ITEM": {
      const referenceItem = HOUSEHOLD_REFERENCE_ITEMS.find((entry) => entry.id === action.itemId);
      if (!referenceItem) {
        return state;
      }
      const label = lang === "es" ? referenceLabelEs(referenceItem.id, referenceItem.label) : referenceItem.label;
      return {
        ...state,
        barcode: "",
        draftBarcode: null,
        materialId: referenceItem.query.materialId,
        resinCode: referenceItem.query.resinCode ?? null,
        condition: referenceItem.query.condition,
        cityMode: "compare",
        notice: t(lang, "notice.referenceLoaded", { label })
      };
    }
    case "SET_AUDIT_INPUT": {
      return { ...state, auditInput: String(action.text ?? "").slice(0, 262144) };
    }
    case "SET_AUDIT_RESULT": {
      if (!action.result || typeof action.result.ok !== "boolean") {
        return state;
      }
      return {
        ...state,
        auditResult: action.result,
        notice: action.result.ok ? t(lang, "notice.auditOk") : t(lang, "notice.auditFail")
      };
    }
    case "SET_SINGLE_KEY_SHORTCUTS": {
      const enabled = action.enabled !== false;
      if (enabled === state.singleKeyShortcuts) {
        return state;
      }
      return {
        ...state,
        singleKeyShortcuts: enabled,
        notice: enabled
          ? t(lang, "notice.singleKeyOn")
          : t(lang, "notice.singleKeyOff")
      };
    }
    case "SET_NOTICE": {
      return { ...state, notice: String(action.text ?? "").slice(0, 400) };
    }
    case "PRACTICE_ANSWER": {
      // Record a guess for the current round. Rejects unknown streams,
      // duplicate answers and guesses past the last round. No score, no
      // storage, no URL change: the round is transient session state only.
      // The raw answer is appended to practiceAnswers; correctness is derived
      // later by selectPracticeScore so the reducer never hard-codes an answer.
      const round = PRACTICE_ROUNDS[state.practiceRound];
      if (!round) return state;
      if (!round.choices.includes(action.stream)) return state;
      if (state.practiceSelected !== null) return state;
      return {
        ...state,
        practiceSelected: action.stream,
        practiceAnswers: [...state.practiceAnswers, { roundIndex: state.practiceRound, stream: action.stream }],
        notice: ""
      };
    }
    case "PRACTICE_NEXT": {
      if (state.practiceSelected === null) return state;
      const nextRound = state.practiceRound + 1;
      if (nextRound >= PRACTICE_ROUNDS.length) {
        return { ...state, practiceRound: PRACTICE_ROUNDS.length, practiceSelected: null, notice: "" };
      }
      return { ...state, practiceRound: nextRound, practiceSelected: null, notice: "" };
    }
    case "PRACTICE_RESET": {
      if (state.practiceRound === 0 && state.practiceSelected === null && state.practiceAnswers.length === 0) return state;
      return { ...state, practiceRound: 0, practiceSelected: null, practiceAnswers: [], notice: "" };
    }
    case "CLEAR_NOTICE": {
      return state.notice === "" ? state : { ...state, notice: "" };
    }
    default:
      return state;
  }
}

function buildBarcodeStatus(raw, lang = "en") {
  const text = String(raw ?? "");
  if (text.trim() === "") {
    return {
      tone: "idle",
      invalid: false,
      text: t(lang, "barcode.statusIdle")
    };
  }
  const lookup = lookupProductByBarcode(text);
  const reason = lang === "es" ? barcodeReasonEs(lookup.validation) : lookup.validation.reason;
  if (!lookup.validation.valid) {
    return { tone: "invalid", invalid: true, text: reason };
  }
  if (lookup.found) {
    return {
      tone: "valid",
      invalid: false,
      text: `${reason} ${t(lang, "barcode.statusMatched", { name: lookup.product.productName, pack: lookup.product.packagingSummary })}`
    };
  }
  return {
    tone: "valid",
    invalid: false,
    text: `${reason} ${t(lang, "barcode.statusUnmatched")}`
  };
}

/** Derives everything the renderers need from state. Pure. */
export function selectViewModel(state) {
  const lang = state.language === "es" ? "es" : "en";
  const query = {
    barcode: state.barcode,
    materialId: state.materialId,
    resinCode: state.resinCode,
    condition: state.condition
  };
  const activeCity = state.cityMode === "portland-or" ? "portland-or" : "seattle-wa";
  const rawAssessment = assessEvidence(query);
  const blocker = inspectionBlocker(rawAssessment);
  const rawComparison = blocker ? null : compareJurisdictions(query);
  const rawEvaluation = blocker || state.cityMode === "compare" ? null : evaluateItemDisposal({ ...query, city: activeCity });
  const statusSource = state.draftBarcode !== null ? state.draftBarcode : state.barcode;
  const rawCart = scoreCartBatch(state.batchItems, activeCity);
  const rawDiff = compareProfiles(state.municipalProfileA, state.municipalProfileB, state.municipalBasket);
  const rawCascade = runCascadeLab(state.cascadeCounts, { city: activeCity });
  const es = lang === "es";
  const assessment = es ? localizeAssessment(rawAssessment, lang) : rawAssessment;
  const comparison = rawComparison ? (es ? localizeComparison(rawComparison, lang) : rawComparison) : null;
  const evaluation = rawEvaluation ? (es ? localizeEvaluation(rawEvaluation, lang) : rawEvaluation) : null;
  const cartSummary = es ? localizeCartSummary(rawCart, lang) : rawCart;
  const workbench = {
    diff: es ? localizeDiff(rawDiff, lang) : rawDiff,
    cascade: es ? localizeCascadeLab(rawCascade, lang) : rawCascade,
    preset: state.workbenchPreset
  };
  const shown = evaluation || (comparison ? comparison.seattle : null);
  const liveSummary = blocker
    ? t(lang, `identify.${blocker.kind}`)
    : state.cityMode === "compare"
      ? t(lang, "live.compare", {
          item: comparison.itemTitle,
          rel: t(lang, comparison.sameStream ? "live.compare.same" : "live.compare.diff"),
          sea: comparison.seattle.badgeLabel,
          pdx: comparison.portland.badgeLabel
        })
      : t(lang, "live.single", {
          item: shown.itemTitle,
          city: shown.shortCityName,
          badge: shown.badgeLabel,
          risk: shown.contaminationRiskScore,
          tier: es ? tierLabelEs(shown.contaminationTier) : shown.contaminationTier,
          confidence: es ? confidenceLabelEs(assessment.confidence).toLowerCase() : assessment.confidence.toLowerCase()
        });

  return {
    query,
    activeCity,
    language: lang,
    assessment,
    comparison,
    evaluation,
    identificationBlock: blocker,
    barcodeStatus: buildBarcodeStatus(statusSource, lang),
    barcodeCheck: statusSource && String(statusSource).trim() !== "" ? validateBarcodeCheckDigit(statusSource) : null,
    cartSummary,
    workbench,
    liveSummary,
    shareHash: encodeShareHash(state)
  };
}

/**
 * Derives the opening-screen practice block from state. Returns null when the
 * practice should be hidden: the reference check failed, the current round's
 * item has no exact guideBin answer in the asked city, or the engine disagrees
 * with the saved rule. The correct answer is read from referenceResult, never
 * from a typed key.
 */
export function selectPracticeView(state) {
  const reference = state.referenceResult;
  if (!reference || reference.error || !Array.isArray(reference.items)) return null;
  const round = PRACTICE_ROUNDS[state.practiceRound];
  if (!round) {
    // All rounds complete: show the done state with a reset path and the
    // cumulative score recap derived from the recorded answers.
    return { done: true, round: null, selected: null, correctStream: null, seaBin: null, pdxBin: null, itemId: null, score: selectPracticeScore(state) };
  }
  const item = reference.items.find((entry) => entry.id === round.itemId);
  if (!item) return null;
  const cityRow = item.cities ? item.cities[round.city] : null;
  if (!cityRow || !cityRow.covered || cityRow.guideBin === null) return null;
  const otherCity = round.city === "seattle-wa" ? "portland-or" : "seattle-wa";
  const otherRow = item.cities ? item.cities[otherCity] : null;
  // The engine must agree with the saved rule, otherwise the practice would
  // teach an answer the app itself contradicts.
  if (cityRow.engineBin !== cityRow.guideBin) return null;
  const seaBin = item.cities["seattle-wa"] && item.cities["seattle-wa"].covered ? item.cities["seattle-wa"].guideBin : null;
  const pdxBin = item.cities["portland-or"] && item.cities["portland-or"].covered ? item.cities["portland-or"].guideBin : null;
  return {
    done: false,
    round,
    selected: state.practiceSelected,
    correctStream: cityRow.guideBin,
    seaBin,
    pdxBin,
    itemId: round.itemId,
    otherCityBin: otherRow && otherRow.covered ? otherRow.guideBin : null,
    score: null
  };
}

/**
 * Derives the cumulative practice score from the recorded answers and the
 * reference check. Returns null when the reference check is unavailable or
 * any answered round lacks a guideBin (the same hide condition as the
 * practice block itself). Each round entry carries the selected stream, the
 * correct stream and whether they match. Correctness is always read from
 * referenceResult, never from a typed constant.
 */
export function selectPracticeScore(state) {
  const reference = state.referenceResult;
  if (!reference || reference.error || !Array.isArray(reference.items)) return null;
  const answers = Array.isArray(state.practiceAnswers) ? state.practiceAnswers : [];
  if (answers.length === 0) return null;
  const rounds = [];
  for (const answer of answers) {
    const round = PRACTICE_ROUNDS[answer.roundIndex];
    if (!round) return null;
    const item = reference.items.find((entry) => entry.id === round.itemId);
    const cityRow = item && item.cities ? item.cities[round.city] : null;
    if (!cityRow || !cityRow.covered || cityRow.guideBin === null) return null;
    if (cityRow.engineBin !== cityRow.guideBin) return null;
    rounds.push({
      roundIndex: answer.roundIndex,
      itemId: round.itemId,
      selected: answer.stream,
      correctStream: cityRow.guideBin,
      isCorrect: answer.stream === cityRow.guideBin
    });
  }
  const correct = rounds.filter((entry) => entry.isCorrect).length;
  return { correct, total: rounds.length, rounds };
}

/**
 * Maps a keydown description to an action id from SHORTCUTS, or null.
 * `event` is { key, ctrlKey, metaKey, altKey, targetTag, isContentEditable }.
 * When `singleKeyShortcuts` is false every printable single-key shortcut is
 * suppressed (WCAG 2.1.4); Escape still resolves so the dialog can close.
 */
export function resolveShortcut(event, singleKeyShortcuts = true) {
  if (!event || typeof event.key !== "string") {
    return null;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  const tag = String(event.targetTag || "").toUpperCase();
  const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.isContentEditable === true;
  if (event.key === "Escape") {
    return "close-help";
  }
  if (!singleKeyShortcuts || typing) {
    return null;
  }
  const entry = SHORTCUTS.find((candidate) => candidate.key === event.key || candidate.key === event.key.toLowerCase());
  if (!entry || entry.key === "Escape") {
    return null;
  }
  return entry.id;
}
