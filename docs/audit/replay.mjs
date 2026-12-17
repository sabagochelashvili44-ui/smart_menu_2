// Run all audit suites, even if an earlier suite reproduces a defect.
// Offline; deliberately excludes the shared-DB Playwright global setup.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../../", import.meta.url));
const tsx = ["--import", "tsx"];
const suites = [
  ["Existing chat scenarios", ...tsx, "scripts/chef-chat-scenarios.ts"],
  ["Existing QA", ...tsx, "scripts/chef-assistant-qa.ts"],
  ["Guest behavior", "--require", "tsx/cjs", "scripts/guest-audit.cjs"],
  ["Provider fault injection", "--require", "tsx/cjs", "scripts/audit-provider-faults.cjs"],
  ["Chromium observations", "./node_modules/@playwright/test/cli.js", "test", "-c", "tests/chef-browser/playwright.config.ts"],
  ["Generation receipt replay", ...tsx, "docs/audit/cost-measure.ts"],
  ["Cost comparison", ...tsx, "docs/audit/cost-compare.ts"],
  ["Cost projections", "docs/audit/cost-calculator.mjs"],
];
const summary = [];
for (const [label, ...args] of suites) {
  const { status, error, signal } = spawnSync(process.execPath, args, { cwd, stdio: "inherit" });
  summary.push(`${label}: ${error?.message ?? signal ?? `exit ${status}`}`);
  if (status !== 0) process.exitCode = 1;
}
console.log(summary.join("\n"));
