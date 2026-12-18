import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isBarCategory } from "./rules";
import { matchesCatalogType } from "../src/lib/chef-catalog-facts";

export const TABLE_NUMBERS = {
  lunch: "E2E-A",
  tourist: "E2E-B",
  shared: "E2E-C",
  soldOut: "E2E-D",
  budget: "E2E-RU",
} as const;

const RESTORE_FILE = "e2e/.auth/availability.json";

export type CatalogDish = {
  id: string;
  name: string;
  name_en: string;
  name_ru: string;
  price: number;
  glassPrice: number | null;
  bottlePrice: number | null;
  prices: number[];
  lane: "food" | "bar";
  categoryId: string;
  categoryName: string;
  station: string;
  menuRole: string;
  available: boolean;
  allergensEmpty: boolean;
};

export type PickedDish = {
  id: string;
  name: string;
  name_en: string;
  name_ru: string;
  price: number;
  pour: "glass" | "bottle" | null;
  lane: "food" | "bar";
  station: string;
  menuRole: string;
};

export type MenuFixture = {
  restaurantId: string;
  restaurantName: string;
  slug: string;
  serviceFeePercent: number;
  dishCount: number;
  tables: Record<keyof typeof TABLE_NUMBERS, { id: string; number: string }>;
  food: PickedDish;
  drink: PickedDish;
  budgetDish: PickedDish;
  noAllergenName: string;
  noAllergenNameEn: string;
  pairBudget: number;
  priceThreshold: number;
  mainsBelow: string[];
  offMenuQuery: string;
  offMenuToken: string;
  catalog: CatalogDish[];
};

function parseEnv(path: string) {
  return Object.fromEntries(
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const index = line.indexOf("=");
        return [
          line.slice(0, index).trim(),
          line.slice(index + 1).trim().replace(/^['"]|['"]$/g, ""),
        ];
      }),
  );
}

export function localClient() {
  const env = parseEnv(".env.local");
  const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const host = new URL(url).host;
  if (!host.startsWith("daohgs")) {
    throw new Error(`Refusing non-local Supabase host: ${host}`);
  }
  return createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function localEnv() {
  return parseEnv(".env.local");
}

function assertTestTable(tableNumber: string) {
  if (!/^E2E-/.test(tableNumber)) {
    throw new Error(`Refusing to modify table ${tableNumber}`);
  }
}

function textList(value: unknown) {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value === "string" && value.trim()) return [value];
  return [];
}

function allergensEmpty(value: unknown) {
  return textList(value).every((item) => !item.trim());
}

function money(value: unknown) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100) / 100;
}

async function ensureTable(
  sb: SupabaseClient,
  restaurantId: string,
  tableNumber: string,
) {
  assertTestTable(tableNumber);
  const existing = await sb
    .from("tables")
    .select("id,table_number")
    .eq("restaurant_id", restaurantId)
    .eq("table_number", tableNumber)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data?.id) return String(existing.data.id);
  const created = await sb
    .from("tables")
    .insert({ restaurant_id: restaurantId, table_number: tableNumber })
    .select("id")
    .single();
  if (created.error || !created.data) {
    throw new Error(created.error?.message ?? "Could not create the test table.");
  }
  return String(created.data.id);
}

export async function clearTableOrders(
  sb: SupabaseClient,
  tableId: string,
  tableNumber: string,
) {
  assertTestTable(tableNumber);
  const carts = await sb.from("table_carts").delete().eq("table_id", tableId);
  if (carts.error) throw new Error(carts.error.message);
  const calls = await sb.from("waiter_calls").delete().eq("table_id", tableId);
  if (calls.error) throw new Error(calls.error.message);
}

export async function restorePendingAvailability(sb: SupabaseClient) {
  if (!existsSync(RESTORE_FILE)) return;
  const saved = JSON.parse(readFileSync(RESTORE_FILE, "utf8")) as {
    id?: string;
    is_available?: boolean;
  };
  if (saved.id) {
    await sb
      .from("dishes")
      .update({ is_available: saved.is_available !== false })
      .eq("id", saved.id);
  }
  unlinkSync(RESTORE_FILE);
}

