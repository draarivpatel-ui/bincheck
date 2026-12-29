import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SUPPORTED_CITIES } from "../src/bincheck-engine.js";
import {
  EXPECTED_TOKENS,
  exitCodeFor,
  liveSourcePages,
  normalizeTextTokens,
  pageVisibleText,
  runCli,
  verifyLivePages
} from "../scripts/verify-city-sources.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const snapshot = JSON.parse(fs.readFileSync(path.join(root, "data", "municipal-rules-2026.json"), "utf8"));
const CITY_IDS = ["seattle-wa", "portland-or"];

function officialSourceUrl(cityId) {
  return snapshot.jurisdictions[cityId].officialSourceUrl;
}

/** Every page the live run will fetch, as url to anchor phrases. */
function citedPages() {
  const pages = new Map();
  for (const cityId of CITY_IDS) {
    for (const page of liveSourcePages(cityId, officialSourceUrl(cityId))) {
      pages.set(page.url, page.anchors);
    }
  }
  return pages;
}

/** A fetch stand-in that records every request and answers from a lookup. */
function stubFetch(respond) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return respond(url, init);
  };
  return { fetchImpl, calls };
}

function pageCarrying(phrases) {
  return `<!doctype html><html><body><main>${phrases.map((phrase) => `<p>${phrase}</p>`).join("")}</main></body></html>`;
}

/** A fetch stand-in that answers every cited page with a page carrying its anchors. */
function healthyFetch(overrides = {}) {
  return stubFetch((url, init) => {
    if (Object.hasOwn(overrides, url)) {
      return overrides[url](url, init);
    }
    const anchors = citedPages().get(url);
    assert.ok(Array.isArray(anchors), `the verifier fetched a page that is not in its own list: ${url}`);
    return new Response(pageCarrying(anchors), { status: 200 });
  });
}

function collectingStreams() {
  const state = { out: "", err: "" };
  return {
    state,
    stdout: { write: (chunk) => { state.out += chunk; return true; } },
    stderr: { write: (chunk) => { state.err += chunk; return true; } }
  };
}

async function runLive(fetchImpl, options = {}) {
  const streams = collectingStreams();
  const result = await runCli(["node", "verify-city-sources.js", "--live"], {
    stdout: streams.stdout,
    stderr: streams.stderr,
    fetchImpl,
    now: () => new Date("2026-12-04T00:00:00.000Z"),
    ...options
  });
  return { ...result, printed: JSON.parse(streams.state.out), stderrText: streams.state.err };
}

/* ---------------- What the app links to ---------------- */

test("source verifier: every city link the app shows is the first page a live run checks", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const footerLinks = [...html.matchAll(/<a href="(https?:\/\/[^"]+)"[^>]*class="footer-link"/g)].map((match) => match[1]);
  assert.deepEqual(footerLinks.sort(), CITY_IDS.map(officialSourceUrl).sort());
  for (const cityId of CITY_IDS) {
    const [official] = liveSourcePages(cityId, officialSourceUrl(cityId));
    assert.equal(official.url, officialSourceUrl(cityId));
    assert.equal(official.official, true);
    assert.ok(official.anchors.length >= 1);
    assert.equal(SUPPORTED_CITIES[cityId].sourceUrl, officialSourceUrl(cityId), `${cityId} engine link differs from the snapshot`);
  }
});

test("source verifier: Seattle official source URL matches the Seattle Public Utilities recycling page", () => {
  assert.equal(officialSourceUrl("seattle-wa"), "https://www.seattle.gov/utilities/your-services/collection-and-disposal/recycling");
  assert.equal(officialSourceUrl("portland-or"), "https://www.portland.gov/bps/garbage-recycling/recycling");
});

test("source verifier: each offline phrase is anchored on at least one live page for its city", () => {
  for (const cityId of CITY_IDS) {
    const anchored = liveSourcePages(cityId, officialSourceUrl(cityId))
      .flatMap((page) => page.anchors)
      .map(normalizeTextTokens);
    for (const token of EXPECTED_TOKENS[cityId]) {
      const needle = normalizeTextTokens(token);
      assert.ok(anchored.some((phrase) => phrase.includes(needle)), `${cityId}: "${token}" is not anchored on any live page`);
    }
  }
});

