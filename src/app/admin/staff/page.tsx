import { loadRestaurantStaff } from "@/app/admin/staff/actions";
import { AdminEmptyRestaurant } from "@/components/admin/admin-empty-restaurant";
import { AdminPageIntro } from "@/components/admin/admin-page-intro";
import { AdminSectionFallback } from "@/components/admin/admin-section-fallback";
import { StaffManager } from "@/components/admin/staff-manager";
import { requireTenantRestaurant } from "@/lib/tenant";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default async function AdminStaffPage() {
  const ctx = await requireTenantRestaurant();
  if (ctx.staffRole !== "owner") {
    redirect("/admin");
  }

  return (
    <section className="space-y-4">
      <AdminPageIntro titleKey="staffNav" subtitleKey="staffSubtitle" />
      {ctx.restaurant ? (
        <Suspense fallback={<AdminSectionFallback />}>
          <StaffSection
            restaurantId={ctx.restaurant.id}
            restaurantName={ctx.restaurant.name}
          />
        </Suspense>
      ) : (
        <AdminEmptyRestaurant />
      )}
    </section>
  );
}

async function StaffSection({
  restaurantId,
  restaurantName,
}: {
  restaurantId: string;
  restaurantName: string;
}) {
  const { staff } = await loadRestaurantStaff();
  return (
    <StaffManager
      staff={staff}
      restaurantId={restaurantId}
      restaurantName={restaurantName}
    />
  );
}
