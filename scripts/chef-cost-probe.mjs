// Measures real Gemini cost per chef question against a running dev server.
// Usage: node scripts/chef-cost-probe.mjs <label> [baseUrl]
// Sends a few fixed guest questions to /api/ai-waiter (Georgian House demo
// table), then reads the rows recordAiUsage wrote for them.
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";

const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const RESTAURANT = "201fef2d-b39d-4103-ae7c-94bc7b386ae6";
const TABLE = "f7ac451b-e4de-4798-b4c1-3a85e6bf2f7a";
const label = process.argv[2] || "run";
const base = process.argv[3] || "http://localhost:3000";

const questions = [
  "რა არის ყველაზე გემრიელი რაც დღეს შეგიძლიათ მირჩიოთ ორი ადამიანისთვის?",
  "ჭარხლის ფხალში რა შედის და ცხარეა?",
  "მსუბუქი რამე მინდა, ზედმეტად მაძღარი არ იყოს",
];

const since = new Date().toISOString();
let replyChars = 0;
for (const [i, q] of questions.entries()) {
  const t0 = Date.now();
  const res = await fetch(`${base}/api/ai-waiter`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify({
      messages: [{ role: "user", content: q }],
      menuContext: { restaurantId: RESTAURANT, tableId: TABLE, locale: "ka", sessionId: `${label}-${i}` },
    }),
  });
  const raw = await res.text();
  let text = "";
  for (const line of raw.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    try {
      const j = JSON.parse(line.slice(6));
      if (j.text) text += j.text;
      if (j.reply) text = j.reply;
      if (j.error) text += ` [ERR ${j.error}]`;
    } catch {
      // keep-alive or partial line
    }
  }
  replyChars += text.length;
  console.log(`\nQ${i + 1} (${Date.now() - t0}ms): ${q}\nA: ${text.trim()}`);
}

await new Promise((r) => setTimeout(r, 2500));
const { data = [] } = await supabase
  .from("restaurant_ai_usage")
  .select("model,prompt_tokens,completion_tokens,cached_tokens,estimated_cost_usd")
  .eq("restaurant_id", RESTAURANT)
  .eq("feature", "chat")
  .gte("created_at", since)
  .order("created_at");
let cost = 0;
let inTokens = 0;
let outTokens = 0;
for (const r of data) {
  cost += Number(r.estimated_cost_usd || 0);
  inTokens += r.prompt_tokens;
  outTokens += r.completion_tokens;
  console.log(
    `  call ${r.model.padEnd(22)} in ${String(r.prompt_tokens).padStart(6)} cached ${String(r.cached_tokens || 0).padStart(6)} out ${String(r.completion_tokens).padStart(5)} $${Number(r.estimated_cost_usd || 0).toFixed(5)}`,
  );
}
console.log(
  `\n[${label}] calls ${data.length} for ${questions.length} questions | in ${inTokens} out ${outTokens} | $${cost.toFixed(5)} | $/question ${(cost / questions.length).toFixed(5)} | reply chars ${replyChars}`,
);
