import { loadAdminTables } from "@/app/admin/actions";
import { AdminEmptyRestaurant } from "@/components/admin/admin-empty-restaurant";
import { AdminPageIntro } from "@/components/admin/admin-page-intro";
import { AdminSectionFallback } from "@/components/admin/admin-section-fallback";
import { QrTables } from "@/components/admin/qr-tables";
import { requireTenantRestaurant } from "@/lib/tenant";
import { Suspense } from "react";

export default async function AdminTablesPage() {
  const ctx = await requireTenantRestaurant();

  return (
    <section className="space-y-4">
      <AdminPageIntro titleKey="tablesQr" subtitleKey="tablesSubtitle" />
      {ctx.restaurant ? (
        <Suspense fallback={<AdminSectionFallback />}>
          <TablesSection restaurant={ctx.restaurant} />
        </Suspense>
      ) : (
        <AdminEmptyRestaurant />
      )}
    </section>
  );
}

async function TablesSection({
  restaurant,
}: {
  restaurant: NonNullable<
    Awaited<ReturnType<typeof requireTenantRestaurant>>["restaurant"]
  >;
}) {
  const { restaurant: loaded, tables } = await loadAdminTables();
  return <QrTables restaurant={loaded ?? restaurant} tables={tables} />;
}
