#!/usr/bin/env node
/**
 * Municipal Source Verifier (scripts/verify-city-sources.js)
 * Checks the City of Seattle, WA (Seattle Public Utilities / King County HHW
 * program) and City of Portland, OR (Bureau of Planning and Sustainability /
 * Metro and RecycleOn drop-off network) rules recorded in
 * data/municipal-rules-2026.json, in two modes.
 *
 * Offline (the default, `npm run verify:sources`): every phrase a city is
 * expected to publish must appear in the snapshot itself.
 *
 * Live (`npm run verify:live`): every city page the rules rest on is fetched
 * and must answer HTTP 200 and carry its anchor phrases. All cited URLs were
 * verified HTTP 200 on 2026-12-28 and every anchor phrase below was extracted
 * from the fetched page text. A page that cannot be reached, or that no
 * longer carries an anchor, fails the run and the process exits 1. The
 * snapshot is never used as a substitute for a live page.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SNAPSHOT_PATH = path.resolve(__dirname, "../data/municipal-rules-2026.json");
const USER_AGENT = "BinCheck-Municipal-Rule-Verifier/1.0";
const FETCH_TIMEOUT_MS = 6000;

export const EXPECTED_TOKENS = {
  "seattle-wa": [
    "seattle public utilities",
    "king county",
    "glass bottles and jars",
    "pizza boxes",
    "food & yard waste",
    "plastic bags",
    "south household hazardous waste facility",
    "8100 2nd ave s"
  ],
  "portland-or": [
    "glass only bin",
    "plastic bags",
    "pizza delivery boxes",
    "green compost bin",
    "yard waste",
    "36 inches long",
    "metro central transfer station",
    "6161 nw 61st ave",
    "recycleon",
    "household hazardous waste"
  ]
};

/** Anchor phrases for each city's official page, the address the app links to. */
const OFFICIAL_PAGE_ANCHORS = {
  "seattle-wa": [
    "seattle public utilities",
    "what goes in your recycling cart",
    "food & yard waste"
  ],
  "portland-or": [
    "glass should always be collected in a separate glass-only bin",
    "no plastic bags or stretchy plastic of any type",
    "pizza delivery boxes must be empty, no food residue, small amounts of grease OK",
    "based on the size and shape of the item"
  ]
};

/** Other city pages that carry rules the snapshot quotes. */
const RULE_PAGE_ANCHORS = {
  "seattle-wa": [
    {
      url: "https://www.seattle.gov/utilities/your-services/collection-and-disposal/how-to-sort-at-home",
      anchors: [
        "all recycling must be empty, clean, and dry",
        "glass bottles and jars",
        "food-soiled and shredded paper, pizza boxes, napkins, paper towels",
        "dirty food containers and plastic bags",
        "items need to be bigger than 3 inches"
      ]
    },
    {
      url: "https://www.seattle.gov/utilities/your-services/collection-and-disposal/food-and-yard",
      anchors: [
        "food & yard waste or compost service is required for every home and business in seattle",
        "food scraps",
        "yard waste"
      ]
    },
    {
      url: "https://www.seattle.gov/utilities/your-services/collection-and-disposal/garbage/hazardous-waste-items/where-to-dispose-of-hazardous-waste",
      anchors: [
        "household hazardous waste",
        "free for all king county residents",
        "south household hazardous waste facility, 8100 2nd ave s, seattle 98108",
        "batteries"
      ]
    }
  ],
  "portland-or": [
    {
      url: "https://www.portland.gov/bps/garbage-recycling/compost",
      anchors: [
        "learn what can and can't go in your green compost bin in portland",
        "residential curbside compost collection allows food and yard waste as well as food-soiled paper and pizza boxes",
        "small branches less than 4 inches thick and 36 inches long",
        "food-soiled pizza delivery boxes must be empty, remove liners"
      ]
    },
    {
      url: "https://www.oregonmetro.gov/waste-disposal-and-prevention/need-get-rid-something/metro-central-transfer-station",
      anchors: [
        "metro central transfer station",
        "6161 nw 61st ave, portland, or 97210",
        "household hazardous waste"
      ]
    },
    {
      url: "https://recycleon.org/oregon/recycling-centers/",
      anchors: [
        "there is no cost to use recycleon centers",
        "plastic bags, plastic lids, plastic buckets, shredded paper, and aluminum foil"
      ]
    }
  ]
};

