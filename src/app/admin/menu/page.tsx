import { loadAdminMenu } from "@/app/admin/actions";
import { AdminEmptyRestaurant } from "@/components/admin/admin-empty-restaurant";
import { AdminPageIntro } from "@/components/admin/admin-page-intro";
import { AdminSectionFallback } from "@/components/admin/admin-section-fallback";
import { MenuManager } from "@/components/admin/menu-manager";
import { requireTenantRestaurant } from "@/lib/tenant";
import { Suspense } from "react";

export default async function AdminMenuPage() {
  const ctx = await requireTenantRestaurant();

  return (
    <section className="space-y-4">
      <AdminPageIntro titleKey="menuManager" subtitleKey="menuSubtitle" />
      {ctx.restaurant ? (
        <Suspense fallback={<AdminSectionFallback />}>
          <MenuSection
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

async function MenuSection({
  restaurantId,
  restaurantName,
}: {
  restaurantId: string;
  restaurantName: string;
}) {
  const { categories, dishes, ingredients } = await loadAdminMenu();
  return (
    <MenuManager
      restaurantId={restaurantId}
      restaurantName={restaurantName}
      categories={categories}
      dishes={dishes}
      ingredients={ingredients ?? []}
    />
  );
}
