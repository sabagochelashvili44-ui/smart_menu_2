// Recover only public menu facts. Do not copy raw cache entries (they may
// include unrelated data). --test-db uses only scoped GETs, never writes.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const rid = "201fef2d-b39d-4103-ae7c-94bc7b386ae6";
const dir = ".next/dev/cache/fetch-cache";
const fields = "id name name_en name_ru description description_en description_ru price glass_price bottle_price category allergens ingredients is_available pairing_dish_ids wine_pairing calories protein carbs fat prep_minutes".split(" ");
function save(data, source, serviceFeePercent = null) {
  if (!data.length || !data.every(d=>d.id && d.name && "is_available" in d && "price" in d) || new Set(data.map(d=>d.id)).size !== data.length) throw Error("Incomplete menu");
  mkdirSync("docs/audit/fixtures", { recursive: true });
  writeFileSync("docs/audit/fixtures/georgian-house-menu.json", JSON.stringify({restaurantId:rid, source, serviceFeePercent, dishes:data.map(d=>Object.fromEntries(fields.filter(k=>k in d).map(k=>[k,d[k]])))},null,2)+"\n");
  console.log("Saved public menu rows:", data.length);
}
if (process.argv.includes("--test-db")) {
  const {parseEnv} = await import("node:util");
  const env = parseEnv(readFileSync(".env.local","utf8"));
  const url = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
  if (!/^daohgs[a-z]+\.supabase\.co$/.test(url.hostname) || url.protocol !== "https:") throw Error("Not the repository's E2E test database");
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const get = async (table, select, filter = "restaurant_id") => {
    const u = new URL(`/rest/v1/${table}`,url);
    u.searchParams.set("select",select);
    u.searchParams.set(filter,`eq.${rid}`);
    const res = await fetch(u,{headers:{apikey:key,Authorization:`Bearer ${key}`}, redirect:"error", signal:AbortSignal.timeout(10000)});
    if (!res.ok) {
      const {message} = await res.json();
      const missing = /column dishes\.(\w+) does not exist/.exec(message)?.[1];
      if (table==="dishes" && missing && select.split(",").includes(missing)) {
        console.log("Not present in test database:", missing);
        return get(table,select.split(",").filter(k=>k!==missing).join(","));
      }
      throw Error(`${table}: HTTP ${res.status}`);
    }
    return res.json();
  };
  const [r] = await get("restaurants","name,service_fee_percent","id");
  if (!r || !/georgian house/i.test(r.name)) throw Error("Restaurant identity mismatch");
  const cats = new Map((await get("categories","id,name")).map(c=>[c.id,c.name]));
  const dishes = await get("dishes", fields.filter(k=>k!=="category").concat("category_id").join(","));
  save(dishes.map(d=>({...d,category:cats.get(d.category_id)??null})), `Test DB GET; ${r.name}; ${new Date().toISOString()}`,r.service_fee_percent);
  process.exit(0);
}
let recovered = false;
for (const name of readdirSync(dir)) {
  let entry;
  try { entry = JSON.parse(readFileSync(join(dir, name), "utf8")); } catch { continue; }
  const body = entry.data?.body;
  if (typeof body !== "string") continue;
  let data;
  try { data = JSON.parse(body); } catch { continue; }
  console.log("cache entry", name.slice(0, 8), "rows", Array.isArray(data) ? data.length : 0, "matches restaurant tag", entry.tags?.includes(`waiter-menu:${rid}`) ?? false);
  if (!entry.tags?.includes(`waiter-menu:${rid}`) || !Array.isArray(data)) continue;
  console.log("Verified cached menu rows (not overwriting database snapshot):", data.length);
  recovered = true;
}
if (!recovered) { console.error("No verified restaurant cache found."); process.exitCode = 1; }