/* ---------------- Live run outcomes ---------------- */

test("source verifier: a live run passes when every cited page answers 200 and carries its anchors", async () => {
  const { fetchImpl, calls } = healthyFetch();
  const { report, printed, exitCode, stderrText } = await runLive(fetchImpl);
  assert.equal(exitCode, 0);
  assert.equal(printed.mode, "live");
  assert.equal(printed.checkedAt, "2026-12-04T00:00:00.000Z");
  assert.equal(printed.snapshotPassed, true);
  assert.equal(printed.livePassed, true);
  assert.equal(printed.allPassed, true);
  assert.equal(stderrText, "");
  assert.deepEqual(calls.map((call) => call.url).sort(), [...citedPages().keys()].sort());
  for (const call of calls) {
    assert.equal(call.init.headers["User-Agent"], "BinCheck-Municipal-Rule-Verifier/1.0");
  }
  for (const cityId of CITY_IDS) {
    assert.equal(report.details[cityId].live.status, "verified");
    assert.equal(report.details[cityId].live.passed, true);
  }
});

test("source verifier: an HTTP 404 from the Seattle page fails the run and exits 1", async () => {
  const { fetchImpl } = healthyFetch({
    [officialSourceUrl("seattle-wa")]: () => new Response("not found", { status: 404 })
  });
  const { report, printed, exitCode, stderrText } = await runLive(fetchImpl);
  const seattle = report.details["seattle-wa"];
  assert.equal(report.snapshotPassed, true, "the snapshot itself is intact");
  assert.equal(seattle.passed, true, "the offline snapshot check still passes on its own");
  assert.equal(seattle.live.status, "unreachable");
  assert.equal(seattle.live.passed, false);
  const official = seattle.live.pages.find((page) => page.official);
  assert.equal(official.reachable, false);
  assert.equal(official.httpStatus, 404);
  assert.deepEqual(official.missingAnchors, official.anchors);
  assert.equal(report.livePassed, false);
  assert.equal(report.allPassed, false);
  assert.equal(exitCode, 1);
  assert.equal(printed.allPassed, false, "the printed document must not claim a pass");
  assert.match(stderrText, /seattle-wa: https:\/\/www\.seattle\.gov\/utilities\/your-services\/collection-and-disposal\/recycling could not be reached \(HTTP 404\)/);
});

test("source verifier: a network error on any cited page fails the run", async () => {
  const portlandRulePage = "https://www.portland.gov/bps/garbage-recycling/compost";
  const { fetchImpl } = healthyFetch({
    [portlandRulePage]: () => { throw new Error("connect ECONNREFUSED"); }
  });
  const { report, exitCode, stderrText } = await runLive(fetchImpl);
  const page = report.details["portland-or"].live.pages.find((entry) => entry.url === portlandRulePage);
  assert.equal(page.reachable, false);
  assert.equal(page.httpStatus, null);
  assert.equal(page.error, "connect ECONNREFUSED");
  assert.equal(report.details["portland-or"].live.status, "unreachable");
  assert.equal(report.allPassed, false);
  assert.equal(exitCode, 1);
  assert.match(stderrText, /could not be reached \(connect ECONNREFUSED\)/);
});

test("source verifier: a cited page that never answers fails the run when the timeout expires", async () => {
  const neverAnswers = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => {
      const err = new Error("This operation was aborted");
      err.name = "AbortError";
      reject(err);
    });
  });
  const { fetchImpl } = healthyFetch({
    [officialSourceUrl("portland-or")]: neverAnswers
  });
  const started = Date.now();
  const { report, exitCode } = await runLive(fetchImpl, { timeoutMs: 25 });
  assert.ok(Date.now() - started < 350, "the run must stop at the timeout instead of waiting for the page");
  const official = report.details["portland-or"].live.pages.find((page) => page.official);
  assert.equal(official.reachable, false);
  assert.match(official.error, /abort/i);
  assert.equal(exitCode, 1);
});

