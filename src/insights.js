/**
 * BinCheck insights: plain-language verdicts, instant item search and the
 * contamination calculator. Pure functions over the rules engine, so every
 * number they produce is an engine score or threshold, never a typed-in figure.
 */

import {
  MATERIAL_CATEGORIES,
  RESIN_CODE_METADATA,
  VERIFIED_BARCODE_CATALOG,
  evaluateItemDisposal,
  scoreCartBatch
} from "../js/bincheck-engine.js";
import {
  VERDICTS_ES,
  CATALOG_ES,
  CATALOG_SEARCH_ALIASES_ES,
  MATERIAL_SEARCH_ALIASES_ES,
  materialTitleEs,
  normalizeLang,
  t
} from "../js/bincheck-i18n.js";

/** The seven engine streams as one-word verdicts, reusing the existing icon keys. */
export const VERDICTS = Object.freeze({
  RECYCLE_CART: Object.freeze({ key: "recycle", word: "Recycle", where: "Curbside recycling cart" }),
  TRASH_CART: Object.freeze({ key: "trash", word: "Trash", where: "Garbage cart" }),
  SPECIAL_DROPOFF: Object.freeze({ key: "dropoff", word: "Drop-off", where: "Take it to a drop-off site" }),
  GREEN_WASTE: Object.freeze({ key: "yard", word: "Yard waste", where: "City yard waste collection" }),
  SPLIT_DISPOSAL: Object.freeze({ key: "split", word: "Split it", where: "Part recycles, part goes in the trash" }),
  ORGANICS_CART: Object.freeze({ key: "yard", word: "Organics", where: "Curbside organics cart" }),
  GLASS_BIN: Object.freeze({ key: "recycle", word: "Glass bin", where: "Separate glass-only bin" })
});

export function verdictFor(stream, lang = "en") {
  const en = VERDICTS[stream] || { key: "unknown", word: String(stream), where: "" };
  if (normalizeLang(lang) === "es" && VERDICTS_ES[stream]) {
    return { key: en.key, word: VERDICTS_ES[stream].word, where: VERDICTS_ES[stream].where };
  }
  return en;
}

/**
 * Maps an engine stream to the i18n key for its plain-language action
 * directive. Every stream a family can encounter has exactly one directive,
 * so the banner always says what to do in one sentence.
 */
const DECISION_KEY_BY_STREAM = Object.freeze({
  RECYCLE_CART: "decision.recycleCart",
  TRASH_CART: "decision.trashCart",
  SPECIAL_DROPOFF: "decision.dropoff",
  ORGANICS_CART: "decision.organics",
  GLASS_BIN: "decision.glassBin",
  SPLIT_DISPOSAL: "decision.split",
  GREEN_WASTE: "decision.yard"
});

/**
 * Plain-language action directive for one city's verdict: the single sentence
 * a family member needs. Returns { key, text, stream } where text is the
 * localized directive with the city name interpolated. Unknown streams fall
 * back to the trash directive so the banner never renders empty.
 */
export function decisionDirective(stream, cityName, lang = "en") {
  const key = DECISION_KEY_BY_STREAM[stream] || "decision.trashCart";
  const safeCity = String(cityName ?? "");
  return { key, stream, text: t(lang, key, { city: safeCity }) };
}

/**
 * The curated set of common household materials for the printable fridge
 * magnet quick reference. Each entry is a material id from the engine's
 * catalog; both cities' verdicts are computed live so the magnet can never
 * drift from the rules snapshot.
 */
export const FRIDGE_MAGNET_MATERIAL_IDS = Object.freeze([
  "resin-1-pet",
  "resin-2-hdpe",
  "glass-jar-bottle",
  "greasy-pizza-box",
  "resin-4-ldpe-film",
  "resin-6-ps-foam",
  "aluminum-steel-can",
  "clean-cardboard-paper",
  "lithium-household-battery",
  "yard-trimmings-brush"
]);

