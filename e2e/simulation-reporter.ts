import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import type {
  FullConfig,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";

const reportPath = "test-results/simulation-report.md";

function redact(text: string) {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[jwt]")
    .replace(/password["']?\s*[:=]\s*\S+/gi, "password=[redacted]");
}

function annotation(test: TestCase, type: string) {
  return test.annotations.find((item) => item.type === type)?.description ?? "";
}

function statusOf(test: TestCase, result: TestResult) {
  const blocked = annotation(test, "blocked");
  if (result.status === "skipped" && blocked) return "BLOCKED";
  if (result.status === "skipped" && annotation(test, "covered")) return "COVERED";
  if (result.status === "passed") return "PASS";
  if (result.status === "skipped") return "SKIPPED";
  return "FAIL";
}

type Row = {
  title: string;
  status: string;
  persona: string;
  table: string;
  steps: string;
  detail: string;
  evidence: string;
};

export default class SimulationReporter implements Reporter {
  private rows: Row[] = [];

  onBegin(_config: FullConfig, suite: Suite) {
    mkdirSync("test-results", { recursive: true });
    writeFileSync(
      "test-results/simulation-live.log",
      `begin ${suite.allTests().length}\n`,
    );
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const status = statusOf(test, result);
    const evidence = result.attachments
      .filter((item) => item.path)
      .map((item) => item.path as string)
      .join(", ");
    const messages = result.errors
      .map((error) => error.message ?? "")
      .filter(Boolean);
    const detail = redact(
      annotation(test, "blocked") ||
        messages.join("\n\n") ||
        annotation(test, "note"),
    );
    this.rows.push({
      title: test.title,
      status,
      persona: annotation(test, "persona"),
      table: annotation(test, "table"),
      steps: annotation(test, "steps"),
      detail,
      evidence,
    });
    appendFileSync(
      "test-results/simulation-live.log",
      `${status} ${test.title}\n`,
    );
  }

  onEnd() {
    const visible = this.rows.filter((row) => row.status !== "COVERED");
    const lines = [
      "# AltaTab Georgian House simulation",
      "",
      "AI guests: off. Localhost and the local Supabase project only.",
      "",
      "| Scenario | Status |",
      "| --- | --- |",
      ...visible.map((row) => `| ${row.title.replace(/\|/g, "/")} | ${row.status} |`),
      "",
    ];
    for (const row of visible.filter((item) => item.status === "FAIL")) {
      lines.push(`## FAIL: ${row.title}`, "");
      if (row.persona) lines.push(`- Persona: ${row.persona}`);
      if (row.table) lines.push(`- Table: ${row.table}`);
      if (row.steps) lines.push(`- Steps: ${row.steps}`);
      if (row.detail) lines.push("", "```", row.detail.slice(0, 2500), "```", "");
      if (row.evidence) lines.push(`- Evidence: ${row.evidence}`, "");
    }
    for (const row of visible.filter((item) => item.status === "BLOCKED")) {
      lines.push(`## BLOCKED: ${row.title}`, "", row.detail || "Staff session missing.", "");
    }
    lines.push(
      "## Rerun",
      "",
      "```",
      "npx playwright test e2e/sim.spec.ts",
      "```",
      "",
    );
    writeFileSync(reportPath, lines.join("\n"));
    console.log(`\nSimulation report: ${reportPath}`);
    for (const row of visible) {
      console.log(`${row.status.padEnd(7)} ${row.title}`);
    }
  }
}
