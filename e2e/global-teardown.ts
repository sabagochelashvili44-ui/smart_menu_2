import { cleanupSimulation, loadFixture, localClient, restorePendingAvailability } from "./local-data";

export default async function globalTeardown() {
  const sb = localClient();
  await restorePendingAvailability(sb);
  const fixture = await loadFixture(sb);
  await cleanupSimulation(sb, fixture);
}
