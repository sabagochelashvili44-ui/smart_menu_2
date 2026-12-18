import "server-only";

import { quotaFromUsage } from "@/lib/ai-quota";
import {
  parseRestaurantFeatures,
  type RestaurantFeatures,
} from "@/lib/restaurant-features";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

/** Approximate rate, only to compare AI spend with the GEL subscription fee. */
export const USD_TO_GEL = 2.7;

export type ControlWarningCode =
  | "expired"
  | "expiring"
  | "suspended"
  | "ai_blocked"
  | "ai_near"
  | "ai_unlimited"
  | "ai_cost_over_fee"
  | "telegram_not_connected"
  | "no_activity"
  | "empty_menu"
  | "no_manager";

export type ControlWarning = {
  code: ControlWarningCode;
  level: "danger" | "warn";
};

export type ControlRow = {
  id: string;
  name: string;
  slug: string | null;
  status: string;
  fee: number;
  validUntil: string | null;
  daysLeft: number | null;
  managerEmail: string | null;
  aiPlan: string;
  dailyLimit: number | null;
  weeklyLimit: number | null;
  usedToday: number;
  usedWeek: number;
  aiState: "ok" | "near" | "blocked" | "unlimited";
  aiMonthMessages: number;
  aiMonthTokens: number;
  aiMonthCostUsd: number;
  /** Average Gemini tokens per chef answer this month; null with no answers yet. */
  avgTokensPerAnswer: number | null;
  features: RestaurantFeatures;
  telegramConnected: boolean;
  dishes: number;
  dishesAvailable: number;
  tables: number;
  staff: number;
  lastGuestAt: string | null;
  lastOrderAt: string | null;
  /** Minutes since, fixed at load time so server and browser render the same text. */
  lastGuestMinutes: number | null;
  lastOrderMinutes: number | null;
  ordersMonth: number;
  warnings: ControlWarning[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** First day of the current month in Tbilisi (UTC+4, no daylight saving). */
export function tbilisiMonthStart(now = new Date()) {
  const local = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  const month = String(local.getUTCMonth() + 1).padStart(2, "0");
  return new Date(`${local.getUTCFullYear()}-${month}-01T00:00:00+04:00`).toISOString();
}

type Supabase = ReturnType<typeof createSupabaseAdminClient>;

async function pageAll(
  build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) return { rows, error: error.message };
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < 1000) break;
  }
  return { rows, error: null as string | null };
}

function countBy(rows: Record<string, unknown>[], key = "restaurant_id") {
  const map = new Map<string, number>();
  for (const row of rows) {
    const id = String(row[key] ?? "");
    if (id) map.set(id, (map.get(id) ?? 0) + 1);
  }
  return map;
}

async function latestAt(supabase: Supabase, table: string, restaurantId: string) {
  const { data } = await supabase
    .from(table)
    .select("created_at")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.created_at ? String(data.created_at) : null;
}

export function controlWarnings(row: Omit<ControlRow, "warnings">, now = Date.now()) {
  const warnings: ControlWarning[] = [];
  if (row.status === "suspended") warnings.push({ code: "suspended", level: "warn" });
  if (row.daysLeft != null && row.daysLeft < 0) warnings.push({ code: "expired", level: "danger" });
  else if (row.daysLeft != null && row.daysLeft <= 7 && row.status !== "suspended") {
    warnings.push({ code: "expiring", level: "warn" });
  }
  if (row.aiState === "blocked") warnings.push({ code: "ai_blocked", level: "danger" });
  if (row.aiState === "near") warnings.push({ code: "ai_near", level: "warn" });
  if (row.aiState === "unlimited") warnings.push({ code: "ai_unlimited", level: "warn" });
  if (row.fee > 0 && row.aiMonthCostUsd * USD_TO_GEL > row.fee) {
    warnings.push({ code: "ai_cost_over_fee", level: "danger" });
  }
  if (row.features.telegram_alerts && !row.telegramConnected) {
    warnings.push({ code: "telegram_not_connected", level: "warn" });
  }
  const lastSeen = Math.max(
    row.lastGuestAt ? Date.parse(row.lastGuestAt) : 0,
    row.lastOrderAt ? Date.parse(row.lastOrderAt) : 0,
  );
  if (row.status !== "suspended" && (!lastSeen || now - lastSeen > 7 * DAY_MS)) {
    warnings.push({ code: "no_activity", level: "warn" });
  }
  if (row.dishes === 0) warnings.push({ code: "empty_menu", level: "danger" });
  if (!row.managerEmail) warnings.push({ code: "no_manager", level: "warn" });
  return warnings.sort((a, b) => (a.level === b.level ? 0 : a.level === "danger" ? -1 : 1));
}