/**
 * Builds the fridge magnet grid data: one row per curated material with the
 * item title and both cities' verdicts computed by the engine. Pure function
 * of the rules snapshot, so the printed magnet always matches the app.
 */
export function buildFridgeMagnetItems(lang = "en") {
  return FRIDGE_MAGNET_MATERIAL_IDS.map((materialId) => {
    const material = MATERIAL_CATEGORIES[materialId];
    const sea = evaluateItemDisposal({ materialId, condition: "clean", city: "seattle-wa" });
    const pdx = evaluateItemDisposal({ materialId, condition: "clean", city: "portland-or" });
    const title = normalizeLang(lang) === "es" ? materialTitleEs(materialId) || material.title : material.title;
    return {
      materialId,
      title,
      seattle: { stream: sea.stream, verdict: verdictFor(sea.stream, lang) },
      portland: { stream: pdx.stream, verdict: verdictFor(pdx.stream, lang) },
      citiesDiffer: sea.stream !== pdx.stream
    };
  });
}

/** A clean #1 PET bottle: the baseline "good" item for the calculator. */
export const CLEAN_BASELINE_ITEM = Object.freeze({ materialId: "resin-1-pet", condition: "clean" });

export const LOAD_THRESHOLDS = Object.freeze({ moderate: 25, high: 55, reject: 85 });

/**
 * Household words that mean a thing in this domain but never appear in the
 * product names or material titles. Keyed by material id / UPC so the index
 * stays data, not code. Kept short and concrete: aliases a resident would
 * actually type.
 */
const MATERIAL_SEARCH_ALIASES = {
  "resin-1-pet": "water bottle soda bottle clear plastic pet pete drink beverage gatorade sparkling juice",
  "resin-2-hdpe": "plastic milk jug detergent shampoo bleach laundry cleaner opaque gallon",
  "resin-3-pvc": "plastic pvc vinyl pipe plumbing blister pack shower curtain tubing",
  "resin-4-ldpe-film": "plastic bag grocery bag film wrap shrink bubble bread dry cleaning ziplock sandwich baggie saran cling bagged",
  "resin-5-pp": "plastic yogurt tub takeout container black tray deli butter margarine tupperware food medicine caps lids lid foil peel",
  "resin-6-ps-foam": "plastic styrofoam foam cup clamshell takeout egg carton packing peanuts solo disposable party to-go",
  "resin-7-other": "plastic chip bag juice pouch multi layer compostable pla bioplastic ice cream carton coated paperboard tetra pak coffee cup paper hot",
  "glass-jar-bottle": "glass jar bottle wine beer drinking intact unbroken pickle salsa pasta sauce condiment",
  "broken-glass-ceramic": "broken glass drinking shattered mirror pyrex ceramic mug plate dish glassware cracked cup",
  "aluminum-steel-can": "aluminum can steel tin soda crushed soup bean food aerosol spray",
  "soiled-foil-tray": "aluminum foil tray pan baking tin reynolds greasy",
  "clean-cardboard-paper": "cardboard box paper newspaper magazine office shredded cereal mailer amazon shipping moving corrugated mail junk",
  "greasy-pizza-box": "pizza box greasy cardboard oily stained delivery",
  "lithium-household-battery": "battery batteries lithium ion aa aaa rechargeable button cell alkaline duracell energizer batery battary",
  "electronics-ewaste": "electronics ewaste cords cables chargers tv television computer monitor toaster appliance christmas lights string phone laptop laptops",
  "yard-trimmings-brush": "yard leaves grass clippings branches brush tree trimmings lawn garden prunings twigs hedge",
  "liquid-full-bottle": "half full liquid juice soda water leftover"
};

