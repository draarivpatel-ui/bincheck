#!/usr/bin/env node
/**
 * Household reference check CLI.
 *
 *   node scripts/run-reference-set.js           text report
 *   node scripts/run-reference-set.js --json    deterministic JSON report
 *
 * First confirms every anchor behind every expected bin still holds in the
 * municipal rules snapshot, then scores the engine and the resin-stamp-only
 * comparison rule on the same items. Exits 1 if an anchor is broken or the
 * engine disagrees with a published-rule label.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runReferenceCheck,
  verifyReferenceAnchors,
  referenceCheckToJson,
  referenceCheckToText
} from "../js/bincheck-reference-set.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SNAPSHOT_PATH = path.resolve(__dirname, "../data/municipal-rules-2026.json");

export function runCli(argv = process.argv.slice(2), io = { out: (text) => process.stdout.write(text), err: (text) => process.stderr.write(text) }) {
  const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf-8"));
  const broken = verifyReferenceAnchors(snapshot);
  if (broken.length > 0) {
    io.err(`Reference anchors broken: ${broken.length}\n`);
    for (const entry of broken) {
      io.err(`  ${entry.itemId} (${entry.city}) ${entry.anchor.path} ${entry.anchor.op} ${entry.anchor.value}\n`);
    }
    return 1;
  }

  const result = runReferenceCheck();
  if (argv.includes("--json")) {
    io.out(referenceCheckToJson(result));
  } else {
    io.out(referenceCheckToText(result));
  }
  return result.failures.length > 0 ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  process.exitCode = runCli();
}
