#!/usr/bin/env node
/**
 * Fail on high or critical advisories in production dependencies, except the
 * ones listed in ACCEPTED below. Each accepted entry says why it does not apply
 * and what removes it, so the list stays short and honest.
 *
 *   node scripts/audit-deps.mjs
 */
import { execSync } from "node:child_process";

const ACCEPTED = {
  // Next 14 advisories all target server features: Server Actions, the image
  // optimizer, middleware, rewrites, RSC request handling. This app is a static
  // export (next.config.mjs `output: "export"`) served from a CDN, so none of
  // that code runs in production. Removed by the Next 16 upgrade.
  next: "static export; no Next server in production — fixed by upgrading to Next 16",
  // The postcss copy bundled inside next, used only at build time.
  postcss: "build-time copy nested in next — goes with the Next upgrade",
};

const BLOCKING = new Set(["high", "critical"]);

let report;
try {
  report = execSync("npm audit --omit=dev --json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
} catch (error) {
  // npm audit exits non-zero when it finds anything; the JSON is still on stdout.
  report = error.stdout;
}

const { vulnerabilities = {} } = JSON.parse(report || "{}");
const blocking = [];
const accepted = [];

for (const [name, vuln] of Object.entries(vulnerabilities)) {
  if (!BLOCKING.has(vuln.severity)) continue;
  (ACCEPTED[name] ? accepted : blocking).push(`${name} (${vuln.severity})`);
}

for (const entry of accepted) {
  const name = entry.split(" ")[0];
  console.log(`accepted: ${entry} — ${ACCEPTED[name]}`);
}

if (blocking.length > 0) {
  console.error(`\nBlocking advisories in production dependencies:\n  ${blocking.join("\n  ")}`);
  console.error("\nRun `npm audit --omit=dev` for details. Fix, or add to ACCEPTED with the reason.");
  process.exit(1);
}

console.log("\nNo blocking advisories in production dependencies.");