const CATALOG_SEARCH_ALIASES = {
  "049000028904": "coke cola soda cans",
  "049000006346": "coke cola soda can",
  "078000082166": "pepsi cola soda bottle",
  "072554000027": "water gallon jug",
  "041220948321": "milk gallon jug",
  "037000973072": "tide detergent laundry",
  "044600015996": "bleach clorox",
  "021131500269": "san pellegrino sparkling water glass",
  "041220794386": "salsa jar glass",
  "051000012517": "soup can campbells tomato",
  "041220192847": "beans can",
  "818290012630": "chobani yogurt greek cup foil lid",
  "041220831043": "sour cream tub dairy",
  "071892102059": "ketchup heinz squeeze",
  "071892300110": "tillamook ice cream carton coated",
  "073287001060": "dart foam cups styrofoam coffee",
  "041220400126": "grocery bags plastic safeway",
  "013700021107": "hefty trash bags garbage drawstring",
  "010900001120": "reynolds foil aluminum wrap",
  "041333415017": "duracell batteries aa",
  "039800084118": "energizer batteries lithium aa",
  "072140001056": "pizza box digiorno delivery",
  "041220660018": "shipping box amazon cardboard",
  "028400589864": "kettle brand chips potato snack crisps",
  "075925301129": "capri sun juice pouch",
  "041220311088": "lawn leaf yard bags kraft"
};

/**
 * Filler words that carry no item signal. Condition words are NOT stopwords:
 * they are extracted by parseSearchIntent before this list is applied, so a
 * resident's "broken" or "grasoso" reaches the engine as a condition instead
 * of vanishing from the query.
 */
const SEARCH_STOPWORDS = new Set([
  "a", "an", "the", "in", "on", "of", "with", "and", "or", "to", "for", "from",
  "my", "is", "it", "its", "that", "this", "these", "those", "vs", "do", "does",
  "be", "are", "was", "at", "by", "out", "up", "still", "i", "me", "we", "you",
  "your", "some", "any", "all", "how", "what", "which", "where", "number", "code",
  "symbol", "type", "kind", "sort", "item", "thing", "stuff",
  "rinsed", "rinse", "washed", "clean", "dirty", "empty",
  "used", "new", "old", "unused", "open",
  "opened", "unopened", "wet", "dry",
  "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "en",
  "con", "sin", "para", "por", "que", "es", "son", "al", "se", "lo", "su",
  "sus", "mi", "mis", "tu", "tus", "yo", "nosotros", "usted", "ustedes",
  "como", "mas", "muy", "ya", "hay", "este", "esta", "estos", "estas",
  "limpio", "limpia", "vacio", "vacia",
  "nuevo", "nueva", "usado", "usada"
]);

/* ---------------- condition intent parsing ----------------
 * Whole-word condition phrases in both languages, matched before stopword
 * removal so "broken glass jar" resolves the broken path instead of dropping
 * "broken" as filler. Negation is handled first: "unbroken" and "sin grasa"
 * must not trigger the condition they contain.
 */

const CONDITION_PHRASES = Object.freeze([
  // broken: whole words only, so "unbroken" never matches
  { condition: "broken", phrases: ["broken", "shattered", "smashed", "cracked", "roto", "rota", "quebrado", "quebrada", "estropeado", "estropeada"] },
  // liquid-full: multi-word phrases first so "half full" wins over "full"
  { condition: "liquid-full", phrases: ["half full", "half-full", "still full", "still a third full", "contains liquid", "with liquid", "leftover liquid", "full of liquid", "medio lleno", "media llena", "medio llena", "con liquido", "lleno de liquido", "llena de liquido", "aun contiene liquido", "todavia contiene liquido", "lleno", "llena"] },
  // greasy: food or grease soiling
  { condition: "greasy", phrases: ["greasy", "grease", "oily", "food-soiled", "food soiled", "soiled", "grease-stained", "grasoso", "grasosa", "grasiento", "grasienta", "grasa", "aceitoso", "aceitosa", "manchado", "manchada", "manchado de grasa", "sucio de grasa", "sucia de grasa"] }
]);

const NEGATION_PREFIXES = Object.freeze(["un", "not", "no", "sin", "non"]);

