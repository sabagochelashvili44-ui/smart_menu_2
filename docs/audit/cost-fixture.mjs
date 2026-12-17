// Read-only public menu snapshot. No admin credentials, writing to DB, or AI calls.
import env from "@next/env";
import { writeFileSync } from "node:fs";
env.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
async function get(resource, params) {
  const url = new URL(`/rest/v1/${resource}`, base);
  url.search = new URLSearchParams(params);
  const res = await fetch(url, {headers:{apikey:key,Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(10000)});
  if (!res.ok) {
    const body = await res.json().catch(()=>({}));
    const column = /column dishes\.(\w+) does not exist/.exec(body.message)?.[1];
    throw Object.assign(Error(`Public ${resource} lookup: HTTP ${res.status}`),{column});
  }
  return res.json();
}
const [r] = await get("restaurants",{select:"id,name,service_fee_percent",slug:"eq.georgian-house"});
if (!r) throw Error("No public Georgian House row");
const scope = {restaurant_id:`eq.${r.id}`};
const cats = await get("categories",{...scope,select:"id,name"});
const fields = "id,category_id,name,name_en,name_ru,description,description_en,description_ru,price,allergens,ingredients,pairing_dish_ids,wine_pairing,is_available,calories,carbs,protein,fat,prep_minutes";
let dishes;
let cols=(fields+",bottle_price,glass_price").split(",");
while (!dishes) {
  try { dishes = await get("dishes",{...scope,select:cols.join(","),order:"id.asc"}); }
  catch(e) { if(!cols.includes(e.column))throw e;cols=cols.filter(c=>c!==e.column); }
}
if (!dishes.length || dishes.length >= 1000) throw Error("No menu or possible truncation");
const names = new Map(cats.map(c=>[c.id,c.name]));
for (const d of dishes) { d.category=names.get(d.category_id)??null;delete d.category_id; }
writeFileSync(new URL("./cost-menu.json",import.meta.url), JSON.stringify({source:"Public Georgian House menu, read-only snapshot; no order popularity", restaurant:r, dishes},null,1)+"\n");
console.log({restaurant:r.name,dishes:dishes.length,available:dishes.filter(d=>d.is_available!==false).length,serviceFeePercent:r.service_fee_percent});
