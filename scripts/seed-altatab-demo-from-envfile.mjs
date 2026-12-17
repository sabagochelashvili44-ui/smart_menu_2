import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";

const envPath = process.argv[2] || ".env.local";
const env = Object.fromEntries(
  readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1).replace(/^["']|["']$/g, "")];
    }),
);

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  env.SUPABASE_SERVICE_ROLE_KEY ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error("missing supabase env in", envPath);
  process.exit(1);
}

try {
  console.log("target host", new URL(url).host);
} catch {
  console.error("invalid supabase url");
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

const { data: existing, error: existingErr } = await sb
  .from("restaurants")
  .select("id,slug,name")
  .eq("slug", "altatab-demo")
  .maybeSingle();

if (existingErr) {
  console.error("lookup failed", existingErr.message);
  process.exit(1);
}

if (existing?.id) {
  const { data: tables } = await sb
    .from("tables")
    .select("id,table_number")
    .eq("restaurant_id", existing.id);
  const { count } = await sb
    .from("dishes")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", existing.id);
  console.log(
    "already exists",
    existing.id,
    "tables",
    tables?.length ?? 0,
    "dishes",
    count ?? 0,
  );
  if ((tables?.length ?? 0) >= 1 && (count ?? 0) > 0) process.exit(0);
}

await sb.from("restaurants").delete().eq("slug", "altatab-demo");
await sb.from("restaurants").delete().eq("name", "AltaTab Demo");

const { data: rest, error: rErr } = await sb
  .from("restaurants")
  .insert({
    name: "AltaTab Demo",
    slug: "altatab-demo",
    logo: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80",
    logo_url:
      "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80",
    primary_color: "#6d0808",
    secondary_color: "#757d6f",
    bg_color: "#eeead7",
    font: "noto-sans-georgian",
    manager_email: "demo@altatab.com",
  })
  .select("id")
  .single();

if (rErr) {
  console.error("restaurant insert", rErr.message);
  process.exit(1);
}

const rid = rest.id;
console.log("created restaurant", rid);

const { error: tErr } = await sb.from("tables").insert([
  { restaurant_id: rid, table_number: "1" },
  { restaurant_id: rid, table_number: "2" },
]);
if (tErr) {
  console.error("tables", tErr.message);
  process.exit(1);
}

const { error: sErr } = await sb.from("restaurant_staff").insert({
  restaurant_id: rid,
  email: "demo@altatab.com",
  role: "owner",
});
if (sErr) console.error("staff", sErr.message);

const cats = [
  { name: "წინაკერძები", name_en: "Starters", name_ru: "Закуски", order_index: 0 },
  { name: "ძირითადი", name_en: "Mains", name_ru: "Основные", order_index: 1 },
  { name: "სასმელები", name_en: "Drinks", name_ru: "Напитки", order_index: 2 },
];

const { data: catRows, error: cErr } = await sb
  .from("categories")
  .insert(cats.map((c) => ({ ...c, restaurant_id: rid })))
  .select("id,name");
if (cErr) {
  console.error("categories", cErr.message);
  process.exit(1);
}

const byName = Object.fromEntries(catRows.map((c) => [c.name, c.id]));

const dishes = [
  ["წინაკერძები", "ციტრუსის სალათი", "დემო სალათი — ფოთლები, ციტრუსი და მსუბუქი ვინეგრეტი.", "Citrus Demo Salad", "Leafy greens, citrus segments, and a light vinaigrette.", "Цитрусовый демо-салат", "Зелень, цитрус и лёгкий винегрет.", 9.5, 8, "https://images.unsplash.com/photo-1512621776951-a57141f12e6d?auto=format&fit=crop&w=1200&q=80", []],
  ["წინაკერძები", "სახლის სუპი", "თბილი დემო სუპი — სეზონური ბოსტნეული.", "House Sample Soup", "Warm seasonal vegetable broth.", "Домашний демо-суп", "Тёплый овощной бульон.", 8, 9, "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1200&q=80", []],
  ["ძირითადი", "შემწვარი ნიმუში", "დემო ძირითადი კერძი — შემწვარი პროტეინი და გარნირი.", "Roasted Sample Plate", "Roasted protein with seasonal sides.", "Жареное демо-блюдо", "Жареный белок с гарниром.", 22, 7, "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1200&q=80", []],
  ["ძირითადი", "პასტა დემო", "კრემოვანი დემო პასტა.", "Creamy Demo Pasta", "Creamy pasta plate for demo.", "Кремовая демо-паста", "Кремовая паста.", 16.5, 8, "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=1200&q=80", ["gluten", "dairy"]],
  ["ძირითადი", "ბოსტნეულის თეფში", "გრილზე შემწვარი ბოსტნეული.", "Garden Grill Plate", "Grilled vegetables.", "Овощная демо-тарелка", "Овощи-гриль.", 14, 9, "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=80", []],
  ["სასმელები", "დემო წითელი", "შუშა დემო წითელი ღვინო.", "Demo Red Pour", "A glass of red wine sample.", "Демо красное", "Бокал красного вина.", 10, 10, "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=1200&q=80", ["sulfites"]],
  ["სასმელები", "ცქრიალა ლიმონათი", "გაზირებული დემო ლიმონათი.", "Sparkling Demo Lemonade", "Sparkling lemonade placeholder.", "Газированный демо-лимонад", "Газированный лимонад.", 4.5, 11, "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=1200&q=80", []],
  ["სასმელები", "ესპრესო დემო", "მოკლე ესპრესო.", "Demo Espresso", "Short espresso shot.", "Демо эспрессо", "Короткий эспрессо.", 3.5, 12, "https://images.unsplash.com/photo-1514432324607-a09d9b4a3a74?auto=format&fit=crop&w=1200&q=80", []],
];

const payload = dishes.map((d) => ({
  restaurant_id: rid,
  category_id: byName[d[0]],
  name: d[1],
  description: d[2],
  name_en: d[3],
  description_en: d[4],
  name_ru: d[5],
  description_ru: d[6],
  price: d[7],
  margin_score: d[8],
  image_url: d[9],
  allergens: d[10],
  is_available: true,
}));

const { error: dErr } = await sb.from("dishes").insert(payload);
if (dErr) {
  console.error("dishes", dErr.message);
  process.exit(1);
}

console.log("seeded dishes", payload.length);
console.log("ok /menu/altatab-demo/table/1");