test("source verifier: a page that answers 200 without its anchors fails the run", async () => {
  const movedPage = "https://www.seattle.gov/utilities/your-services/collection-and-disposal/food-and-yard";
  const { fetchImpl } = healthyFetch({
    [movedPage]: () => new Response("<html><body>Page moved</body></html>", { status: 200 })
  });
  const { report, exitCode, stderrText } = await runLive(fetchImpl);
  const seattle = report.details["seattle-wa"];
  assert.equal(seattle.live.status, "anchor-missing");
  const moved = seattle.live.pages.find((page) => page.url === movedPage);
  assert.equal(moved.reachable, true);
  assert.equal(moved.httpStatus, 200);
  assert.deepEqual(moved.missingAnchors, [
    "food & yard waste or compost service is required for every home and business in seattle",
    "food scraps",
    "yard waste"
  ]);
  assert.equal(report.allPassed, false);
  assert.equal(exitCode, 1);
  assert.match(stderrText, /no longer carries "food & yard waste or compost service is required for every home and business in seattle", "food scraps", "yard waste"/);
});

test("source verifier: a city with no source address in the snapshot cannot pass a live run", async () => {
  const { fetchImpl, calls } = healthyFetch();
  const result = await verifyLivePages("seattle-wa", { officialSourceUrl: "", fetchImpl });
  assert.equal(result.passed, false);
  assert.equal(result.status, "unreachable");
  assert.deepEqual(result.pages, []);
  assert.equal(calls.length, 0);
  assert.equal(exitCodeFor({ allPassed: false }), 1);
});

/* ---------------- Offline mode and text handling ---------------- */

test("source verifier: offline mode never fetches and reports the snapshot alone", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    throw new Error("offline mode must not fetch");
  };
  const streams = collectingStreams();
  const { report, exitCode } = await runCli(["node", "verify-city-sources.js", "--offline"], {
    stdout: streams.stdout,
    stderr: streams.stderr,
    fetchImpl
  });
  assert.equal(calls, 0);
  assert.equal(report.mode, "offline");
  assert.equal(report.livePassed, null);
  assert.equal(report.allPassed, true);
  assert.equal(report.jurisdictionsVerified, 2);
  assert.equal(exitCode, 0);
  for (const cityId of CITY_IDS) {
    assert.equal(Object.hasOwn(report.details[cityId], "live"), false);
  }
  assert.equal(JSON.parse(streams.state.out).mode, "offline");
});

test("source verifier: anchors are read from visible text, so markup and entities inside a phrase cannot hide it", async () => {
  const cityId = "seattle-wa";
  const phrase = "what goes in your recycling cart";
  const withMarkup = `<html><body><ul><li>What goes in your <strong>recycling&nbsp;</strong>cart.</li></ul></body></html>`;
  const markup = await verifyLivePages(cityId, {
    officialSourceUrl: officialSourceUrl(cityId),
    fetchImpl: async () => new Response(withMarkup, { status: 200 }),
    timeoutMs: 1000
  });
  const official = markup.pages.find((page) => page.official);
  assert.ok(!official.missingAnchors.includes(phrase), "a tag and a character reference inside the phrase must not break it");

  const decoy = `<html><head><script>const example = "king county recycling center";</script></head><body><p>Welcome</p></body></html>`;
  const scriptOnly = await verifyLivePages(cityId, {
    officialSourceUrl: officialSourceUrl(cityId),
    fetchImpl: async () => new Response(decoy, { status: 200 }),
    timeoutMs: 1000
  });
  assert.ok(scriptOnly.pages.every((page) => page.missingAnchors.length === page.anchors.length), "script text must not satisfy an anchor");
  assert.equal(scriptOnly.status, "anchor-missing");

  const visible = normalizeTextTokens(pageVisibleText(withMarkup));
  assert.equal(visible.includes(phrase), true);
  assert.equal(normalizeTextTokens(withMarkup).includes(phrase), false, "raw markup normalisation would have missed the phrase");
});

test("source verifier: comments and hidden fallback blocks cannot satisfy an anchor", () => {
  const html = "<!-- food scraps --><noscript><p>yard waste</p></noscript><style>.yard-waste {}</style><p>Food Scraps</p>";
  const visible = normalizeTextTokens(pageVisibleText(html));
  assert.equal(visible, "food scraps");
  assert.equal(visible.includes("yard waste"), false);
});
