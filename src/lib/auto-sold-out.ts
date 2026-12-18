import "server-only";

import { invalidateWaiterMenu } from "@/lib/ai-waiter-menu";
import { loadRestaurantFeatureState } from "@/lib/restaurant-features-server";
import { notifyStockOut } from "@/lib/staff-alerts";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

const CHUNK = 80;

type DishRow = { id: string; name: string; is_available: boolean; auto_sold_out: boolean };

export type StockShortage = {
  /** Dishes with at least one recipe ingredient below one serving. */
  shortDishIds: Set<string>;
  /** Ingredient names that are short, per dish. */
  shortIngredients: Map<string, string[]>;
  dishes: DishRow[];
};

async function inChunks<T>(ids: string[], load: (chunk: string[]) => Promise<T[]>) {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) out.push(...(await load(ids.slice(i, i + CHUNK))));
  return out;
}

/** Which dishes cannot be made from current stock. Null if recipes/stock are not set up. */
export async function findStockShortage(
  supabase: SupabaseClient,
  restaurantId: string,
): Promise<StockShortage | null> {
  const [dishRes, ingRes] = await Promise.all([
    supabase.from("dishes").select("id, name, is_available, auto_sold_out").eq("restaurant_id", restaurantId),
    supabase.from("ingredients").select("id, name, stock_qty").eq("restaurant_id", restaurantId),
  ]);
  if (dishRes.error || ingRes.error) return null;
  const dishes = (dishRes.data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name ?? ""),
    is_available: row.is_available !== false,
    auto_sold_out: row.auto_sold_out === true,
  }));
  const ingredients = new Map(
    (ingRes.data ?? []).map((row) => [String(row.id), { name: String(row.name ?? ""), stock: Number(row.stock_qty) || 0 }]),
  );
  if (!dishes.length || !ingredients.size) return { shortDishIds: new Set(), shortIngredients: new Map(), dishes };

  const recipes = await inChunks(dishes.map((dish) => dish.id), async (chunk) => {
    const res = await supabase.from("dish_recipes").select("dish_id, ingredient_id, quantity").in("dish_id", chunk);
    if (res.error) throw new Error(res.error.message);
    return (res.data ?? []) as Array<{ dish_id: string; ingredient_id: string; quantity: number }>;
  }).catch(() => null);
  if (!recipes) return null;

  const shortDishIds = new Set<string>();
  const shortIngredients = new Map<string, string[]>();
  for (const line of recipes) {
    const need = Number(line.quantity);
    const ingredient = ingredients.get(String(line.ingredient_id));
    if (!ingredient || !(need > 0)) continue;
    if (ingredient.stock < need) {
      const dishId = String(line.dish_id);
      shortDishIds.add(dishId);
      shortIngredients.set(dishId, [...(shortIngredients.get(dishId) ?? []), ingredient.name]);
    }
  }
  return { shortDishIds, shortIngredients, dishes };
}

/** How many dishes would leave the menu right now if the feature were on. */
export async function previewAutoSoldOut(restaurantId: string) {
  const shortage = await findStockShortage(createSupabaseAdminClient(), restaurantId);
  if (!shortage) return null;
  const names = shortage.dishes
    .filter((dish) => dish.is_available && shortage.shortDishIds.has(dish.id))
    .map((dish) => dish.name);
  return { count: names.length, names: names.slice(0, 8) };
}

function refreshMenus(restaurantId: string) {
  try {
    invalidateWaiterMenu(restaurantId);
    revalidatePath("/menu", "layout");
    revalidatePath("/admin/menu");
  } catch {
    // Outside a request (scripts): nothing to revalidate.
  }
}

/**
 * Takes dishes off the menu when an ingredient runs out and brings back the
 * ones it took off once stock is refilled. Dishes an admin switched off by
 * hand are never touched. With the feature off it only restores its own.
 */
export async function syncAutoSoldOut(restaurantId: string, options: { forceRestore?: boolean } = {}) {
  const supabase = createSupabaseAdminClient();
  const state = await loadRestaurantFeatureState(restaurantId);
  const enabled = state.features.auto_sold_out && !options.forceRestore;

  if (!enabled) {
    const restored = await supabase
      .from("dishes")
      .update({ is_available: true, auto_sold_out: false })
      .eq("restaurant_id", restaurantId)
      .eq("auto_sold_out", true)
      .select("id");
    if (!restored.error && (restored.data ?? []).length) refreshMenus(restaurantId);
    return { disabled: [] as string[], restored: (restored.data ?? []).length };
  }

  const shortage = await findStockShortage(supabase, restaurantId);
  if (!shortage) return { disabled: [] as string[], restored: 0 };

  const toDisable = shortage.dishes.filter((dish) => dish.is_available && shortage.shortDishIds.has(dish.id));
  const toRestore = shortage.dishes.filter(
    (dish) => dish.auto_sold_out && !shortage.shortDishIds.has(dish.id),
  );

  if (toDisable.length) {
    const res = await supabase
      .from("dishes")
      .update({ is_available: false, auto_sold_out: true })
      .eq("restaurant_id", restaurantId)
      .in("id", toDisable.map((dish) => dish.id));
    if (res.error) {
      console.error("[auto-sold-out] disable failed", res.error.message);
      return { disabled: [] as string[], restored: 0 };
    }
  }
  if (toRestore.length) {
    const res = await supabase
      .from("dishes")
      .update({ is_available: true, auto_sold_out: false })
      .eq("restaurant_id", restaurantId)
      .in("id", toRestore.map((dish) => dish.id));
    if (res.error) console.error("[auto-sold-out] restore failed", res.error.message);
  }
  if (toDisable.length || toRestore.length) refreshMenus(restaurantId);

  if (toDisable.length) {
    const ingredients = [...new Set(toDisable.flatMap((dish) => shortage.shortIngredients.get(dish.id) ?? []))];
    await notifyStockOut({
      restaurantId,
      dishes: toDisable.map((dish) => dish.name),
      ingredients,
    });
  }
  return { disabled: toDisable.map((dish) => dish.name), restored: toRestore.length };
}
