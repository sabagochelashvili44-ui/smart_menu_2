import "server-only";

import type { AssistantDish } from "@/lib/ai-assistant";
import { parseNutritionInput, parsePrepMinutes } from "@/lib/dish-nutrition";
import { parsePortionSize, parseServes } from "@/lib/dish-portion";
import { invalidateGeminiMenuCache } from "@/lib/gemini-menu-cache";
import { normalizeDishPrices } from "@/lib/menu-lane";
import { invalidateMenuTranslateCache } from "@/lib/menu-translate-cache";
import { normalizeMenuTextList } from "@/lib/menu-list-normalize";
import { parseServiceFeePercent } from "@/lib/service-fee";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { revalidateTag, unstable_cache } from "next/cache";

const MENU_REVALIDATE_SECONDS = 45;

function waiterMenuTag(restaurantId: string) {
  return `waiter-menu:${restaurantId}`;
}

function waiterRestaurantTag(restaurantId: string) {
  return `waiter-restaurant:${restaurantId}`;
}

export function invalidateWaiterMenu(restaurantId: string) {
  if (!restaurantId) return;
  revalidateTag(waiterMenuTag(restaurantId), { expire: 0 });
  invalidateGeminiMenuCache(restaurantId);
  invalidateMenuTranslateCache(restaurantId);
}

export function invalidateWaiterRestaurant(restaurantId: string) {
  if (!restaurantId) return;
  revalidateTag(waiterRestaurantTag(restaurantId), "max");
  invalidateGeminiMenuCache(restaurantId);
  invalidateMenuTranslateCache(restaurantId);
}

export function invalidateWaiterCaches(restaurantId: string) {
  invalidateWaiterMenu(restaurantId);
  invalidateWaiterRestaurant(restaurantId);
}

export async function loadWaiterRestaurant(restaurantId: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("restaurants")
    .select("name, service_fee_percent")
    .eq("id", restaurantId)
    .maybeSingle();
  if (error) throw new Error("WAITER_RESTAURANT_FETCH_FAILED", { cause: error });
  const row = (data ?? {}) as { name?: unknown; service_fee_percent?: unknown };
  return {
    name: String(row.name ?? "").trim(),
    percent: parseServiceFeePercent(row.service_fee_percent),
  };
}

export async function loadWaiterRestaurantServiceFee(restaurantId: string) {
  const { percent } = await loadWaiterRestaurant(restaurantId);
  return percent;
}

const DISH_I18N = "name_en, name_ru, description_en, description_ru";
const DISH_SELECT_FULL =
  `id, name, price, bottle_price, glass_price, description, category_id, ingredients, allergens, calories, protein, carbs, fat, is_available, prep_minutes, wine_pairing, pairing_dish_ids, serves, portion_size, ${DISH_I18N}`;
const LIVE_COLUMNS = "id, is_available, price, bottle_price, glass_price";
const REQUIRED_COLUMNS = new Set(["id", "name", "category_id", "price", "is_available"]);
const DISH_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asTextList(value: unknown): string[] | null {
  return normalizeMenuTextList(value);
}

function asPairingIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const id = String(item ?? "").trim();
    if (!DISH_UUID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function mapWaiterDish(
  row: Record<string, unknown>,
  categoryNameById: Map<string, string>,
): AssistantDish {
  const categoryId = String(row.category_id ?? "");
  return {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    name_en: row.name_en ? String(row.name_en) : null,
    name_ru: row.name_ru ? String(row.name_ru) : null,
    description: row.description ? String(row.description) : null,
    description_en: row.description_en ? String(row.description_en) : null,
    description_ru: row.description_ru ? String(row.description_ru) : null,
    ...normalizeDishPrices(row),
    allergens: asTextList(row.allergens),
    ingredients: asTextList(row.ingredients),
    wine_pairing: row.wine_pairing ? String(row.wine_pairing) : null,
    pairing_dish_ids: asPairingIds(row.pairing_dish_ids),
    category: categoryNameById.get(categoryId) ?? null,
    is_available: row.is_available !== false,
    calories: parseNutritionInput(row.calories),
    protein: parseNutritionInput(row.protein),
    carbs: parseNutritionInput(row.carbs),
    fat: parseNutritionInput(row.fat),
    prep_minutes: parsePrepMinutes(row.prep_minutes),
    serves: parseServes(row.serves),
    portion_size: parsePortionSize(row.portion_size),
  };
}

async function fetchCategories(restaurantId: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name")
    .eq("restaurant_id", restaurantId);
  if (error || !data) throw new Error("WAITER_CATEGORY_FETCH_FAILED", { cause: error });
  return new Map<string, string>(data.map(row => [String(row.id), String(row.name ?? "")]));
}

function missingColumn(error: { message: string }) {
  // PostgreSQL (42703) and PostgREST schema-cache (PGRST204) formats.
  return (
    /\bcolumn (?:[\w"]+\.)?["']?(\w+)["']? does not exist/i.exec(error.message)?.[1] ??
    /could not find the '(\w+)' column/i.exec(error.message)?.[1]
  );
}

async function fetchDishRows(
  restaurantId: string, select: string, categories?: Map<string, string>,
): Promise<Record<string, unknown>[]> {
  const supabase = createSupabaseAdminClient();
  let columns = select.split(", ");
  let categoryIds: string[] | undefined;
  for (;;) {
    const query = supabase.from("dishes").select(columns.join(", "));
    const { data, error } = await (categoryIds
      ? query.in("category_id", categoryIds)
      : query.eq("restaurant_id", restaurantId));
    if (!error && Array.isArray(data)) return data as unknown as Record<string, unknown>[];
    const missing = error && missingColumn(error);
    if (missing === "restaurant_id" && !categoryIds) {
      categoryIds = [...(categories ?? await fetchCategories(restaurantId)).keys()];
      if (!categoryIds.length) return [];
    } else if (missing && !REQUIRED_COLUMNS.has(missing) && columns.includes(missing)) {
      columns = columns.filter(c => c !== missing);
    } else {
      throw new Error("WAITER_DISH_FETCH_FAILED", { cause: error });
    }
  }
}

async function fetchWaiterMenuDishes(restaurantId: string) {
  const categories = await fetchCategories(restaurantId);
  const rows = await fetchDishRows(restaurantId, DISH_SELECT_FULL, categories);
  return rows.map(row => mapWaiterDish(row, categories));
}

export async function loadWaiterMenuDishes(restaurantId: string) {
  if (!restaurantId) throw new Error("WAITER_RESTAURANT_REQUIRED");
  const liveRows = await fetchDishRows(restaurantId, LIVE_COLUMNS);
  const live = new Map(liveRows.map(row => [String(row.id), row]));
  const dishes = await unstable_cache(
    () => fetchWaiterMenuDishes(restaurantId),
    ["waiter-menu-v3", restaurantId],
    { revalidate: MENU_REVALIDATE_SECONDS, tags: [waiterMenuTag(restaurantId)] },
  )();
  if (dishes.length !== live.size || dishes.some(dish => !live.has(dish.id ?? ""))) {
    const fresh = await fetchWaiterMenuDishes(restaurantId);
    invalidateWaiterMenu(restaurantId);
    return fresh;
  }
  return dishes.map(dish => {
    const row = live.get(dish.id!)!;
    return { ...dish, ...normalizeDishPrices(row), is_available: row.is_available !== false };
  });
}

export function filterMenuBySelectedTag(
  dishes: AssistantDish[],
  selectedTag?: string | null,
) {
  const available = dishes.filter((dish) => dish.is_available !== false);
  const tag = selectedTag?.trim().toLowerCase();
  if (
    !tag ||
    /^(all|other|something else|more|სხვა|სხვა რამე|ყველა|другое|еще|ещё)$/i.test(
      tag,
    )
  ) {
    return available;
  }

  if (tag === "meat") {
    const matched = available.filter((dish) => {
      const category = (dish.category ?? "").trim().toLowerCase();
      const blob = `${category} ${dish.name.toLowerCase()} ${(dish.description ?? "").toLowerCase()}`;
      return (
        category === "main" ||
        category.startsWith("main ") ||
        /main|grill|meat|khinkali|მწვად|ხორც|ძირითად|ცხელი კერძ|ხინკალ|ქაბაბ|ჩაშუშულ|შქმერულ|ხარჩო|мангал|основн|хинкал|мяс/.test(
          blob,
        )
      );
    });
    return matched.length ? matched : available;
  }

  const matched = available.filter((dish) =>
    (dish.category ?? "").toLowerCase().includes(tag),
  );
  return matched.length ? matched : available;
}