export function rememberAvailability(id: string, isAvailable: boolean) {
  mkdirSync("e2e/.auth", { recursive: true });
  writeFileSync(
    RESTORE_FILE,
    JSON.stringify({ id, is_available: isAvailable }),
  );
}

export function forgetAvailability() {
  if (existsSync(RESTORE_FILE)) unlinkSync(RESTORE_FILE);
}

export async function loadFixture(
  sb: SupabaseClient,
  options?: { reset?: boolean },
): Promise<MenuFixture> {
  let restaurants = await sb
    .from("restaurants")
    .select("id,name,slug,service_fee_percent,hours_enabled,hours_open,hours_close");
  if (restaurants.error && /hours_/i.test(restaurants.error.message)) {
    restaurants = await sb
      .from("restaurants")
      .select("id,name,slug,service_fee_percent");
  }
  if (restaurants.error) throw new Error(restaurants.error.message);
  const house = (restaurants.data ?? []).find((row) =>
    /georgian house/i.test(String(row.name ?? "")),
  );
  if (!house) throw new Error("Georgian House was not found in the local database.");

  const { data: categories, error: categoryError } = await sb
    .from("categories")
    .select("id,name,station,menu_role")
    .eq("restaurant_id", house.id);
  if (categoryError) throw new Error(categoryError.message);
  const { data: dishes, error: dishError } = await sb
    .from("dishes")
    .select(
      "id,name,name_en,name_ru,price,glass_price,bottle_price,is_available,allergens,category_id,description",
    )
    .eq("restaurant_id", house.id);
  if (dishError) throw new Error(dishError.message);

  const catBy = Object.fromEntries(
    (categories ?? []).map((row) => [String(row.id), row]),
  );
  const catalog: CatalogDish[] = (dishes ?? []).map((dish) => {
    const category = catBy[String(dish.category_id)] ?? {};
    const lane = isBarCategory({
      station: category.station,
      menu_role: category.menu_role,
      name: category.name,
    })
      ? "bar"
      : "food";
    const price = money(dish.price) ?? 0;
    const glassPrice = money(dish.glass_price);
    const bottlePrice = money(dish.bottle_price);
    const prices = [...new Set([price, glassPrice, bottlePrice].filter((amount) => amount && amount > 0))] as number[];
    return {
      id: String(dish.id),
      name: String(dish.name ?? "").trim(),
      name_en: String(dish.name_en ?? "").trim(),
      name_ru: String(dish.name_ru ?? "").trim(),
      price,
      glassPrice,
      bottlePrice,
      prices,
      lane,
      categoryId: String(dish.category_id ?? ""),
      categoryName: String(category.name ?? ""),
      station: String(category.station ?? ""),
      menuRole: String(category.menu_role ?? ""),
      available: dish.is_available !== false,
      allergensEmpty: allergensEmpty(dish.allergens),
    };
  });

  const distinct = (dish: CatalogDish) =>
    Boolean(dish.name_en && dish.name_en !== dish.name && dish.name_ru && dish.name_ru !== dish.name);

  const food = catalog.find(
    (dish) => dish.available && dish.lane === "food" && dish.price > 0 && distinct(dish),
  );
  const drinkSource = catalog.find(
    (dish) =>
      dish.available &&
      dish.lane === "bar" &&
      (dish.glassPrice || dish.bottlePrice || dish.price > 0) &&
      dish.name_en &&
      dish.name_en !== dish.name,
  );
  const budgetSource =
    catalog.find(
      (dish) =>
        dish.available &&
        dish.lane === "food" &&
        dish.price > 0 &&
        dish.name_ru &&
        dish.name_ru !== dish.name &&
        dish.id !== food?.id,
    ) ??
    catalog
      .filter((dish) => dish.available && dish.lane === "food" && dish.price > 0 && dish.name_ru)
      .sort((a, b) => a.price - b.price)[0];
  const noAllergen = catalog.find(
    (dish) => dish.available && dish.allergensEmpty && dish.name_en,
  );
  if (!food || !drinkSource || !budgetSource || !noAllergen) {
    throw new Error("The live menu is missing a translated food, drink, budget dish, or dish with empty allergens.");
  }

  const drinkPour = drinkSource.glassPrice
    ? "glass"
    : drinkSource.bottlePrice
      ? "bottle"
      : null;
  const drinkPrice = drinkPour === "glass"
    ? drinkSource.glassPrice!
    : drinkPour === "bottle"
      ? drinkSource.bottlePrice!
      : drinkSource.price;

  // Real mains only, by the same rule the chef uses (no sauces, sides,
  // salads, soups or desserts).
  const mains = catalog.filter(
    (dish) =>
      dish.available &&
      dish.lane === "food" &&
      dish.price > 0 &&
      matchesCatalogType(
        { name: dish.name, name_en: dish.name_en, name_ru: dish.name_ru, category: dish.categoryName },
        "main",
      ),
  );
  const prices = [...new Set(mains.map((dish) => dish.price))].sort((a, b) => a - b);
  const cheapest = prices[0] ?? 0;
  const nextPrice = prices.find((price) => price > cheapest);
  const priceThreshold = nextPrice != null
    ? Number(((cheapest + nextPrice) / 2).toFixed(2))
    : Number((cheapest + 0.01).toFixed(2));
  const mainsBelow = mains
    .filter((dish) => dish.price < priceThreshold)
    .map((dish) => dish.name_en || dish.name);
  if (!mainsBelow.length) {
    throw new Error("The live menu has no main below the computed price threshold.");
  }

  const drinks = catalog.filter((dish) => dish.available && dish.lane === "bar");
  const cheapestDrink = Math.min(
    ...drinks.map((dish) => dish.glassPrice || dish.bottlePrice || dish.price || Number.POSITIVE_INFINITY),
  );
  // The chef checks budgets with the service fee included, so the fixture
  // budget must cover the cheapest main + drink plus the fee.
  const feeFactor = 1 + Number(house.service_fee_percent ?? 0) / 100;
  const pairBudget = Math.ceil(
    (cheapest + (Number.isFinite(cheapestDrink) ? cheapestDrink : 0)) * feeFactor,
  );

  const haystack = catalog
    .flatMap((dish) => [dish.name, dish.name_en, dish.name_ru, ...dish.prices.map(String)])
    .join(" ")
    .toLocaleLowerCase();
  const offMenuToken = haystack.includes("ზებრასუპი") ? "ქვარცხლიe2e" : "ზებრასუპი";

  const tables = {} as MenuFixture["tables"];
  for (const [key, number] of Object.entries(TABLE_NUMBERS) as Array<
    [keyof typeof TABLE_NUMBERS, string]
  >) {
    const id = await ensureTable(sb, String(house.id), number);
    if (options?.reset) await clearTableOrders(sb, id, number);
    tables[key] = { id, number };
  }

  if (options?.reset) {
    await sb.from("off_menu_requests").delete().eq("restaurant_id", house.id).eq("query_raw", offMenuToken);
    await sb
      .from("off_menu_requests")
      .delete()
      .eq("restaurant_id", house.id)
      .eq("query_key", offMenuToken.toLocaleLowerCase());
  }

  const pick = (dish: CatalogDish, price: number, pour: PickedDish["pour"]): PickedDish => ({
    id: dish.id,
    name: dish.name,
    name_en: dish.name_en,
    name_ru: dish.name_ru,
    price,
    pour,
    lane: dish.lane,
    station: dish.station,
    menuRole: dish.menuRole,
  });

  return {
    restaurantId: String(house.id),
    restaurantName: String(house.name),
    slug: String(house.slug),
    serviceFeePercent: Number(house.service_fee_percent ?? 0),
    dishCount: catalog.length,
    tables,
    food: pick(food, food.price, null),
    drink: pick(drinkSource, drinkPrice, drinkPour),
    budgetDish: pick(budgetSource, budgetSource.price, null),
    noAllergenName: noAllergen.name,
    noAllergenNameEn: noAllergen.name_en || noAllergen.name,
    pairBudget,
    priceThreshold,
    mainsBelow,
    offMenuQuery: `გაქვთ ${offMenuToken}`,
    offMenuToken,
    catalog,
  };
}

