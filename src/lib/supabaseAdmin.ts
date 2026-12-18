import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClientCredentials } from "@/lib/supabaseClient";
import type { RestaurantBrandFields } from "@/lib/restaurant-brand";
import type { AdminRecipeLine } from "@/lib/dish-recipes";

let warnedMissingServiceRole = false;
let warnedNonJwtServiceRole = false;

function looksLikeJwt(key: string) {
  // Legacy anon/service_role keys are JWTs (three base64 segments).
  return key.includes(".") && key.length > 80;
}

/**
 * Prefer a legacy JWT `service_role` key when present. Otherwise use the configured
 * secret (`sb_secret_…`) — never silently fall back to the anon key for admin writes
 * (that made suspend/delete/view-as look broken under RLS).
 * Set SUPABASE_FORCE_ANON_ADMIN=1 only as an emergency escape hatch.
 */
function resolveAdminKey(serviceRoleKey: string, anonOrPlaceholder: string) {
  if (!serviceRoleKey) {
    // In production an anon-key "admin" client would silently depend on open RLS.
    // Fail loudly instead (build-time page collection runs with NEXT_PHASE set).
    if (
      process.env.NODE_ENV === "production" &&
      process.env.NEXT_PHASE !== "phase-production-build"
    ) {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required in production.");
    }
    if (!warnedMissingServiceRole) {
      warnedMissingServiceRole = true;
      console.warn(
        "[supabaseAdmin] SUPABASE_SERVICE_ROLE_KEY is missing; falling back to anon key.",
      );
    }
    return anonOrPlaceholder;
  }
  if (looksLikeJwt(serviceRoleKey)) {
    return serviceRoleKey;
  }
  if (process.env.SUPABASE_FORCE_ANON_ADMIN === "1") {
    if (!warnedNonJwtServiceRole) {
      warnedNonJwtServiceRole = true;
      console.warn(
        "[supabaseAdmin] Non-JWT service key present but SUPABASE_FORCE_ANON_ADMIN=1; using anon key.",
      );
    }
    return anonOrPlaceholder;
  }
  if (!warnedNonJwtServiceRole) {
    warnedNonJwtServiceRole = true;
    console.warn(
      "[supabaseAdmin] Using non-JWT SUPABASE_SERVICE_ROLE_KEY (sb_secret). Prefer legacy service_role JWT when available.",
    );
  }
  return serviceRoleKey;
}

function fetchWithTimeout(timeoutMs: number): typeof fetch {
  return (input, init) => {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return fetch(input, { ...init, signal });
  };
}

/** Server-only client. Requires the service role so writes bypass RLS. */
export function createSupabaseAdminClient(options?: {
  timeoutMs?: number;
}): SupabaseClient {
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPERABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  const { url, key: anonOrPlaceholder } = getSupabaseClientCredentials();
  const key = resolveAdminKey(serviceRoleKey, anonOrPlaceholder);

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: options?.timeoutMs
      ? { fetch: fetchWithTimeout(options.timeoutMs) }
      : undefined,
  });
}

export type AdminRestaurant = RestaurantBrandFields;

export type AdminTable = {
  id: string;
  restaurant_id: string;
  table_number: string;
};

export type AdminCategory = {
  id: string;
  restaurant_id: string;
  name: string;
  order_index: number;
  name_en?: string | null;
  name_ru?: string | null;
  station?: string | null;
  menu_role?: string | null;
};

export type AdminDish = {
  id: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  bottle_price?: number | null;
  glass_price?: number | null;
  margin_score: number;
  image_url: string | null;
  allergens: string[];
  ingredients: string[];
  is_available: boolean;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  prep_minutes: number | null;
  /** People one serving is meant for; null = regular single serving. */
  serves?: number | null;
  /** Serving size as printed on the menu, e.g. "350 გ". */
  portion_size?: string | null;
  name_en?: string | null;
  name_ru?: string | null;
  description_en?: string | null;
  description_ru?: string | null;
  /** Curated companion dish/drink ids from the same restaurant menu. */
  pairing_dish_ids?: string[];
  recipe?: AdminRecipeLine[];
};

/** Resolves the signed-in manager's restaurant, or a safe fallback. Never throws. */
export async function getPrimaryRestaurant() {
  try {
    const { getActiveRestaurant } = await import("@/lib/tenant");
    return await getActiveRestaurant();
  } catch {
    return null;
  }
}
