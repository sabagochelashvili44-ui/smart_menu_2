// Token breakdown of the chef prompt for a real restaurant menu.
// Usage: npx tsx --tsconfig tsconfig.json scripts/chef-prompt-size.ts [restaurantId]
// Uses Gemini countTokens (free) so numbers match billing tokenization.
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import {
  buildCacheableChefSystemPrompt,
  buildChefTurnPrompt,
  pickFocusedDishes,
  type AssistantDish,
} from "@/lib/ai-assistant";
import { buildDishRefCodec } from "@/lib/chef-dish-refs";

const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
) as Record<string, string>;

const restaurantId = process.argv[2] || "201fef2d-b39d-4103-ae7c-94bc7b386ae6";
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY || env.GOOGLE_API_KEY });

async function main() {
async function count(text: string) {
  const res = await ai.models.countTokens({
    model: "gemini-3.5-flash-lite",
    contents: [{ role: "user", parts: [{ text }] }],
  });
  return res.totalTokens ?? 0;
}

const { data: restaurant } = await supabase
  .from("restaurants")
  .select("name, service_fee_percent")
  .eq("id", restaurantId)
  .single();
const { data: categories = [] } = await supabase
  .from("categories")
  .select("id, name")
  .eq("restaurant_id", restaurantId);
const categoryName = new Map((categories ?? []).map((c) => [c.id, c.name]));
const { data: rows = [] } = await supabase
  .from("dishes")
  .select("*")
  .in("category_id", (categories ?? []).map((c) => c.id));

const dishes: AssistantDish[] = (rows ?? []).map((row) => ({
  ...row,
  id: String(row.id),
  category: categoryName.get(row.category_id) ?? null,
  price: Number(row.price) || 0,
  ingredients: row.ingredients ?? [],
  allergens: row.allergens ?? [],
  pairing_dish_ids: row.pairing_dish_ids ?? [],
  is_available: row.is_available !== false,
})) as AssistantDish[];

const fee = Number(restaurant?.service_fee_percent) || 0;
const name = restaurant?.name ?? "Restaurant";
const question = "მსუბუქი რამე მინდა, ზედმეტად მაძღარი არ იყოს";
const focused = pickFocusedDishes(dishes, question, []);

const refs = buildDishRefCodec(dishes.map((d) => d.id));
const rawParts: Record<string, string> = {
  "cached system prompt (both routes)": buildCacheableChefSystemPrompt(name, dishes, "ka", {
    serviceFeePercent: fee,
    includeIndex: true,
  }),
  "turn prompt (lite route)": buildChefTurnPrompt(dishes, "ka", { serviceFeePercent: fee }, focused, {
    includeCartPairing: false,
    includeFilters: true,
    guestMessage: question,
  }),
  "turn prompt (flash route)": buildChefTurnPrompt(dishes, "ka", { serviceFeePercent: fee }, focused, {
    guestMessage: question,
  }),
};

const parts: Record<string, string> = Object.fromEntries(
  Object.entries(rawParts).map(([k, v]) => [k, refs.compress(v)]),
);

console.log(`${name}: ${dishes.length} dishes, ${focused.length} focused FULL cards\n`);
for (const [label, text] of Object.entries(parts)) {
  console.log(`${label.padEnd(34)} chars ${String(text.length).padStart(6)}  tokens ${String(await count(text)).padStart(6)}`);
}
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
