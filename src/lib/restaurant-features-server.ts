import "server-only";

import {
  isMissingFeaturesColumn,
  parseRestaurantFeatures,
  type RestaurantFeatures,
} from "@/lib/restaurant-features";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

export type RestaurantFeatureState = {
  features: RestaurantFeatures;
  telegramChatId: string | null;
  name: string;
};

/** Features and Telegram chat for one restaurant; all off if unreadable. */
export async function loadRestaurantFeatureState(
  restaurantId: string,
): Promise<RestaurantFeatureState> {
  const empty = { features: parseRestaurantFeatures(null), telegramChatId: null, name: "" };
  if (!restaurantId) return empty;
  const result = await createSupabaseAdminClient()
    .from("restaurants")
    .select("name, features, telegram_chat_id")
    .eq("id", restaurantId)
    .maybeSingle();
  if (result.error) {
    if (!isMissingFeaturesColumn(result.error)) {
      console.error("[features] load failed", result.error.message);
    }
    return empty;
  }
  const row = (result.data ?? {}) as Record<string, unknown>;
  return {
    features: parseRestaurantFeatures(row.features),
    telegramChatId: row.telegram_chat_id ? String(row.telegram_chat_id) : null,
    name: String(row.name ?? ""),
  };
}
