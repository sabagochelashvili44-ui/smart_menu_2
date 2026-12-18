"use server";

import { previewAutoSoldOut, syncAutoSoldOut } from "@/lib/auto-sold-out";
import {
  emptyRestaurantFeatures,
  isMissingFeaturesColumn,
  parseRestaurantFeatures,
  RESTAURANT_FEATURE_KEYS,
  type RestaurantFeatures,
} from "@/lib/restaurant-features";
import { loadRestaurantFeatureState } from "@/lib/restaurant-features-server";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { getPublicAppUrl } from "@/lib/app-url";
import {
  ensureTelegramWebhook,
  isTelegramConfigured,
  resolveTelegramBotUsername,
  telegramStatus,
  type TelegramStatus,
  sendTelegramMessage,
  telegramBotUsername,
  tgEscape,
} from "@/lib/telegram";
import { requireTenantRestaurant } from "@/lib/tenant";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";

export type FeatureSettingsData = {
  ready: boolean;
  canEdit: boolean;
  features: RestaurantFeatures;
  telegram: {
    configured: boolean;
    connected: boolean;
    botUsername: string | null;
    status: TelegramStatus | null;
  };
  autoSoldOutPreview: { count: number; names: string[] } | null;
};

async function requireOwner() {
  const access = await requireTenantRestaurant();
  if (!access.user || !access.restaurant) return { restaurant: null, error: "Unauthorized." };
  if (access.staffRole !== "owner" && !access.isSuperAdmin) {
    return { restaurant: null, error: "Only the restaurant owner can change these settings." };
  }
  return { restaurant: access.restaurant, error: null };
}

export async function loadFeatureSettings(): Promise<FeatureSettingsData | null> {
  const access = await requireTenantRestaurant();
  if (!access.restaurant) return null;
  const restaurantId = access.restaurant.id;
  const probe = await createSupabaseAdminClient()
    .from("restaurants")
    .select("features")
    .eq("id", restaurantId)
    .maybeSingle();
  const ready = !probe.error || !isMissingFeaturesColumn(probe.error);
  const [state, preview] = await Promise.all([
    loadRestaurantFeatureState(restaurantId),
    ready ? previewAutoSoldOut(restaurantId) : Promise.resolve(null),
  ]);
  const wantsTelegram = state.features.telegram_alerts || state.features.review_alerts;
  const status = wantsTelegram && isTelegramConfigured() ? await telegramStatus() : null;
  return {
    ready,
    canEdit: access.staffRole === "owner" || access.isSuperAdmin,
    features: ready ? state.features : emptyRestaurantFeatures(),
    telegram: {
      configured: isTelegramConfigured(),
      connected: Boolean(state.telegramChatId),
      botUsername: status?.botUsername ?? telegramBotUsername(),
      status,
    },
    autoSoldOutPreview: preview,
  };
}

export async function saveRestaurantFeatures(input: Partial<RestaurantFeatures>) {
  const { restaurant, error } = await requireOwner();
  if (!restaurant) return { error };
  const supabase = createSupabaseAdminClient();
  const current = await supabase.from("restaurants").select("features").eq("id", restaurant.id).maybeSingle();
  if (current.error) return { error: current.error.message };
  const before = parseRestaurantFeatures(current.data?.features);
  const next = { ...before };
  for (const key of RESTAURANT_FEATURE_KEYS) {
    if (typeof input[key] === "boolean") next[key] = input[key] as boolean;
  }
  const saved = await supabase.from("restaurants").update({ features: next }).eq("id", restaurant.id);
  if (saved.error) return { error: saved.error.message };

  let soldOut: { disabled: string[]; restored: number } | null = null;
  if (before.auto_sold_out !== next.auto_sold_out) {
    soldOut = await syncAutoSoldOut(restaurant.id, { forceRestore: !next.auto_sold_out });
  }
  revalidatePath("/admin/settings");
  revalidatePath("/admin/analytics");
  revalidatePath("/menu", "layout");
  return { error: null, features: next, soldOut };
}

/** A one-time link that adds the bot to the staff group and links it. */
export async function createTelegramLink() {
  const { restaurant, error } = await requireOwner();
  if (!restaurant) return { error, groupUrl: null, directUrl: null };
  const bot = isTelegramConfigured() ? await resolveTelegramBotUsername() : null;
  if (!bot) {
    return { error: "Telegram bot is not configured on the server.", groupUrl: null, directUrl: null };
  }
  const hook = await ensureTelegramWebhook(getPublicAppUrl());
  if (!hook.ok) {
    return { error: `Telegram: ${hook.error}`, groupUrl: null, directUrl: null };
  }
  const code = randomBytes(12).toString("hex");
  const saved = await createSupabaseAdminClient()
    .from("restaurants")
    .update({ telegram_link_code: code })
    .eq("id", restaurant.id);
  if (saved.error) return { error: saved.error.message, groupUrl: null, directUrl: null };
  return {
    error: null,
    groupUrl: `https://t.me/${bot}?startgroup=${code}`,
    directUrl: `https://t.me/${bot}?start=${code}`,
  };
}

export async function disconnectTelegram() {
  const { restaurant, error } = await requireOwner();
  if (!restaurant) return { error };
  const saved = await createSupabaseAdminClient()
    .from("restaurants")
    .update({ telegram_chat_id: null, telegram_link_code: null })
    .eq("id", restaurant.id);
  if (saved.error) return { error: saved.error.message };
  revalidatePath("/admin/settings");
  return { error: null };
}

export async function sendTelegramTest() {
  const { restaurant, error } = await requireOwner();
  if (!restaurant) return { error };
  const state = await loadRestaurantFeatureState(restaurant.id);
  if (!state.telegramChatId) return { error: "Telegram is not connected." };
  const sent = await sendTelegramMessage(
    state.telegramChatId,
    `🧪 სატესტო შეტყობინება — <b>${tgEscape(state.name)}</b>\nშეტყობინებები სწორად მოდის.`,
  );
  return { error: sent.ok ? null : sent.error };
}
