/**
 * Optional features a restaurant can turn on in Settings. Every one is off
 * until the owner enables it, so nothing changes for a restaurant that never
 * opens the card.
 */
export const RESTAURANT_FEATURE_KEYS = [
  "telegram_alerts",
  "review_alerts",
  "split_bill",
  "profit_analytics",
  "auto_sold_out",
] as const;

export type RestaurantFeatureKey = (typeof RESTAURANT_FEATURE_KEYS)[number];
export type RestaurantFeatures = Record<RestaurantFeatureKey, boolean>;

export function emptyRestaurantFeatures(): RestaurantFeatures {
  return {
    telegram_alerts: false,
    review_alerts: false,
    split_bill: false,
    profit_analytics: false,
    auto_sold_out: false,
  };
}

/** Reads the stored jsonb; unknown keys and non-true values are ignored. */
export function parseRestaurantFeatures(raw: unknown): RestaurantFeatures {
  const features = emptyRestaurantFeatures();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return features;
  const row = raw as Record<string, unknown>;
  for (const key of RESTAURANT_FEATURE_KEYS) features[key] = row[key] === true;
  return features;
}

/** True when the column itself is missing (migration not run yet). */
export function isMissingFeaturesColumn(error: { message?: string } | null | undefined) {
  return /\bfeatures\b|telegram_chat_id|telegram_link_code|auto_sold_out/i.test(error?.message ?? "");
}
