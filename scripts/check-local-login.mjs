import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const i = line.indexOf("=");
      const key = line.slice(0, i).trim();
      const value = line
        .slice(i + 1)
        .trim()
        .replace(/^['"]|['"]$/g, "");
      return [key, value];
    }),
);

const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
// Credentials come from .env.local; never hardcode them in the repo.
const email = env.LOCAL_DEV_EMAIL || process.env.LOCAL_DEV_EMAIL || "";
const password = env.LOCAL_DEV_PASSWORD || process.env.LOCAL_DEV_PASSWORD || "";
if (!email || !password) {
  console.error("Set LOCAL_DEV_EMAIL and LOCAL_DEV_PASSWORD in .env.local");
  process.exit(1);
}

console.log("url host", url ? new URL(url).host : "missing");
console.log("anon key present", Boolean(anon && anon.length > 20));
console.log("service key present", Boolean(service && service.length > 20));

if (!url) process.exit(1);

try {
  const ping = await fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, {
    headers: anon ? { apikey: anon } : {},
  });
  console.log("auth health", ping.status, await ping.text().then((t) => t.slice(0, 120)));
} catch (err) {
  console.log("auth health fetch failed", err instanceof Error ? err.message : err);
}

if (anon) {
  const sb = createClient(url, anon, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  console.log("signin", error ? error.message : "ok");
} else {
  console.log("signin skipped: no anon key");
}

if (service) {
  const admin = createClient(url, service, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 50 });
  if (error) console.log("listUsers error", error.message);
  else {
    for (const user of data.users ?? []) {
      console.log("user", user.email, "confirmed", Boolean(user.email_confirmed_at), "banned", user.banned_until ?? "no");
    }
  }
}