/**
 * Exception phrases that name a saved-rule case outside the four condition
 * values. Detected before generic matching so the saved city clause is shown
 * instead of a guessed verdict.
 */
const SEARCH_EXCEPTIONS = Object.freeze([
  { id: "soiledFilm", phrases: ["dirty plastic bag", "soiled plastic bag", "dirty grocery bag", "bolsa de plastico sucia", "bolsa sucia", "bolsa de supermercado sucia"] },
  { id: "soiledPizza", phrases: ["food-soiled pizza box", "food soiled pizza box", "caja de pizza con restos de comida", "caja de pizza sucia de comida"] },
  { id: "frozenPizza", phrases: ["frozen pizza box", "caja de pizza congelada"] }
]);

function foldPunctuation(value) {
  return foldText(value).replace(/[\u2010-\u2015-]/g, " ").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

/** True when the term is a negated form of the phrase (unbroken, sin grasa). */
function isNegated(term, phrase) {
  if (term === phrase) return false;
  for (const prefix of NEGATION_PREFIXES) {
    if (term === `${prefix}${phrase}`) return true;
  }
  return false;
}

/** True when a standalone negation word immediately precedes the phrase. */
function hasNegationBefore(words, index) {
  if (index <= 0) return false;
  return NEGATION_PREFIXES.includes(words[index - 1]);
}

/**
 * Pure parse of a resident's search text into search terms, a detected
 * condition and any saved-rule exception. Returns
 * { terms, condition, exception, normalized }.
 *   terms      folded words after stopword removal, for index matching.
 *              Uses the same folding as the original search so hostile or
 *              punctuation-laden queries behave exactly as before.
 *   condition  "clean" | "greasy" | "liquid-full" | "broken" | null
 *   exception  { id } when a saved-rule exception phrase was detected
 *   normalized the foldText-normalized query string
 *
 * Condition and exception phrases are matched against a punctuation-folded
 * copy of the query so "half-full" and "half full" both resolve, while the
 * terms used for index matching keep their original characters.
 */
export function parseSearchIntent(rawQuery) {
  const normalized = foldText(rawQuery).trim();
  if (!normalized) {
    return { terms: [], condition: null, exception: null, normalized: "" };
  }
  const matchText = foldPunctuation(rawQuery);
  const words = normalized.split(/\s+/).filter(Boolean);
  const matchWords = matchText.split(" ").filter(Boolean);

  // Exceptions first: they name a saved-rule case, not a generic condition.
  for (const exception of SEARCH_EXCEPTIONS) {
    for (const phrase of exception.phrases) {
      if (matchText.includes(foldPunctuation(phrase))) {
        return { terms: [], condition: null, exception: { id: exception.id }, normalized };
      }
    }
  }

  // Condition detection on whole words, negation-aware. Multi-word phrases
  // are checked against the joined string; single words against each term.
  let condition = null;
  const consumed = new Set();
  for (const entry of CONDITION_PHRASES) {
    for (const phrase of entry.phrases) {
      const foldedPhrase = foldPunctuation(phrase);
      const phraseWords = foldedPhrase.split(" ").filter(Boolean);
      if (phraseWords.length > 1) {
        if (matchText.includes(foldedPhrase)) {
          condition = entry.condition;
          phraseWords.forEach((w) => consumed.add(w));
          break;
        }
      } else if (matchWords.includes(foldedPhrase) && !matchWords.some((w) => isNegated(w, foldedPhrase))) {
        // Also check for a standalone negation word immediately before the phrase.
        const idx = matchWords.indexOf(foldedPhrase);
        if (!hasNegationBefore(matchWords, idx)) {
          condition = entry.condition;
          consumed.add(foldedPhrase);
          break;
        }
      }
    }
    if (condition) break;
  }

  // Terms use the original foldText words (not the punctuation-folded copy) so
  // index matching behaves exactly as before for non-condition queries.
  const terms = words
    .filter((w) => {
      const folded = foldPunctuation(w);
      return !consumed.has(folded) && !SEARCH_STOPWORDS.has(w) && !SEARCH_STOPWORDS.has(folded);
    })
    .slice(0, 8);

  return { terms, condition, exception: null, normalized };
}

/* ---------------- end condition intent parsing ---------------- */

let searchIndex = null;

function foldText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase();
}


