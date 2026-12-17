import { loadSuperAdminNetwork } from "@/lib/super-admin-network";
import { SuperAdminPanel } from "@/components/admin/super-admin-panel";
import { requireSuperAdmin } from "@/lib/super-admin";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  await requireSuperAdmin();
  const { restaurants, kpis, hourly, siteStats, cmsInventory, loadErrors } =
    await loadSuperAdminNetwork();

  return (
    <SuperAdminPanel
      kpis={kpis}
      restaurants={restaurants}
      hourly={hourly}
      siteStats={siteStats}
      cmsInventory={cmsInventory}
      loadErrors={loadErrors}
    />
  );
}
