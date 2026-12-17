import { BrandTheme } from "@/components/brand-theme";
import { ClosedMenuNotice } from "@/components/menu/closed-menu-notice";
import { DemoShowcaseNotice } from "@/components/menu/demo-showcase-notice";
import { RestaurantMenu } from "@/components/menu/restaurant-menu";
import { SuspendedMenuNotice } from "@/components/menu/suspended-menu-notice";
import { loadGuestMenu } from "@/lib/load-guest-menu";
import { isRestaurantOpen } from "@/lib/opening-hours";
import { isSubscriptionSuspended } from "@/lib/restaurant-brand";
import { notFound } from "next/navigation";

const DEMO_SHOWCASE_SLUG = "altatab-demo";

export async function GuestMenuView({
  restaurantSlug,
  tableId,
}: {
  restaurantSlug: string;
  tableId?: string;
}) {
  const menu = await loadGuestMenu(restaurantSlug, tableId);
  if (!menu) notFound();

  if (isSubscriptionSuspended(menu.restaurant.subscription_status)) {
    return (
      <BrandTheme brand={menu.restaurant}>
        <SuspendedMenuNotice restaurantName={menu.restaurant.name} />
      </BrandTheme>
    );
  }

  if (!isRestaurantOpen(menu.restaurant)) {
    return (
      <BrandTheme brand={menu.restaurant}>
        <ClosedMenuNotice
          restaurantName={menu.restaurant.name}
          hours={menu.restaurant}
        />
      </BrandTheme>
    );
  }

  const isDemoShowcase =
    restaurantSlug.trim().toLowerCase() === DEMO_SHOWCASE_SLUG;

  return (
    <BrandTheme brand={menu.restaurant}>
      <DemoShowcaseNotice enabled={isDemoShowcase} />
      <RestaurantMenu
        key={menu.restaurant.id}
        restaurant={menu.restaurant}
        table={menu.table}
        categories={menu.categories}
        dishes={menu.dishes}
        quickPrompts={menu.quickPrompts}
      />
    </BrandTheme>
  );
}
