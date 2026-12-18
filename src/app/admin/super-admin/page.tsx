import { loadSuperAdminNetwork } from "@/lib/super-admin-network";
import { loadControlOverview } from "@/lib/super-admin-control";
import { SuperAdminPanel } from "@/components/admin/super-admin-panel";
import { requireSuperAdmin } from "@/lib/super-admin";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  await requireSuperAdmin();
  const [network, control] = await Promise.all([
    loadSuperAdminNetwork(),
    loadControlOverview().catch((error: unknown) => ({
      rows: [],
      errors: [error instanceof Error ? error.message : "Control overview failed."],
    })),
  ]);
  const { restaurants, kpis, hourly, siteStats, cmsInventory, loadErrors } = network;

  return (
    <SuperAdminPanel
      kpis={kpis}
      restaurants={restaurants}
      hourly={hourly}
      siteStats={siteStats}
      cmsInventory={cmsInventory}
      loadErrors={loadErrors}
      control={control}
    />
  );
}
