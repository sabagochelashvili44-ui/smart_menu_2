import { existsSync, unlinkSync } from "node:fs";
import { loadFixture, localClient, restorePendingAvailability } from "./local-data";

const SHARED_ORDER_FILE = "e2e/.auth/shared-order.json";

export default async function globalSetup() {
  const sb = localClient();
  await restorePendingAvailability(sb);
  await loadFixture(sb, { reset: true });
  if (existsSync(SHARED_ORDER_FILE)) unlinkSync(SHARED_ORDER_FILE);
}
