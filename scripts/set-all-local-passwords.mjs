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
const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
const password = process.argv[2] || "";
if (password.length < 12) {
  console.error("Pass a password of at least 12 characters as the first argument.");
  process.exit(1);
}
// .env.local may point at the production project: require an explicit opt-in.
const isLocalHost = /^(localhost|127\.0\.0\.1)(:|$)/.test(new URL(url || "http://x").host);
if (!isLocalHost && !process.argv.includes("--remote")) {
  console.error("Supabase URL is not local. Re-run with --remote to change remote passwords.");
  process.exit(1);
}

if (!url || !key) {
  console.error("Missing url or service key in .env.local");
  process.exit(1);
}

const sb = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const users = [];
for (let page = 1; page <= 50; page += 1) {
  const { data, error } = await sb.auth.admin.listUsers({
    page,
    perPage: 200,
  });
  if (error) throw error;
  users.push(...(data.users || []));
  if ((data.users || []).length < 200) break;
}

let ok = 0;
let fail = 0;
for (const user of users) {
  const email = user.email || user.id;
  const { error } = await sb.auth.admin.updateUserById(user.id, { password });
  if (error) {
    fail += 1;
    console.error("fail", email, error.message);
  } else {
    ok += 1;
    console.log("ok", email);
  }
}

console.log(`done: ${ok} updated, ${fail} failed, password=${password}`);
