"use server";

import { saveAdminCategory } from "@/app/admin/actions";
import { invalidateWaiterMenu } from "@/lib/ai-waiter-menu";
import { parseNutritionInput, parsePrepMinutes } from "@/lib/dish-nutrition";
import { saveImportedRecipes } from "@/lib/dish-recipes";
import { normalizeDishPrices, resolveMenuServing } from "@/lib/menu-lane";
import type { MenuImportCommitItem } from "@/lib/menu-import/types";
import { resolveLane } from "@/lib/menu-import/validate";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { requireAdminUser } from "@/lib/supabase/server";
import { getActiveRestaurant, requireTenantRestaurant } from "@/lib/tenant";
import { revalidatePath } from "next/cache";

async function requireMenuEditorRestaurant() {
  await requireAdminUser();
  const ctx = await requireTenantRestaurant();
  const restaurant = ctx.restaurant ?? (await getActiveRestaurant());
  if (!restaurant) {
    return { restaurant: null, error: "რესტორანი ვერ მოიძებნა." };
  }
  if (
    !ctx.isSuperAdmin &&
    ctx.staffRole !== "owner" &&
    ctx.staffRole !== "manager"
  ) {
    return { restaurant: null, error: "წვდომა აკრძალულია." };
  }
  return { restaurant, error: null };
}

function normalizeCategoryKey(name: string) {
  return name.trim().toLocaleLowerCase("ka");
}

function validateCommitItem(item: MenuImportCommitItem, index: number) {
  const category = String(item.category ?? "").trim();
  const name = String(item.name ?? "").trim();
  if (!category) return `სტრიქონი ${index + 1}: კატეგორია ცარიელია.`;
  if (!name) return `სტრიქონი ${index + 1}: დასახელება ცარიელია.`;
  const lane = resolveLane(item.lane, category);
  if (lane === "bar" && !resolveMenuServing(item)) {
    return `სტრიქონი ${index + 1} (${name}): სასმელს სჭირდება ფასი.`;
  }
  return null;
}

/**
 * ONLY write path for menu import. Uses the same saveAdminCategory / saveAdminDish
 * path as manual admin forms. Call only after explicit user confirmation.
 */