/** Singular-form guesses for one already-folded term. Substring matching does the rest. */
function termForms(term) {
  const forms = [term];
  if (term.length > 3 && term.endsWith("ies")) {
    forms.push(`${term.slice(0, -3)}y`);
  }
  if (term.length > 3 && /(s|ch|sh|x|z)es$/.test(term)) {
    forms.push(term.slice(0, -2));
  }
  if (term.length > 2 && term.endsWith("s") && !term.endsWith("ss")) {
    forms.push(term.slice(0, -1));
  }
  return forms;
}

/** One query term matched against one entry. Returns a hit weight, 0 for no match. */
function matchTerm(term, entry) {
  const resin = term.match(/^#?(\d+)$/);
  if (resin && term.length <= 3) {
    const code = Number(resin[1]);
    return entry.resinCode === code ? 2 : 0;
  }
  if (/^\d{8,14}$/.test(term)) {
    return entry.kind === "barcode" && entry.value === term ? 3 : 0;
  }
  for (const form of termForms(term)) {
    if (entry.haystack.includes(form)) {
      return 1;
    }
  }
  return 0;
}

function buildSearchIndex() {
  const entries = [];
  for (const item of VERIFIED_BARCODE_CATALOG) {
    const material = MATERIAL_CATEGORIES[item.materialId];
    const resinMeta = item.resinCode ? RESIN_CODE_METADATA[item.resinCode] : null;
    entries.push({
      kind: "barcode",
      value: item.upc,
      title: item.productName,
      sub: `${item.brand}, UPC ${item.upc}, demo data`,
      query: { barcode: item.upc, materialId: item.materialId, resinCode: item.resinCode, condition: "clean" },
      resinCode: item.resinCode ?? material?.resinCode ?? null,
      haystack: foldText([
        item.productName,
        item.brand,
        item.packagingSummary,
        material ? material.title : "",
        material && MATERIAL_SEARCH_ALIASES[material.id] ? MATERIAL_SEARCH_ALIASES[material.id] : "",
        resinMeta ? resinMeta.commonItems : "",
        CATALOG_SEARCH_ALIASES[item.upc] || "",
        CATALOG_ES[item.upc] || "",
        CATALOG_SEARCH_ALIASES_ES[item.upc] || "",
        material && MATERIAL_SEARCH_ALIASES_ES[material.id] ? MATERIAL_SEARCH_ALIASES_ES[material.id] : "",
        item.upc
      ].join(" "))
    });
  }
  for (const [id, material] of Object.entries(MATERIAL_CATEGORIES)) {
    const resinMeta = material.resinCode ? RESIN_CODE_METADATA[material.resinCode] : null;
    entries.push({
      kind: "material",
      value: id,
      title: material.title,
      sub: "Material category",
      query: { materialId: id, condition: "clean" },
      resinCode: material.resinCode,
      haystack: foldText([
        material.title,
        id.replace(/-/g, " "),
        MATERIAL_SEARCH_ALIASES[id] || "",
        MATERIAL_SEARCH_ALIASES_ES[id] || "",
        materialTitleEs(id),
        resinMeta ? resinMeta.commonItems : ""
      ].join(" "))
    });
  }
  return entries;
}

/**
 * Materials that can carry each non-clean condition. Used to filter
 * incompatible candidates so "broken glass" never surfaces a PET bottle.
 */
const CONDITION_COMPATIBLE = Object.freeze({
  broken: new Set(["glass-jar-bottle", "broken-glass-ceramic"]),
  "liquid-full": new Set(["resin-1-pet", "resin-2-hdpe", "liquid-full-bottle"]),
  greasy: new Set(["clean-cardboard-paper", "greasy-pizza-box", "soiled-cardboard-paper", "soiled-foil-tray", "resin-5-pp"])
});

/**
 * Applies a detected condition to a search hit's base query, returning a fresh
 * query object. Returns null when the condition is incompatible with the hit's
 * material, so the candidate can be filtered out.
 */
function applyConditionToQuery(baseQuery, condition) {
  if (!condition || condition === "clean") {
    return { ...baseQuery, condition: baseQuery.condition || "clean" };
  }
  const materialId = baseQuery.materialId || null;
  const compatible = CONDITION_COMPATIBLE[condition];
  if (compatible && materialId && !compatible.has(materialId)) {
    // A barcode hit inherits its catalog material; check that too.
    return null;
  }
  return { ...baseQuery, condition };
}

/**
 * Instant search over the 28 demo catalog products and 17 material categories.
 * Every whitespace-separated term must appear, matching on singular forms,
 * aliases and resin stamps after diacritic folding. Condition words are parsed
 * out first by parseSearchIntent and applied to each hit's engine query, so
 * "broken glass jar" routes through the broken-glass path in both cities.
 * When no entry matches every term, the strongest partial matches are returned
 * flagged `partial` instead of a dead end. Results carry the verdict for both
 * cities so a divergence is visible before anything is opened.
 */
export function searchItems(rawQuery, { limit = 8, lang = "en" } = {}) {
  const intent = parseSearchIntent(rawQuery);
  const q = intent.normalized;
  if (!q) return { query: "", total: 0, results: [], partial: false, condition: null, exception: null };
  if (intent.exception) {
    return { query: q, total: 0, results: [], partial: false, condition: null, exception: intent.exception };
  }
  if (!searchIndex) searchIndex = buildSearchIndex();
  const terms = intent.terms;
  if (terms.length === 0) {
    // Only condition words were typed; fall back to listing compatible materials.
    if (!intent.condition) return { query: q, total: 0, results: [], partial: false, condition: null, exception: null };
  }

  const scored = [];
  for (const entry of searchIndex) {
    let matched = 0;
    let weight = 0;
    for (const term of terms) {
      const w = matchTerm(term, entry);
      if (w > 0) {
        matched += 1;
        weight += w;
      }
    }
    if (matched === 0 && terms.length > 0) continue;
    // Filter candidates incompatible with the detected condition.
    if (intent.condition && intent.condition !== "clean") {
      const hitQuery = applyConditionToQuery(entry.query, intent.condition);
      if (hitQuery === null) continue;
    }
    const title = foldText(entry.title);
    const titleRank = terms.length > 0 ? (title.startsWith(terms[0]) ? 0 : title.includes(terms[0]) ? 1 : 2) : 2;
    scored.push({ entry, matched, weight, titleRank });
  }

  const full = scored.filter((s) => s.matched === terms.length);
  const usePartial = full.length === 0 && terms.length > 0;
  const pool = usePartial
    ? scored.filter((s) => s.matched >= Math.max(1, Math.ceil(terms.length / 2)) || s.weight >= 2)
    : full;
  pool.sort(
    (a, b) =>
      b.matched - a.matched ||
      b.weight - a.weight ||
      a.titleRank - b.titleRank ||
      (a.entry.kind === b.entry.kind ? 0 : a.entry.kind === "material" ? -1 : 1) ||
      a.entry.title.localeCompare(b.entry.title)
  );
  const results = pool.slice(0, limit).map(({ entry }) => {
    const hitQuery = applyConditionToQuery(entry.query, intent.condition) || { ...entry.query };
    const sea = evaluateItemDisposal({ ...hitQuery, city: "seattle-wa" });
    const pdx = evaluateItemDisposal({ ...hitQuery, city: "portland-or" });
    let title = entry.title;
    let sub = entry.sub;
    if (normalizeLang(lang) === "es") {
      if (entry.kind === "barcode") {
        title = CATALOG_ES[entry.value] || entry.title;
        const product = VERIFIED_BARCODE_CATALOG.find((item) => item.upc === entry.value);
        sub = product ? t("es", "search.demoSub", { brand: product.brand, upc: product.upc }) : sub;
      } else {
        title = materialTitleEs(entry.value);
        sub = t("es", "search.categorySub");
      }
    }
    // Use the resolved category title when the hit's condition transforms the
    // material (for example a clean glass jar searched as broken).
    if (intent.condition && intent.condition !== "clean" && sea.materialId !== entry.query.materialId) {
      title = normalizeLang(lang) === "es" ? materialTitleEs(sea.materialId) : (MATERIAL_CATEGORIES[sea.materialId] ? MATERIAL_CATEGORIES[sea.materialId].title : title);
    }
    return {
      kind: entry.kind,
      value: entry.value,
      title,
      sub,
      query: hitQuery,
      condition: intent.condition,
      seattle: { stream: sea.stream, verdict: verdictFor(sea.stream, lang), risk: sea.contaminationRiskScore },
      portland: { stream: pdx.stream, verdict: verdictFor(pdx.stream, lang), risk: pdx.contaminationRiskScore },
      citiesDiffer: sea.stream !== pdx.stream
    };
  });
  return { query: q, total: pool.length, results, partial: usePartial && results.length > 0, condition: intent.condition, exception: null };
}

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * What happens to a curbside load when `itemCount` copies of the current item
 * join `cleanCount` clean #1 PET bottles. Runs the engine's own scoreCartBatch,
 * so the status follows the same max-risk rule and 25 / 55 / 85 thresholds.
 */
export function computeContaminationImpact({ query = {}, city = "seattle-wa", cleanCount = 20, itemCount = 1, lang = "en" } = {}) {
  const clean = clampInt(cleanCount, 0, 40, 20);
  const count = clampInt(itemCount, 0, 5, 1);
  const safeCity = city === "portland-or" ? "portland-or" : "seattle-wa";
  const items = [
    ...Array.from({ length: clean }, () => ({ ...CLEAN_BASELINE_ITEM })),
    ...Array.from({ length: count }, () => ({ ...query }))
  ];
  const summary = scoreCartBatch(items, safeCity);
  const itemEval = evaluateItemDisposal({ ...query, city: safeCity });
  const cleanEval = evaluateItemDisposal({ ...CLEAN_BASELINE_ITEM, city: safeCity });
  const cleanOnly = scoreCartBatch(Array.from({ length: Math.max(1, clean) }, () => ({ ...CLEAN_BASELINE_ITEM })), safeCity);
  const itemBelongsCurbside = itemEval.stream === "RECYCLE_CART";
  const wrongItems = itemBelongsCurbside ? 0 : count;
  const total = clean + count;
  return {
    city: safeCity,
    cleanCount: clean,
    itemCount: count,
    total,
    itemTitle: normalizeLang(lang) === "es" ? (materialTitleEs(itemEval.materialId) || itemEval.itemTitle) : itemEval.itemTitle,
    itemStream: itemEval.stream,
    itemVerdict: verdictFor(itemEval.stream, lang),
    itemRisk: itemEval.contaminationRiskScore,
    itemTier: itemEval.contaminationTier,
    cleanRisk: cleanEval.contaminationRiskScore,
    averageRiskScore: summary.averageRiskScore,
    maxRiskScore: summary.maxRiskScore,
    loadStatus: summary.loadStatus,
    cleanOnlyStatus: cleanOnly.loadStatus,
    wrongItems,
    wrongShare: total > 0 ? wrongItems / total : 0,
    averageHidesProblem:
      count > 0 && summary.averageRiskScore < LOAD_THRESHOLDS.moderate && summary.loadStatus !== "CLEAN_CURBSIDE_LOAD"
  };
}
