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
const email = (env.SUPER_ADMIN_EMAILS || "")
  .split(",")[0]
  .trim()
  .toLowerCase();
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

if (!url || !key || !email) {
  console.error("Missing url, service key, or SUPER_ADMIN_EMAILS in .env.local");
  process.exit(1);
}

const sb = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let userId = null;
for (let page = 1; page <= 20; page += 1) {
  const { data, error } = await sb.auth.admin.listUsers({
    page,
    perPage: 200,
  });
  if (error) throw error;
  const match = (data.users || []).find(
    (user) => (user.email || "").toLowerCase() === email,
  );
  if (match) {
    userId = match.id;
    break;
  }
  if ((data.users || []).length < 200) break;
}

if (!userId) {
  const created = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  console.log("created", email);
} else {
  const updated = await sb.auth.admin.updateUserById(userId, { password });
  if (updated.error) throw updated.error;
  console.log("updated", email);
}

console.log("password:", password);