function aiStateOf(quota: ReturnType<typeof quotaFromUsage>): ControlRow["aiState"] {
  if (quota.dailyLimit == null && quota.weeklyLimit == null) return "unlimited";
  if (!quota.allowed) return "blocked";
  const near = (used: number, limit: number | null) => limit != null && used >= limit * 0.8;
  return near(quota.usedToday, quota.dailyLimit) || near(quota.usedWeek, quota.weeklyLimit)
    ? "near"
    : "ok";
}

export async function loadControlOverview(): Promise<{ rows: ControlRow[]; errors: string[] }> {
  const supabase = createSupabaseAdminClient();
  const errors: string[] = [];
  const monthStart = tbilisiMonthStart();

  const loadRestaurants = (select: string) =>
    supabase.from("restaurants").select(select).order("name");
  let restaurants = await loadRestaurants(
      "id, name, slug, subscription_status, subscription_fee, valid_until, manager_email, ai_plan, ai_daily_token_limit, ai_weekly_token_limit, features, telegram_chat_id",
    );
  if (restaurants.error) {
    restaurants = await loadRestaurants(
      "id, name, slug, subscription_status, subscription_fee, valid_until, manager_email, ai_plan, ai_daily_token_limit, ai_weekly_token_limit",
    );
  }
  if (restaurants.error) return { rows: [], errors: [restaurants.error.message] };

  const [today, week, usage, dishes, tables, staff, calls] = await Promise.all([
    supabase.from("restaurant_ai_usage_today").select("restaurant_id, total_tokens"),
    supabase.from("restaurant_ai_usage_week").select("restaurant_id, total_tokens"),
    pageAll((from, to) =>
      supabase
        .from("restaurant_ai_usage")
        .select("restaurant_id, feature, total_tokens, estimated_cost_usd, cost_usd")
        .is("archived_at", null)
        .eq("provider", "gemini")
        .gte("created_at", monthStart)
        .order("id")
        .range(from, to),
    ),
    pageAll((from, to) =>
      supabase.from("dishes").select("restaurant_id, is_available").order("id").range(from, to),
    ),
    pageAll((from, to) =>
      supabase.from("tables").select("restaurant_id").order("id").range(from, to),
    ),
    pageAll((from, to) =>
      supabase.from("restaurant_staff").select("restaurant_id").range(from, to),
    ),
    pageAll((from, to) =>
      supabase
        .from("waiter_calls")
        .select("restaurant_id, status, items")
        .gte("created_at", monthStart)
        .order("id")
        .range(from, to),
    ),
  ]);
  for (const [name, error] of [
    ["ai_usage", usage.error],
    ["dishes", dishes.error],
    ["tables", tables.error],
    ["staff", staff.error],
    ["waiter_calls", calls.error],
    ["ai_today", today.error?.message ?? null],
    ["ai_week", week.error?.message ?? null],
  ] as const) {
    if (error) errors.push(`${name}: ${error}`);
  }

  const tokensBy = (rows: unknown[] | null) => {
    const map = new Map<string, number>();
    for (const row of (rows ?? []) as Record<string, unknown>[]) {
      const id = String(row.restaurant_id ?? "");
      map.set(id, (map.get(id) ?? 0) + (Number(row.total_tokens) || 0));
    }
    return map;
  };
  const todayBy = tokensBy(today.data);
  const weekBy = tokensBy(week.data);
  const month = new Map<string, { messages: number; chatTokens: number; tokens: number; cost: number }>();
  for (const row of usage.rows) {
    const id = String(row.restaurant_id ?? "");
    const entry = month.get(id) ?? { messages: 0, chatTokens: 0, tokens: 0, cost: 0 };
    if (row.feature === "chat") {
      entry.messages += 1;
      entry.chatTokens += Number(row.total_tokens) || 0;
    }
    entry.tokens += Number(row.total_tokens) || 0;
    entry.cost += Number(row.estimated_cost_usd ?? row.cost_usd) || 0;
    month.set(id, entry);
  }
  const dishCount = countBy(dishes.rows);
  const dishAvailable = countBy(dishes.rows.filter((row) => row.is_available !== false));
  const tableCount = countBy(tables.rows);
  const staffCount = countBy(staff.rows);
  const accepted = countBy(
    calls.rows.filter(
      (row) =>
        row.status !== "open" &&
        Array.isArray(row.items) &&
        (row.items as unknown[]).length > 0,
    ),
  );

  const list = (restaurants.data ?? []) as unknown as Record<string, unknown>[];
  const activity = await Promise.all(
    list.map(async (row) => {
      const id = String(row.id);
      const [guest, order] = await Promise.all([
        latestAt(supabase, "guest_intent_events", id),
        latestAt(supabase, "waiter_calls", id),
      ]);
      return { guest, order };
    }),
  );

  const now = Date.now();
  const rows = list.map((row, index) => {
    const id = String(row.id);
    const quota = quotaFromUsage({
      usedToday: todayBy.get(id) ?? 0,
      usedWeek: weekBy.get(id) ?? 0,
      dailyLimit: Number(row.ai_daily_token_limit) > 0 ? Number(row.ai_daily_token_limit) : null,
      weeklyLimit: Number(row.ai_weekly_token_limit) > 0 ? Number(row.ai_weekly_token_limit) : null,
    });
    const validUntil = row.valid_until ? String(row.valid_until) : null;
    const spend = month.get(id) ?? { messages: 0, chatTokens: 0, tokens: 0, cost: 0 };
    const base: Omit<ControlRow, "warnings"> = {
      id,
      name: String(row.name ?? ""),
      slug: row.slug ? String(row.slug) : null,
      status: String(row.subscription_status ?? "trial"),
      fee: Number(row.subscription_fee) || 0,
      validUntil,
      daysLeft: validUntil ? Math.ceil((Date.parse(validUntil) - now) / DAY_MS) : null,
      managerEmail: row.manager_email ? String(row.manager_email) : null,
      aiPlan: String(row.ai_plan ?? "free"),
      dailyLimit: quota.dailyLimit,
      weeklyLimit: quota.weeklyLimit,
      usedToday: quota.usedToday,
      usedWeek: quota.usedWeek,
      aiState: aiStateOf(quota),
      aiMonthMessages: spend.messages,
      aiMonthTokens: spend.tokens,
      aiMonthCostUsd: Math.round(spend.cost * 10000) / 10000,
      avgTokensPerAnswer: spend.messages ? Math.round(spend.chatTokens / spend.messages) : null,
      features: parseRestaurantFeatures(row.features),
      telegramConnected: Boolean(row.telegram_chat_id),
      dishes: dishCount.get(id) ?? 0,
      dishesAvailable: dishAvailable.get(id) ?? 0,
      tables: tableCount.get(id) ?? 0,
      staff: staffCount.get(id) ?? 0,
      lastGuestAt: activity[index].guest,
      lastOrderAt: activity[index].order,
      lastGuestMinutes: activity[index].guest
        ? Math.max(0, Math.round((now - Date.parse(activity[index].guest!)) / 60000))
        : null,
      lastOrderMinutes: activity[index].order
        ? Math.max(0, Math.round((now - Date.parse(activity[index].order!)) / 60000))
        : null,
      ordersMonth: accepted.get(id) ?? 0,
    };
    return { ...base, warnings: controlWarnings(base, now) };
  });
  return { rows, errors };
}
