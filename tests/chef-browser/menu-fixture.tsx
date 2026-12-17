import { createRoot } from "react-dom/client";
import { RestaurantMenu, type MenuDish } from "@/components/menu/restaurant-menu";
import snapshot from "../../docs/audit/cost-menu.json";

// Already saved public menu; never refresh it from the test. No production table,
// image URLs, restaurant ID or database connection belongs in this fixture.
const dishes: MenuDish[] = snapshot.dishes.map(d => ({
  ...d, category_id: d.category ?? "Other", description: d.description ?? "", image_url: null,
}));
const categories = [...new Set(dishes.map(d => d.category_id))].map((name, order_index) => ({
  name, id: name, order_index,
}));

createRoot(document.getElementById("root")!).render(
  <RestaurantMenu
    restaurant={{ id: "audit-restaurant", name: snapshot.restaurant.name, service_fee_percent: snapshot.restaurant.service_fee_percent, logo: null }}
    table={{ id: "audit-table", table_number: "AUDIT" }}
    categories={categories}
    dishes={dishes}
  />,
);
