import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

/**
 * Daily and weekly Gemini token limits a super admin sets per restaurant.
 * Counted like the super admin meters (Tbilisi calendar day, last 7 days,
 * current billing cycle only), so the panel and the blocking always agree.
 * A missing limit means unlimited.
 */
export type AiQuotaStatus = {
  allowed: boolean;
  reason: "daily" | "weekly" | null;
  usedToday: number;
  usedWeek: number;
  dailyLimit: number | null;
  weeklyLimit: number | null;
};

const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; status: AiQuotaStatus }>();

function asLimit(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function sumTokens(rows: unknown[] | null | undefined) {
  return (rows ?? []).reduce<number>(
    (sum, row) => sum + (Number((row as { total_tokens?: unknown }).total_tokens) || 0),
    0,
  );
}

export function quotaFromUsage(input: {
  usedToday: number;
  usedWeek: number;
  dailyLimit: number | null;
  weeklyLimit: number | null;
}): AiQuotaStatus {
  const overDaily = input.dailyLimit != null && input.usedToday >= input.dailyLimit;
  const overWeekly = input.weeklyLimit != null && input.usedWeek >= input.weeklyLimit;
  return {
    ...input,
    allowed: !overDaily && !overWeekly,
    reason: overDaily ? "daily" : overWeekly ? "weekly" : null,
  };
}

/**
 * Whether the restaurant may still spend Gemini tokens. Cached 30 s per
 * restaurant so a busy dinner does not add three queries to every message.
 * Fails open: a read error never takes the chat down.
 */
export async function checkAiQuota(restaurantId: string): Promise<AiQuotaStatus> {
  const hit = cache.get(restaurantId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.status;
  const open: AiQuotaStatus = {
    allowed: true,
    reason: null,
    usedToday: 0,
    usedWeek: 0,
    dailyLimit: null,
    weeklyLimit: null,
  };
  try {
    const supabase = createSupabaseAdminClient();
    const [restaurant, today, week] = await Promise.all([
      supabase
        .from("restaurants")
        .select("ai_daily_token_limit, ai_weekly_token_limit")
        .eq("id", restaurantId)
        .maybeSingle(),
      supabase
        .from("restaurant_ai_usage_today")
        .select("total_tokens")
        .eq("restaurant_id", restaurantId),
      supabase
        .from("restaurant_ai_usage_week")
        .select("total_tokens")
        .eq("restaurant_id", restaurantId),
    ]);
    if (restaurant.error || !restaurant.data) return open;
    const status = quotaFromUsage({
      usedToday: today.error ? 0 : sumTokens(today.data),
      usedWeek: week.error ? 0 : sumTokens(week.data),
      dailyLimit: asLimit(restaurant.data.ai_daily_token_limit),
      weeklyLimit: asLimit(restaurant.data.ai_weekly_token_limit),
    });
    cache.set(restaurantId, { at: Date.now(), status });
    return status;
  } catch {
    return open;
  }
}

/** Forget cached usage, e.g. after a super admin changes or resets limits. */
export function clearAiQuotaCache(restaurantId?: string) {
  if (restaurantId) cache.delete(restaurantId);
  else cache.clear();
}

export const AI_QUOTA_REPLY: Record<"ka" | "en" | "ru", string> = {
  ka: "ამ წუთას დეტალურ რჩევას ვერ მოგცემთ. შემიძლია გითხრათ კერძების ფასები, ალერგენები ან რა არის კონკრეტულ კატეგორიაში — ან დაუძახეთ მიმტანს, სიამოვნებით დაგეხმარებათ.",
  en: "I can't give a detailed recommendation right now. I can still tell you prices, allergens or what's in a category — or call the waiter, who'll be glad to help.",
  ru: "Сейчас я не могу дать подробную рекомендацию. Могу подсказать цены, аллергены или блюда категории — или позовите официанта, он с радостью поможет.",
};