export async function commitMenuImport(items: MenuImportCommitItem[]) {
  const { restaurant, error: authError } = await requireMenuEditorRestaurant();
  if (!restaurant) {
    return {
      error: authError ?? "რესტორანი ვერ მოიძებნა.",
      categoriesCreated: 0,
      dishesCreated: 0,
      pairingsLinked: 0,
      pairingsSkipped: 0,
    };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return {
      error: "დასადასტურებელი პოზიცია არ არის.",
      categoriesCreated: 0,
      dishesCreated: 0,
      pairingsLinked: 0,
      pairingsSkipped: 0,
    };
  }

  if (items.length > 500) {
    return {
      error: "ერთდროულად მაქსიმუმ 500 პოზიციის იმპორტი შეიძლება.",
      categoriesCreated: 0,
      dishesCreated: 0,
      pairingsLinked: 0,
      pairingsSkipped: 0,
    };
  }

  for (let i = 0; i < items.length; i += 1) {
    const issue = validateCommitItem(items[i], i);
    if (issue) {
      return {
        error: issue,
        categoriesCreated: 0,
        dishesCreated: 0,
        pairingsLinked: 0,
        pairingsSkipped: 0,
      };
    }
  }

  const supabase = createSupabaseAdminClient();
  const { data: existingCategories, error: catLoadError } = await supabase
    .from("categories")
    .select("id, name, station, menu_role")
    .eq("restaurant_id", restaurant.id);

  if (catLoadError) {
    return {
      error: catLoadError.message,
      categoriesCreated: 0,
      dishesCreated: 0,
      pairingsLinked: 0,
      pairingsSkipped: 0,
    };
  }

  const categoryIdByKey = new Map<string, string>();
  for (const row of existingCategories ?? []) {
    categoryIdByKey.set(
      normalizeCategoryKey(String(row.name)),
      String(row.id),
    );
  }

  let categoriesCreated = 0;
  const uniqueCategories = new Map<
    string,
    {
      name: string;
      name_en: string | null;
      name_ru: string | null;
      lane: "food" | "bar";
    }
  >();
  for (const item of items) {
    const name = item.category.trim();
    const key = normalizeCategoryKey(name);
    if (!uniqueCategories.has(key)) {
      uniqueCategories.set(key, {
        name,
        name_en: item.category_en,
        name_ru: item.category_ru,
        lane: resolveLane(item.lane, name),
      });
    }
  }

  for (const [key, meta] of uniqueCategories) {
    if (categoryIdByKey.has(key)) continue;
    const created = await saveAdminCategory({
      name: meta.name,
      name_en: meta.name_en,
      name_ru: meta.name_ru,
      station: meta.lane === "bar" ? "bar" : "kitchen",
      menu_role: meta.lane === "bar" ? "drink" : "food",
    });
    if (created.error || !created.category?.id) {
      return {
        error: created.error ?? `კატეგორია ვერ შეიქმნა: ${meta.name}`,
        categoriesCreated,
        dishesCreated: 0,
        pairingsLinked: 0,
        pairingsSkipped: 0,
      };
    }
    categoryIdByKey.set(key, String(created.category.id));
    categoriesCreated += 1;
  }

  function optionalText(value: string | null | undefined) {
    const text = String(value ?? "").trim();
    return text ? text : null;
  }

  const dishRows = [];
  for (const item of items) {
    const categoryId = categoryIdByKey.get(
      normalizeCategoryKey(item.category),
    );
    if (!categoryId) {
      return {
        error: `კატეგორია ვერ მოიძებნა: ${item.category}`,
        categoriesCreated,
        dishesCreated: 0,
        pairingsLinked: 0,
        pairingsSkipped: 0,
      };
    }
    dishRows.push({
      restaurant_id: restaurant.id,
      category_id: categoryId,
      name: item.name.trim(),
      description: String(item.description ?? "").trim(),
      ...normalizeDishPrices(item),
      image_url: null as string | null,
      allergens: item.allergens ?? [],
      ingredients: item.ingredients ?? [],
      is_available: item.is_available !== false,
      calories: parseNutritionInput(item.calories),
      protein: parseNutritionInput(item.protein),
      carbs: parseNutritionInput(item.carbs),
      fat: parseNutritionInput(item.fat),
      prep_minutes: parsePrepMinutes(item.prep_minutes),
      name_en: optionalText(item.name_en),
      name_ru: optionalText(item.name_ru),
      description_en: optionalText(item.description_en),
      description_ru: optionalText(item.description_ru),
      pairing_dish_ids: [] as string[],
      margin_score: 5,
      recipe: item.recipe ?? [],
      pairing_names: item.pairing_names ?? [],
    });
  }

  const created: Array<{
    id: string;
    pairing_names: string[];
    recipe: MenuImportCommitItem["recipe"];
  }> = [];
  const chunkSize = 40;
  for (let offset = 0; offset < dishRows.length; offset += chunkSize) {
    const chunk = dishRows.slice(offset, offset + chunkSize);
    const payload = chunk.map(({ recipe: _recipe, pairing_names: _names, ...row }) => row);
    const inserted = await supabase
      .from("dishes")
      .insert(payload)
      .select("id, name, category_id");
    if (inserted.error) {
      return {
        error: inserted.error.message,
        categoriesCreated,
        dishesCreated: created.length,
        pairingsLinked: 0,
        pairingsSkipped: 0,
      };
    }
    const unused = [...(inserted.data ?? [])];
    for (const row of chunk) {
      const matchIndex = unused.findIndex(
        (dish) =>
          String(dish.name) === row.name &&
          String(dish.category_id) === row.category_id,
      );
      const match = matchIndex >= 0 ? unused.splice(matchIndex, 1)[0] : unused.shift();
      if (!match?.id) {
        return {
          error: `პოზიცია ვერ შეინახა: ${row.name}`,
          categoriesCreated,
          dishesCreated: created.length,
          pairingsLinked: 0,
          pairingsSkipped: 0,
        };
      }
      created.push({
        id: String(match.id),
        pairing_names: row.pairing_names,
        recipe: row.recipe,
      });
    }
  }
  const dishesCreated = created.length;

  try {
    await saveImportedRecipes(
      supabase,
      restaurant.id,
      created.map((row) => ({ dishId: row.id, lines: row.recipe })),
    );
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "რეცეპტურა ვერ შეინახა.",
      categoriesCreated,
      dishesCreated,
      pairingsLinked: 0,
      pairingsSkipped: 0,
    };
  }

  let pairingsLinked = 0;
  let pairingsSkipped = 0;
  const needsPairings = created.some((row) => row.pairing_names.length > 0);
  if (needsPairings) {
    const { data: menuDishes } = await supabase
      .from("dishes")
      .select("id, name, name_en, name_ru")
      .eq("restaurant_id", restaurant.id);
    const byName = new Map<string, string[]>();
    const addName = (label: unknown, id: string) => {
      const key = String(label ?? "")
        .trim()
        .toLocaleLowerCase("ka");
      if (!key) return;
      const list = byName.get(key) ?? [];
      if (!list.includes(id)) list.push(id);
      byName.set(key, list);
    };
    for (const dish of menuDishes ?? []) {
      const id = String(dish.id);
      addName(dish.name, id);
      addName(dish.name_en, id);
      addName(dish.name_ru, id);
    }

    const pairingUpdates: Array<{
      id: string;
      ids: string[];
      names: string[];
    }> = [];
    for (const row of created) {
      if (!row.pairing_names.length) continue;
      const ids: string[] = [];
      for (const rawName of row.pairing_names) {
        const matches = (byName.get(rawName.trim().toLocaleLowerCase("ka")) ?? []).filter(
          (id) => id !== row.id,
        );
        if (!matches.length) {
          pairingsSkipped += 1;
          continue;
        }
        if (!ids.includes(matches[0])) ids.push(matches[0]);
      }
      if (!ids.length) continue;
      pairingUpdates.push({ id: row.id, ids, names: row.pairing_names });
    }

    for (let offset = 0; offset < pairingUpdates.length; offset += 20) {
      const chunk = pairingUpdates.slice(offset, offset + 20);
      const results = await Promise.all(
        chunk.map((row) =>
          supabase
            .from("dishes")
            .update({ pairing_dish_ids: row.ids })
            .eq("id", row.id)
            .eq("restaurant_id", restaurant.id),
        ),
      );
      for (let i = 0; i < results.length; i += 1) {
        const updated = results[i];
        if (updated.error && /pairing_dish_ids/i.test(updated.error.message)) {
          pairingsSkipped += chunk[i].names.length;
          continue;
        }
        if (updated.error) {
          return {
            error: updated.error.message,
            categoriesCreated,
            dishesCreated,
            pairingsLinked,
            pairingsSkipped,
          };
        }
        pairingsLinked += chunk[i].ids.length;
      }
    }
  }

  invalidateWaiterMenu(restaurant.id);
  revalidatePath("/admin/menu");
  revalidatePath("/menu", "layout");

  return {
    error: null as string | null,
    categoriesCreated,
    dishesCreated,
    pairingsLinked,
    pairingsSkipped,
  };
}
