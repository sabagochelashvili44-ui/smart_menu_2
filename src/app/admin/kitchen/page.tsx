import { loadAdminMenu, loadKitchenOrders, loadShiftNotes } from "@/app/admin/actions";
import { AdminEmptyRestaurant } from "@/components/admin/admin-empty-restaurant";
import { AdminPageIntro } from "@/components/admin/admin-page-intro";
import { KitchenBoard } from "@/components/admin/kitchen-board";
import { ShiftBulletinBoard } from "@/components/admin/shift-bulletin-board";
import { SoldOutBoard } from "@/components/admin/sold-out-board";
import { AdminSectionFallback } from "@/components/admin/admin-section-fallback";
import { parseServiceFeePercent } from "@/lib/service-fee";
import { requireTenantRestaurant } from "@/lib/tenant";
import { filterKitchenBoardTickets } from "@/lib/waiter-call-types";
import { Suspense } from "react";

export default async function AdminKitchenPage() {
  const ctx = await requireTenantRestaurant();
  const isWaiter = ctx.staffRole === "waiter";
  const canCompose = ctx.staffRole === "owner" || ctx.staffRole === "manager";

  return (
    <section className="space-y-4">
      <AdminPageIntro titleKey="kitchenDisplay" subtitleKey="kitchenSubtitle" />
      {ctx.restaurant ? (
        <Suspense fallback={<AdminSectionFallback />}>
          <KitchenSection
            restaurantId={ctx.restaurant.id}
            serviceFeePercent={parseServiceFeePercent(
              ctx.restaurant.service_fee_percent,
            )}
            isWaiter={isWaiter}
            canCompose={canCompose}
          />
        </Suspense>
      ) : (
        <AdminEmptyRestaurant />
      )}
    </section>
  );
}

async function KitchenSection({
  restaurantId,
  serviceFeePercent,
  isWaiter,
  canCompose,
}: {
  restaurantId: string;
  serviceFeePercent: number;
  isWaiter: boolean;
  canCompose: boolean;
}) {
  const [{ waiterCalls }, menu, notes] = await Promise.all([
    loadKitchenOrders(),
    loadAdminMenu().catch(() => ({
      dishes: [] as Awaited<ReturnType<typeof loadAdminMenu>>["dishes"],
      categories: [] as Awaited<ReturnType<typeof loadAdminMenu>>["categories"],
    })),
    isWaiter ? Promise.resolve([]) : loadShiftNotes(restaurantId),
  ]);
  const menuDishes = menu.dishes ?? [];
  const dishes = menuDishes
    .filter((dish) => dish.is_available !== false)
    .map((dish) => ({
      id: dish.id,
      name: dish.name,
      price: dish.price,
      glass_price: dish.glass_price,
      bottle_price: dish.bottle_price,
    }));
  const stockDishes = menuDishes.map((dish) => ({
    id: dish.id,
    name: dish.name,
    category_id: dish.category_id,
    is_available: dish.is_available !== false,
  }));
  const stockCategories = (menu.categories ?? []).map((category) => ({
    id: category.id,
    name: category.name,
  }));

  return (
    <>
      <KitchenBoard
        restaurantId={restaurantId}
        initialCalls={filterKitchenBoardTickets(waiterCalls)}
        dishes={dishes}
        serviceFeePercent={serviceFeePercent}
      />
      {!isWaiter ? (
        <>
          <SoldOutBoard dishes={stockDishes} categories={stockCategories} />
          <ShiftBulletinBoard
            restaurantId={restaurantId}
            initialNotes={notes}
            canCompose={canCompose}
          />
        </>
      ) : null}
    </>
  );
}
