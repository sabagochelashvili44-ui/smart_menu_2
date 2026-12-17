import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1).replace(/^["']|["']$/g, "")];
    }),
);

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});

const { data: r, error: rErr } = await admin
  .from("restaurants")
  .select("id,slug,name,subscription_status,hours_enabled")
  .eq("slug", "altatab-demo")
  .maybeSingle();
console.log("admin restaurant", r, rErr);

if (!r) process.exit(1);

const { data: tables } = await admin
  .from("tables")
  .select("id,table_number")
  .eq("restaurant_id", r.id);
console.log("tables", tables);

const { data: cats } = await admin
  .from("categories")
  .select("id,name")
  .eq("restaurant_id", r.id);
console.log("categories", cats?.length ?? 0);

const { data: dishes } = await admin
  .from("dishes")
  .select("id,name,is_available")
  .eq("restaurant_id", r.id);
console.log("dishes", dishes?.length ?? 0);

const { data: ar, error: ae } = await anon
  .from("restaurants")
  .select("id,slug")
  .eq("slug", "altatab-demo")
  .maybeSingle();
console.log("anon restaurant", ar, ae);

const live = await fetch("https://www.altatab.com/menu/altatab-demo/table/1");
console.log("live status", live.status);
const text = await live.text();
console.log("live has Restaurant not found", /Restaurant not found/i.test(text));
