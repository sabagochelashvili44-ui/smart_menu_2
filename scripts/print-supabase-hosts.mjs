import { readFileSync } from "fs";

function parseEnv(path) {
  try {
    return Object.fromEntries(
      readFileSync(path, "utf8")
        .split(/\r?\n/)
        .filter((line) => line && !line.startsWith("#") && line.includes("="))
        .map((line) => {
          const i = line.indexOf("=");
          return [
            line.slice(0, i).trim(),
            line
              .slice(i + 1)
              .trim()
              .replace(/^['"]|['"]$/g, ""),
          ];
        }),
    );
  } catch {
    return null;
  }
}

function hostOf(value) {
  try {
    return new URL(value).host;
  } catch {
    return "(missing/invalid)";
  }
}

const local = parseEnv(".env.local");
console.log("local file: .env.local");
console.log("  host:", hostOf(local?.NEXT_PUBLIC_SUPABASE_URL ?? ""));
console.log("  anon:", local?.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "set" : "missing");
console.log("  service:", local?.SUPABASE_SERVICE_ROLE_KEY ? "set" : "missing");
