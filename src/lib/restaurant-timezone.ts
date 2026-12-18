import "server-only";

import { DEFAULT_RESTAURANT_TZ, isValidTimeZone } from "@/lib/restaurant-day";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

/** Set by the admin panel (admin-locale.tsx) from the browser's own zone. */
const BROWSER_TZ_COOKIE = "altatab_tz";

async function browserZoneFromCookie() {
  try {
    const { cookies } = await import("next/headers");
    const raw = (await cookies()).get(BROWSER_TZ_COOKIE)?.value;
    const zone = raw ? decodeURIComponent(raw) : "";
    return isValidTimeZone(zone) ? zone : null;
  } catch {
    // Outside a request (scripts, cron): no cookie to read.
    return null;
  }
}

/**
 * The restaurant's own IANA time zone. Until the owner saves one, the zone of
 * the admin's browser is used (cookie), then Tbilisi. Tolerates the `timezone`
 * column not existing yet, so code can ship before the migration.
 */
export async function loadRestaurantTimeZone(restaurantId: string): Promise<string> {
  let saved: string | null = null;
  if (restaurantId) {
    try {
      const { data, error } = await createSupabaseAdminClient()
        .from("restaurants")
        .select("timezone")
        .eq("id", restaurantId)
        .maybeSingle();
      if (!error) saved = (data as { timezone?: string | null } | null)?.timezone ?? null;
    } catch {
      saved = null;
    }
  }
  if (isValidTimeZone(saved)) return saved.trim();
  return (await browserZoneFromCookie()) ?? DEFAULT_RESTAURANT_TZ;
}
