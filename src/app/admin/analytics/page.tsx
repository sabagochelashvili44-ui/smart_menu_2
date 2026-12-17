import { AdminEmptyRestaurant } from "@/components/admin/admin-empty-restaurant";
import { AdminPageIntro } from "@/components/admin/admin-page-intro";
import { AdminSectionFallback } from "@/components/admin/admin-section-fallback";
import { AnalyticsBoard } from "@/components/admin/analytics-board";
import { loadSalesSummary } from "@/lib/admin-analytics-load";
import { requireTenantRestaurant } from "@/lib/tenant";
import { Suspense } from "react";

export default async function AdminAnalyticsPage() {
  const ctx = await requireTenantRestaurant();
  const restaurantId = ctx.restaurant?.id;

  return (
    <section className="space-y-4">
      <AdminPageIntro titleKey="analytics" />
      {restaurantId ? (
        <Suspense fallback={<AdminSectionFallback />}>
          <AnalyticsSection restaurantId={restaurantId} />
        </Suspense>
      ) : (
        <AdminEmptyRestaurant />
      )}
    </section>
  );
}

async function AnalyticsSection({ restaurantId }: { restaurantId: string }) {
  const initialData = await loadSalesSummary(restaurantId, "last7").catch(
    () => null,
  );
  return (
    <AnalyticsBoard restaurantId={restaurantId} initialData={initialData} />
  );
}