export async function callsForTable(sb: SupabaseClient, tableId: string) {
  const { data, error } = await sb
    .from("waiter_calls")
    .select("id,status,items,call_type,created_at,acknowledged_at,table_number")
    .eq("table_id", tableId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function offMenuCount(sb: SupabaseClient, restaurantId: string, token: string) {
  const { count, error } = await sb
    .from("off_menu_requests")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", restaurantId)
    .eq("query_raw", token);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function cleanupSimulation(sb: SupabaseClient, fixture: MenuFixture) {
  for (const table of Object.values(fixture.tables)) {
    await clearTableOrders(sb, table.id, table.number);
  }
  await sb
    .from("off_menu_requests")
    .delete()
    .eq("restaurant_id", fixture.restaurantId)
    .eq("query_raw", fixture.offMenuToken);
  await sb
    .from("off_menu_requests")
    .delete()
    .eq("restaurant_id", fixture.restaurantId)
    .eq("query_key", fixture.offMenuToken.toLocaleLowerCase());
}

export function staffPassword() {
  if (process.env.E2E_STAFF_PASSWORD) return process.env.E2E_STAFF_PASSWORD;
  return localEnv().LOCAL_DEV_PASSWORD || "";
}

function superAdminEmails() {
  const env = localEnv();
  const fromEnv = `${env.SUPER_ADMIN_EMAILS ?? ""},${env.NEXT_PUBLIC_SUPER_ADMIN_EMAILS ?? ""}`;
  return new Set(
    fromEnv
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

let cachedStaff: { email: string; password: string; role: string } | null = null;

export async function staffCredentials(sb: SupabaseClient, restaurantId: string) {
  if (cachedStaff?.email) return cachedStaff;
  const password = staffPassword();
  const blocked = superAdminEmails();
  const { data: admins } = await sb.from("super_admins").select("email");
  for (const row of admins ?? []) {
    const email = String(row.email ?? "").trim().toLowerCase();
    if (email) blocked.add(email);
  }

  const { data: restaurant } = await sb
    .from("restaurants")
    .select("manager_email")
    .eq("id", restaurantId)
    .maybeSingle();
  const { data: staff } = await sb
    .from("restaurant_staff")
    .select("email, role")
    .eq("restaurant_id", restaurantId);

  const preferred = process.env.E2E_STAFF_EMAIL?.trim().toLowerCase() ?? "";
  const ranked = [
    { email: String(restaurant?.manager_email ?? ""), role: "owner" },
    ...(staff ?? []).map((row) => ({
      email: String(row.email ?? ""),
      role: String(row.role ?? ""),
    })),
  ]
    .map((row) => ({ ...row, email: row.email.trim() }))
    .filter(
      (row) =>
        row.email.includes("@") &&
        !blocked.has(row.email.toLowerCase()) &&
        (row.role === "owner" || row.role === "manager"),
    )
    .sort((a, b) => {
      const score = (role: string) => (role === "owner" ? 0 : 1);
      const preferredScore = (email: string) =>
        preferred && email.toLowerCase() === preferred ? -1 : 0;
      return preferredScore(a.email) - preferredScore(b.email) || score(a.role) - score(b.role);
    });

  const env = localEnv();
  const anon = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  // No built-in fallback: the password comes only from the local env.
  const passwords = password ? [password] : [];
  for (const candidate of passwords) {
    for (const row of ranked) {
      const signed = await anon.auth.signInWithPassword({
        email: row.email,
        password: candidate,
      });
      if (signed.error) continue;
      await anon.auth.signOut();
      cachedStaff = { email: row.email, password: candidate, role: row.role || "owner" };
      return cachedStaff;
    }
  }
  return { email: "", password, role: "" };
}
