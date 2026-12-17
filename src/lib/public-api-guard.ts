import "server-only";

import { isUuid } from "@/lib/restaurant-brand";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { NextResponse } from "next/server";

const WINDOW_MS = 60_000;
const MAX_BUCKETS = 4000;

type Bucket = { hits: number[] };

const buckets = new Map<string, Bucket>();

export type GuestTable = {
  id: string;
  restaurant_id: string;
  table_number: string;
};

export type GuestRestaurant = {
  id: string;
  service_fee_percent: number | null;
};

function prune(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    bucket.hits = bucket.hits.filter((time) => now - time < WINDOW_MS);
    if (bucket.hits.length === 0) buckets.delete(key);
  }
  // Still full of live keys (e.g. a flood of distinct keys): evict oldest.
  if (buckets.size >= MAX_BUCKETS) {
    let excess = buckets.size - Math.floor(MAX_BUCKETS / 2);
    for (const key of buckets.keys()) {
      if (excess-- <= 0) break;
      buckets.delete(key);
    }
  }
}

function hit(
  key: string,
  maxPerMinute: number,
  now: number,
): LimitResult {
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((time) => now - time < WINDOW_MS);
  if (bucket.hits.length >= maxPerMinute) {
    buckets.set(key, bucket);
    return tooMany();
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  return { ok: true };
}

type LimitResult = { ok: true } | { ok: false; response: NextResponse };

function tooMany(): LimitResult {
  return {
    ok: false,
    response: NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": "60" } },
    ),
  };
}

/** Upstash REST credentials (direct or via the Vercel KV/Upstash integration). */
function sharedStore() {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || ""
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || ""
  ).trim();
  return url && token ? { url: url.replace(/\/+$/, ""), token } : null;
}

const SHARED_TIMEOUT_MS = 400;
let warnedSharedStore = false;

/**
 * Fixed one-minute window in Redis, shared by every serverless instance.
 * Returns null when no store is configured or it does not answer in time;
 * the caller then falls back to the in-memory window.
 */
async function sharedHit(key: string, maxPerMinute: number, now: number) {
  const store = sharedStore();
  if (!store) return null;
  const windowKey = `rl:${key}:${Math.floor(now / WINDOW_MS)}`;
  try {
    const res = await fetch(`${store.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${store.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", windowKey],
        ["EXPIRE", windowKey, String(Math.ceil((WINDOW_MS * 2) / 1000))],
      ]),
      signal: AbortSignal.timeout(SHARED_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const body = (await res.json()) as Array<{ result?: unknown; error?: string }>;
    const count = Number(body?.[0]?.result);
    if (!Number.isFinite(count)) throw new Error(body?.[0]?.error || "bad reply");
    return count > maxPerMinute ? tooMany() : ({ ok: true } as const);
  } catch (error) {
    if (!warnedSharedStore) {
      warnedSharedStore = true;
      console.warn("[rate-limit] shared store unavailable; using in-memory window", error);
    }
    return null;
  }
}

async function limit(key: string, maxPerMinute: number): Promise<LimitResult> {
  const now = Date.now();
  const shared = await sharedHit(key, maxPerMinute, now);
  if (shared) return shared;
  prune(now);
  return hit(key, maxPerMinute, now);
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

/**
 * Sliding-window limiter keyed by route + client IP + restaurant (+ optional
 * scope such as a table id). Guests in one venue usually share a NAT IP, so
 * per-table routes should pass `scope` to avoid blocking neighbouring tables.
 *
 * With UPSTASH_REDIS_REST_URL/TOKEN (or KV_REST_API_URL/TOKEN) set, counts are
 * shared across serverless instances; otherwise each instance counts alone.
 */
export async function rateLimitPublicApi(
  request: Request,
  route: string,
  restaurantId: string | null | undefined,
  maxPerMinute: number,
  options?: { scope?: string | null },
): Promise<LimitResult> {
  const restaurant = (restaurantId ?? "").trim().slice(0, 64) || "-";
  const scope = (options?.scope ?? "").trim().slice(0, 64);
  const key = `${route}:${clientIp(request)}:${restaurant}${scope ? `:${scope}` : ""}`;
  return limit(key, maxPerMinute);
}

/** IP-agnostic ceiling for a whole restaurant (bounds AI spend per venue). */
export async function rateLimitRestaurant(
  route: string,
  restaurantId: string,
  maxPerMinute: number,
): Promise<LimitResult> {
  return limit(`${route}:restaurant:${restaurantId.trim().slice(0, 64)}`, maxPerMinute);
}

export async function assertGuestRestaurant(restaurantId: string) {
  if (!isUuid(restaurantId)) return null;
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("restaurants")
    .select("id, service_fee_percent")
    .eq("id", restaurantId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: String(data.id),
    service_fee_percent:
      data.service_fee_percent == null ? null : Number(data.service_fee_percent),
  } satisfies GuestRestaurant;
}

export async function assertGuestTable(restaurantId: string, tableId: string) {
  if (!isUuid(restaurantId) || !isUuid(tableId)) return null;
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("tables")
    .select("id, restaurant_id, table_number")
    .eq("id", tableId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: String(data.id),
    restaurant_id: String(data.restaurant_id),
    table_number: String(data.table_number ?? ""),
  } satisfies GuestTable;
}
