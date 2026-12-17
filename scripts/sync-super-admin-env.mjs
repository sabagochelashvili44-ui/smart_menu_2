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

const unique = [
  ...new Set(
    [
      ...(env.SUPER_ADMIN_EMAILS || "").split(","),
      ...(env.NEXT_PUBLIC_SUPER_ADMIN_EMAILS || "").split(","),
    ]
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  ),
];

if (unique.length === 0) {
  console.error("No SUPER_ADMIN_EMAILS in .env.local");
  process.exit(1);
}

const value = unique.join(",");
console.log(
  "syncing",
  unique.length,
  "super-admin email(s); first prefix:",
  unique[0].slice(0, 3) + "…",
);

const scope = ["--scope", "team_MhpVBbNQBLAhDYdr9TBP7M5q"];

function upsert(name, asSecret) {
  const args = [
    "vercel",
    "env",
    "add",
    name,
    "production",
    "--yes",
    "--force",
    ...(asSecret ? ["--sensitive"] : ["--no-sensitive"]),
    "--value",
    value,
    ...scope,
  ];
  const result = spawnSync("npx", args, {
    encoding: "utf8",
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const out = `${result.stdout || ""}\n${result.stderr || ""}`.replaceAll(
    value,
    "[redacted]",
  );
  console.log(name, result.status === 0 ? "ok" : "failed");
  console.log(out.slice(0, 500));
  if (result.status !== 0) process.exitCode = 1;
}

upsert("SUPER_ADMIN_EMAILS", true);
// NEXT_PUBLIC_SUPER_ADMIN_EMAILS is intentionally not synced: a NEXT_PUBLIC_
// value is inlined into browser bundles and would expose admin emails.
