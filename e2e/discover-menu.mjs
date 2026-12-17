import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function parseEnv(path) {
  return Object.fromEntries(
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const index = line.indexOf("=");
        return [
          line.slice(0, index).trim(),
          line
            .slice(index + 1)
            .trim()
            .replace(/^['"]|['"]$/g, ""),
        ];
      }),
  );
}

const env = parseEnv(".env.local");
const host = new URL(env.NEXT_PUBLIC_SUPABASE_URL).host;
if (!host.startsWith("daohgs")) {
  console.error("Refusing non-local Supabase host:", host);
  process.exit(1);
}

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: restaurants, error } = await sb
  .from("restaurants")
  .select("id,name,slug,service_fee_percent");
if (error) {
  console.error(error.message);
  process.exit(1);
}

const house =
  (restaurants ?? []).find(
    (row) => /georgian/i.test(row.name ?? "") || /georgian/i.test(row.slug ?? ""),
  ) ?? restaurants?.[0];

const { data: tables } = await sb
  .from("tables")
  .select("id,table_number")
  .eq("restaurant_id", house.id);

const { data: cats } = await sb
  .from("categories")
  .select("id,name,name_en,station,menu_role")
  .eq("restaurant_id", house.id);

const { data: dishes } = await sb
  .from("dishes")
  .select(
    "id,name,name_en,name_ru,price,glass_price,bottle_price,is_available,allergens,category_id,description",
  )
  .eq("restaurant_id", house.id);

const catBy = Object.fromEntries((cats ?? []).map((row) => [row.id, row]));
const isBar = (dish) => {
  const cat = catBy[dish.category_id];
  return cat?.menu_role === "drink" || cat?.station === "bar";
};

const food = (dishes ?? []).find(
  (dish) => dish.is_available && Number(dish.price) > 0 && !isBar(dish) && dish.name_en,
);
const drink = (dishes ?? []).find(
  (dish) =>
    dish.is_available &&
    isBar(dish) &&
    (Number(dish.glass_price) > 0 || Number(dish.price) > 0),
);
const noAllergen = (dishes ?? []).find(
  (dish) =>
    dish.is_available &&
    (!dish.allergens || dish.allergens.length === 0) &&
    !isBar(dish),
);
const mains = (dishes ?? []).filter(
  (dish) => dish.is_available && !isBar(dish) && Number(dish.price) > 0,
);
const threshold = mains.length
  ? Math.min(...mains.map((dish) => Number(dish.price))) + 0.01
  : null;
const below = mains.filter((dish) => Number(dish.price) < (threshold ?? 0));

const { data: users } = await sb.auth.admin.listUsers({ perPage: 20 });

console.log(
  JSON.stringify(
    {
      restaurant: house,
      tables,
      counts: { dishes: dishes?.length ?? 0, categories: cats?.length ?? 0 },
      food: food && {
        id: food.id,
        name: food.name,
        name_en: food.name_en,
        name_ru: food.name_ru,
        price: food.price,
        category: catBy[food.category_id]?.name,
      },
      drink: drink && {
        id: drink.id,
        name: drink.name,
        name_en: drink.name_en,
        price: drink.price,
        glass_price: drink.glass_price,
        bottle_price: drink.bottle_price,
        category: catBy[drink.category_id]?.name,
      },
      noAllergen: noAllergen && {
        name: noAllergen.name,
        name_en: noAllergen.name_en,
      },
      priceThreshold: threshold,
      mainsBelow: below.length,
      users: (users?.users ?? []).map((user) => user.email),
    },
    null,
    2,
  ),
);
