import { readFileSync } from "fs";
import { spawnSync } from "child_process";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1).replace(/^["']|["']$/g, "")];
    }),
);

function hostOf(value) {
  try {
    return new URL(value).host;
  } catch {
    return `invalid:${String(value).slice(0, 24)}`;
  }
}

const localUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
const localKey = env.SUPABASE_SERVICE_ROLE_KEY || "";
console.log("local supabase host", hostOf(localUrl));
console.log(
  "local service role shape",
  localKey.includes(".") && localKey.length > 80 ? "jwt" : "non-jwt-or-short",
);

const pulled = spawnSync(
  "npx",
  [
    "vercel",
    "env",
    "pull",
    ".env.vercel.check",
    "--yes",
    "--environment",
    "production",
    "--scope",
    "team_MhpVBbNQBLAhDYdr9TBP7M5q",
  ],
  { encoding: "utf8", shell: true },
);
if (pulled.status !== 0) {
  console.error(pulled.stdout);
  console.error(pulled.stderr);
  process.exit(1);
}

const venv = Object.fromEntries(
  readFileSync(".env.vercel.check", "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1).replace(/^["']|["']$/g, "")];
    }),
);

const vercelUrl = venv.NEXT_PUBLIC_SUPABASE_URL || "";
const vercelKey = venv.SUPABASE_SERVICE_ROLE_KEY || "";
console.log("vercel supabase host", hostOf(vercelUrl));
console.log(
  "vercel service role shape",
  vercelKey.includes(".") && vercelKey.length > 80 ? "jwt" : "non-jwt-or-short",
);
console.log("hosts match", hostOf(localUrl) === hostOf(vercelUrl));
