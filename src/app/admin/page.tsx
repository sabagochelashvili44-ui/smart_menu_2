import { AdminEmptyRestaurant } from "@/components/admin/admin-empty-restaurant";
import { AdminPageIntro } from "@/components/admin/admin-page-intro";
import { AdminSectionFallback } from "@/components/admin/admin-section-fallback";
import { OverviewBoard } from "@/components/admin/overview-board";
import { loadTodayOverview } from "@/lib/admin-overview-load";
import { emptyOverviewSnapshot } from "@/lib/overview-types";
import { requireTenantRestaurant } from "@/lib/tenant";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default async function AdminOverviewPage() {
  const ctx = await requireTenantRestaurant();
  if (ctx.isSuperAdmin && !ctx.viewingAs) {
    redirect("/admin/super-admin");
  }
  if (ctx.staffRole === "waiter") {
    redirect("/admin/kitchen");
  }

  const restaurantId = ctx.restaurant?.id;

  return (
    <section className="space-y-4">
      <AdminPageIntro
        titleKey="todaysOperations"
        subtitleKey="overviewSubtitle"
      />
      {restaurantId ? (
        <Suspense fallback={<AdminSectionFallback />}>
          <OverviewSection restaurantId={restaurantId} />
        </Suspense>
      ) : (
        <AdminEmptyRestaurant />
      )}
    </section>
  );
}

async function OverviewSection({ restaurantId }: { restaurantId: string }) {
  const initialData = await loadTodayOverview(restaurantId).catch(() =>
    emptyOverviewSnapshot(),
  );
  return <OverviewBoard restaurantId={restaurantId} initialData={initialData} />;
}
