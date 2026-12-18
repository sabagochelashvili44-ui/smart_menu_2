import "server-only";

import { GoogleGenAI } from "@google/genai";
export {
  CHEF_SLOW_RESPONSE_MS,
  hashChefMenuCache,
} from "@/lib/chef-menu-cache-hash";

/** Safety-net TTL (30m). Menu edits must invalidate immediately and not wait for this. */
export const GEMINI_MENU_CACHE_TTL_SECONDS = 1_800;

/**
 * Skip explicit remote cache when the static block is too small to pay off.
 * Gemini requires min_total_token_count=1024 (~3.5k+ chars for mixed KA/EN).
 */
export const GEMINI_MENU_CACHE_MIN_CHARS = 4_000;

export function shouldCreateGeminiMenuCache(systemInstruction: string) {
  return String(systemInstruction ?? "").trim().length >= GEMINI_MENU_CACHE_MIN_CHARS;
}

type MenuCacheEntry = {
  name: string;
  hash: string;
  expiresAt: number;
  restaurantId: string;
  locale: string;
  model: string;
};

const memory = new Map<string, MenuCacheEntry>();

/** Skip remote cache creates after FreeTier/exhaustion until this timestamp. */
let cachesDisabledUntil = 0;

function geminiApiKey() {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ""
  );
}

function cacheCreateBlocked() {
  return Date.now() < cachesDisabledUntil;
}

function disableRemoteCacheCreates(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : JSON.stringify(error ?? "");
  if (
    /FreeTier|TotalCachedContentStorageTokens|limit=0|RESOURCE_EXHAUSTED|Cached content is too small|min_total_token_count/i.test(
      message,
    )
  ) {
    // Paid keys can still report FreeTier for caches; stop hammering for 6h.
    // "too small" also stops retries until prompt shape grows (avoids 400 spam).
    cachesDisabledUntil = Date.now() + 6 * 60 * 60 * 1000;
    console.warn(
      "[gemini-menu-cache] remote cache disabled for 6h after quota/exhaustion",
    );
    return true;
  }
  return false;
}

function memoryKey(restaurantId: string, locale: string, model: string) {
  return `${restaurantId}::${locale}::${model}`;
}

