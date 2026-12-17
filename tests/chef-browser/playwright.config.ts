import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Intentionally independent of the staff-auth/database-reset simulation.
export default defineConfig({
  testDir: ".",
  testMatch: "chef.spec.ts",
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: join(tmpdir(), `smart-ai-menu-chef-audit-${process.pid}`),
  use: { browserName: "chromium", serviceWorkers: "block", viewport: { width: 390, height: 844 } },
});
