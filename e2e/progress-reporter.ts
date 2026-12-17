import { mkdirSync, appendFileSync, writeFileSync } from "node:fs";
import type {
  FullConfig,
  Reporter,
  Suite,
  TestCase,
  TestError,
  TestResult,
} from "@playwright/test/reporter";

const file = "test-results/e2e-run.log";

function write(line: string) {
  appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
}

export default class ProgressReporter implements Reporter {
  onBegin(_config: FullConfig, suite: Suite) {
    mkdirSync("test-results", { recursive: true });
    writeFileSync(file, "");
    write(`begin tests=${suite.allTests().length}`);
  }

  onTestBegin(test: TestCase) {
    write(`start ${test.title}`);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const error = result.error?.message?.split("\n")[0] ?? "";
    write(`end ${result.status} ${test.title} ${result.duration}ms ${error}`);
  }

  onError(error: TestError) {
    write(`error ${error.message?.split("\n")[0] ?? ""}`);
  }

  onEnd() {
    write("suite finished");
  }
}