export function normalizeTextTokens(rawText) {
  return String(rawText ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Reduces a fetched page to the text a visitor can read. Scripts, styles,
 * fallback blocks, comments, tags and character references all become
 * separators, so markup inside a phrase cannot hide it and script text cannot
 * satisfy an anchor.
 */
export function pageVisibleText(html) {
  return String(html ?? "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#[xX][0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);?/g, " ");
}

export function verifySnapshotIntegrity(snapshotPath = SNAPSHOT_PATH) {
  const raw = fs.readFileSync(snapshotPath, "utf-8");
  const parsed = JSON.parse(raw);
  const report = {
    schemaVersion: parsed.schemaVersion,
    lastVerifiedDate: parsed.lastVerifiedDate,
    jurisdictionsVerified: 0,
    details: {},
    allPassed: true
  };

  for (const [cityId, requiredPhrases] of Object.entries(EXPECTED_TOKENS)) {
    const cityObj = parsed.jurisdictions?.[cityId];
    if (!cityObj) {
      report.allPassed = false;
      report.details[cityId] = { passed: false, missingTokens: requiredPhrases };
      continue;
    }
    const serialized = normalizeTextTokens(JSON.stringify(cityObj));
    const missingTokens = requiredPhrases.filter(
      (phrase) => !serialized.includes(normalizeTextTokens(phrase))
    );
    const passed = missingTokens.length === 0;
    if (!passed) {
      report.allPassed = false;
    } else {
      report.jurisdictionsVerified += 1;
    }
    report.details[cityId] = {
      passed,
      sourceUrl: cityObj.officialSourceUrl,
      provider: cityObj.provider,
      missingTokens
    };
  }

  return report;
}

/** The pages a live run fetches for one city. The official page comes first. */
export function liveSourcePages(cityId, officialSourceUrl) {
  const official = {
    url: officialSourceUrl,
    anchors: [...OFFICIAL_PAGE_ANCHORS[cityId]],
    official: true
  };
  const rulePages = RULE_PAGE_ANCHORS[cityId].map((page) => ({
    url: page.url,
    anchors: [...page.anchors],
    official: false
  }));
  return [official, ...rulePages];
}

async function fetchLivePage(page, { fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let outcome;
  try {
    const res = await fetchImpl(page.url, {
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT }
    });
    const finalUrl = typeof res.url === "string" && res.url ? res.url : null;
    if (!res.ok) {
      outcome = {
        reachable: false,
        httpStatus: res.status,
        finalUrl,
        missingAnchors: [...page.anchors]
      };
    } else {
      const normalized = normalizeTextTokens(pageVisibleText(await res.text()));
      const missingAnchors = page.anchors.filter(
        (phrase) => !normalized.includes(normalizeTextTokens(phrase))
      );
      outcome = { reachable: true, httpStatus: res.status, finalUrl, missingAnchors };
    }
  } catch (err) {
    outcome = {
      reachable: false,
      httpStatus: null,
      finalUrl: null,
      missingAnchors: [...page.anchors],
      error: err?.message || String(err)
    };
  } finally {
    clearTimeout(timer);
  }
  return {
    url: page.url,
    official: page.official,
    anchors: [...page.anchors],
    ...outcome,
    passed: outcome.reachable && outcome.missingAnchors.length === 0
  };
}

/**
 * Fetches every cited page for one city. The city passes only when each page
 * answers 200 and carries all of its anchors.
 */
export async function verifyLivePages(cityId, { officialSourceUrl, fetchImpl = globalThis.fetch, timeoutMs = FETCH_TIMEOUT_MS } = {}) {
  if (!officialSourceUrl) {
    return {
      passed: false,
      status: "unreachable",
      pages: [],
      error: "the snapshot has no officialSourceUrl for this city"
    };
  }
  const pages = [];
  for (const page of liveSourcePages(cityId, officialSourceUrl)) {
    pages.push(await fetchLivePage(page, { fetchImpl, timeoutMs }));
  }
  const unreachable = pages.filter((entry) => !entry.reachable).length;
  const missingAnchors = pages.filter((entry) => entry.missingAnchors.length > 0).length;
  const status = unreachable > 0 ? "unreachable" : missingAnchors > 0 ? "anchor-missing" : "verified";
  return { passed: status === "verified", status, pages };
}

export async function buildReport({
  snapshotPath = SNAPSHOT_PATH,
  live = false,
  fetchImpl = globalThis.fetch,
  timeoutMs = FETCH_TIMEOUT_MS,
  now = () => new Date()
} = {}) {
  const snapshot = verifySnapshotIntegrity(snapshotPath);
  const details = snapshot.details;
  let livePassed = null;
  if (live) {
    livePassed = true;
    for (const [cityId, info] of Object.entries(details)) {
      info.live = await verifyLivePages(cityId, {
        officialSourceUrl: info.sourceUrl,
        fetchImpl,
        timeoutMs
      });
      if (!info.live.passed) {
        livePassed = false;
      }
    }
  }
  const allPassed = snapshot.allPassed && livePassed !== false;
  const report = {
    mode: live ? "live" : "offline"
  };
  if (live) {
    report.checkedAt = now().toISOString();
  }
  Object.assign(report, {
    schemaVersion: snapshot.schemaVersion,
    lastVerifiedDate: snapshot.lastVerifiedDate,
    jurisdictionsVerified: snapshot.jurisdictionsVerified,
    snapshotPassed: snapshot.allPassed,
    livePassed,
    allPassed,
    details
  });
  return report;
}

export function exitCodeFor(report) {
  return report.allPassed === true ? 0 : 1;
}

/** One plain-language line for everything that failed, for the terminal. */
export function failureLines(report) {
  const lines = [];
  const quote = (phrase) => `"${phrase}"`;
  for (const [cityId, info] of Object.entries(report.details)) {
    if (!info.passed) {
      lines.push(`${cityId}: the snapshot is missing ${info.missingTokens.map(quote).join(", ")}`);
    }
    if (info.live && !info.live.passed && info.live.pages.length === 0) {
      lines.push(`${cityId}: ${info.live.error}`);
    }
    for (const page of info.live?.pages ?? []) {
      if (!page.reachable) {
        const reason = page.httpStatus === null ? page.error : `HTTP ${page.httpStatus}`;
        lines.push(`${cityId}: ${page.url} could not be reached (${reason})`);
      } else if (page.missingAnchors.length > 0) {
        lines.push(`${cityId}: ${page.url} no longer carries ${page.missingAnchors.map(quote).join(", ")}`);
      }
    }
  }
  return lines;
}

export async function runCli(argv = process.argv, {
  stdout = process.stdout,
  stderr = process.stderr,
  ...options
} = {}) {
  const live = argv.includes("--live");
  const report = await buildReport({ live, ...options });
  stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  for (const line of failureLines(report)) {
    stderr.write(`verify-city-sources: ${line}\n`);
  }
  return { report, exitCode: exitCodeFor(report) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runCli()
    .then(({ exitCode }) => {
      process.exitCode = exitCode;
    })
    .catch((err) => {
      console.error(`verify-city-sources: ${err?.message ?? err}`);
      process.exitCode = 1;
    });
}