/** Stable across serverless instances, so a cold instance can find the cache. */
function remoteDisplayName(restaurantId: string, locale: string, model: string, hash: string) {
  const modelTag = model.replace(/^models\//, "").replace(/[^a-z0-9.-]/gi, "");
  return `chef-${restaurantId.slice(0, 8)}-${locale}-${modelTag}-${hash.slice(0, 10)}`.slice(0, 128);
}

/**
 * Storage is billed per hour, and a hit only saves ~90% of the static input.
 * Create a cache only after repeat traffic (2+ uncached turns in 10 min for
 * this restaurant+locale+model on this instance); quiet restaurants pay no
 * storage at all.
 */
export const GEMINI_MENU_CACHE_MIN_TURNS = 2;
const DEMAND_WINDOW_MS = 10 * 60 * 1000;
const LOOKUP_COOLDOWN_MS = 5 * 60 * 1000;
const demand = new Map<string, number[]>();
const lastLookup = new Map<string, number>();

function noteDemand(key: string) {
  const now = Date.now();
  const recent = (demand.get(key) ?? []).filter((at) => now - at < DEMAND_WINDOW_MS);
  recent.push(now);
  demand.set(key, recent);
  return recent.length;
}

/** Reuse a cache another instance already created instead of paying for a duplicate. */
async function findRemoteCache(
  ai: GoogleGenAI,
  displayName: string,
  model: string,
): Promise<{ name: string; expiresAt: number } | null> {
  const wanted = model.replace(/^models\//, "");
  const pager = await ai.caches.list({ config: { pageSize: 100 } });
  for await (const cache of pager) {
    if (cache.displayName !== displayName) continue;
    if (!String(cache.model ?? "").replace(/^models\//, "").startsWith(wanted)) continue;
    const expiresAt = cache.expireTime ? Date.parse(cache.expireTime) : 0;
    if (!cache.name || !Number.isFinite(expiresAt) || expiresAt < Date.now() + 60_000) continue;
    return { name: cache.name, expiresAt };
  }
  return null;
}

function stillFresh(entry: MenuCacheEntry, hash: string) {
  return entry.hash === hash && entry.expiresAt > Date.now() + 15_000;
}

async function deleteRemoteCache(name: string) {
  const apiKey = geminiApiKey();
  if (!apiKey || !name) return;
  try {
    const ai = new GoogleGenAI({ apiKey });
    await ai.caches.delete({ name });
  } catch (error) {
    console.error("[gemini-menu-cache] delete failed", error);
  }
}

export function invalidateGeminiMenuCache(restaurantId: string) {
  const id = restaurantId.trim();
  if (!id) return;
  const doomed: MenuCacheEntry[] = [];
  for (const [key, entry] of memory) {
    if (entry.restaurantId !== id) continue;
    memory.delete(key);
    doomed.push(entry);
  }
  for (const entry of doomed) {
    void deleteRemoteCache(entry.name);
  }
}

/** Non-blocking lookup — never creates a remote cache (avoids first-turn lag). */
export function peekGeminiMenuCache(input: {
  restaurantId: string;
  locale: string;
  model: string;
  hash: string;
}): string | null {
  const restaurantId = input.restaurantId.trim();
  const locale = input.locale.trim() || "ka";
  const model = input.model.trim();
  const hash = input.hash.trim();
  if (!restaurantId || !model || !hash) return null;
  const existing = memory.get(memoryKey(restaurantId, locale, model));
  if (!existing || !stillFresh(existing, hash)) return null;
  return existing.name;
}

export async function getOrCreateGeminiMenuCache(input: {
  restaurantId: string;
  locale: string;
  model: string;
  hash: string;
  systemInstruction: string;
  /** false: only reuse a cache another instance made; never create one. */
  allowCreate?: boolean;
}): Promise<string | null> {
  const restaurantId = input.restaurantId.trim();
  const locale = input.locale.trim() || "ka";
  const model = input.model.trim();
  const hash = input.hash.trim();
  if (!restaurantId || !model || !hash || !input.systemInstruction.trim()) {
    return null;
  }

  const key = memoryKey(restaurantId, locale, model);
  const existing = memory.get(key);
  if (existing && stillFresh(existing, hash)) {
    return existing.name;
  }
  if (existing) {
    memory.delete(key);
    void deleteRemoteCache(existing.name);
  }

  const apiKey = geminiApiKey();
  if (!apiKey) return null;
  if (cacheCreateBlocked()) return null;
  if (!shouldCreateGeminiMenuCache(input.systemInstruction)) return null;

  const displayName = remoteDisplayName(restaurantId, locale, model, hash);
  try {
    const ai = new GoogleGenAI({ apiKey });
    const found = await findRemoteCache(ai, displayName, model).catch((error) => {
      console.warn("[gemini-menu-cache] list failed", error);
      return null;
    });
    if (found) {
      memory.set(key, { name: found.name, hash, expiresAt: found.expiresAt, restaurantId, locale, model });
      return found.name;
    }
    if (input.allowCreate === false) return null;
    const created = await ai.caches.create({
      model,
      config: {
        displayName,
        systemInstruction: input.systemInstruction,
        ttl: `${GEMINI_MENU_CACHE_TTL_SECONDS}s`,
      },
    });
    const name = created.name?.trim();
    if (!name) return null;
    const cachedTokens = Number(created.usageMetadata?.totalTokenCount) || 0;
    // Storage is not in restaurant_ai_usage (its feature check allows only
    // request types); log the estimate so the bill can be reconciled.
    console.info("[gemini-menu-cache] created", {
      restaurantId,
      locale,
      model,
      cachedTokens,
      ttlSeconds: GEMINI_MENU_CACHE_TTL_SECONDS,
    });
    const expireMs = created.expireTime
      ? Date.parse(created.expireTime)
      : Date.now() + GEMINI_MENU_CACHE_TTL_SECONDS * 1000;
    memory.set(key, {
      name,
      hash,
      expiresAt: Number.isFinite(expireMs)
        ? expireMs
        : Date.now() + GEMINI_MENU_CACHE_TTL_SECONDS * 1000,
      restaurantId,
      locale,
      model,
    });
    return name;
  } catch (error) {
    if (!disableRemoteCacheCreates(error)) {
      console.error("[gemini-menu-cache] create failed", error);
    }
    return null;
  }
}

/** Warm cache for the next turn without delaying the current reply. */
export function warmGeminiMenuCache(input: {
  restaurantId: string;
  locale: string;
  model: string;
  hash: string;
  systemInstruction: string;
}) {
  if (cacheCreateBlocked()) return;
  if (!shouldCreateGeminiMenuCache(input.systemInstruction)) return;
  if (peekGeminiMenuCache(input)) return;
  const key = memoryKey(input.restaurantId.trim(), input.locale.trim() || "ka", input.model.trim());
  const turns = noteDemand(key);
  const allowCreate = turns >= GEMINI_MENU_CACHE_MIN_TURNS;
  // Below the traffic bar, still look for a cache another instance made,
  // but not on every turn (a list call per message would add up).
  if (!allowCreate) {
    const last = lastLookup.get(key) ?? 0;
    if (Date.now() - last < LOOKUP_COOLDOWN_MS) return;
    lastLookup.set(key, Date.now());
  }
  void getOrCreateGeminiMenuCache({ ...input, allowCreate }).catch(() => {});
}

/** Dev/QA: seed an in-memory cache entry without calling Gemini. */
export function seedGeminiMenuCacheForTests(input: {
  restaurantId: string;
  locale: string;
  model: string;
  hash: string;
  name?: string;
  ttlMs?: number;
}) {
  const restaurantId = input.restaurantId.trim();
  const locale = input.locale.trim() || "ka";
  const model = input.model.trim();
  const hash = input.hash.trim();
  if (!restaurantId || !model || !hash) return;
  memory.set(memoryKey(restaurantId, locale, model), {
    name: input.name?.trim() || `test-caches/${restaurantId}-${hash.slice(0, 8)}`,
    hash,
    expiresAt: Date.now() + Math.max(60_000, input.ttlMs ?? 3_600_000),
    restaurantId,
    locale,
    model,
  });
}

/** Dev/QA: inspect whether a hash is currently peeksable. */
export function debugGeminiMenuCacheState(input: {
  restaurantId: string;
  locale: string;
  model: string;
  hash: string;
}) {
  return {
    size: memory.size,
    peek: peekGeminiMenuCache(input),
  };
}
