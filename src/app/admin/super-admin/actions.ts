"use server";

import { clearAiQuotaCache } from "@/lib/ai-quota";
import { revalidatePath } from "next/cache";
import {
  DEFAULT_BRAND,
  autoBrandPalette,
  isUuid,
  normalizeHex,
  parseStoredFontAndColors,
  serializeFontAndColors,
  slugifyRestaurant,
} from "@/lib/restaurant-brand";
import { loadSuperAdminNetwork } from "@/lib/super-admin-network";
import { requireSuperAdmin, type SubscriptionStatus } from "@/lib/super-admin";
import { ensureRestaurantAiHost } from "@/lib/restaurant-ai-host";
import { seedRestaurantAiPrompts } from "@/lib/restaurant-ai-prompts";
import { invalidateWaiterCaches } from "@/lib/ai-waiter-menu";
import { resetRestaurantAiUsage } from "@/lib/ai-usage";
import { provisionPlatformUser } from "@/lib/provision-platform-user";
import { normalizeStaffEmail } from "@/lib/staff-role-shared";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { setSuperAdminViewAs } from "@/lib/tenant";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Prefer the signed-in session so RLS `is_super_admin()` can authorize writes
 * even when SUPABASE_SERVICE_ROLE_KEY is a non-JWT secret PostgREST rejects.
 * Fall back to the service-role client when available.
 */
async function withSuperAdminDb<T extends { error: string | null }>(
  run: (client: SupabaseClient) => Promise<T>,
): Promise<T> {
  const session = await createSupabaseServerClient();
  const viaSession = await run(session);
  if (!viaSession.error) return viaSession;
  const admin = createSupabaseAdminClient();
  const viaAdmin = await run(admin);
  if (!viaAdmin.error) return viaAdmin;
  return {
    ...viaAdmin,
    error: viaAdmin.error || viaSession.error,
  };
}

export type {
  SuperAdminCmsInventory,
  SuperAdminHourlyBucket,
  SuperAdminKpis,
  SuperAdminLoadError,
  SuperAdminRestaurant,
  SuperAdminSiteStats,
} from "@/lib/super-admin-network";

const DEFAULT_CATEGORIES = [
  "Cold Starters",
  "Salads",
  "Soups",
  "Khachapuri",
  "Main Dishes",
  "Drinks",
];

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function asStatus(value: string): SubscriptionStatus {
  if (value === "active" || value === "trial" || value === "suspended") {
    return value;
  }
  return "trial";
}

function asAiPlan(value: string): "free" | "paid" {
  return value.trim() === "paid" ? "paid" : "free";
}

function asTokenLimit(value: FormDataEntryValue | null): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function isMissingAiOpsColumn(message: string) {
  return (
    message.includes("ai_plan") ||
    message.includes("ai_daily_token_limit") ||
    message.includes("ai_weekly_token_limit")
  );
}

function isMissingRestaurantColumn(message: string) {
  return (
    message.includes("service_fee_percent") ||
    message.includes("google_maps_review_url") ||
    message.includes("google_review_url") ||
    isMissingAiOpsColumn(message)
  );
}

async function uploadLogo(
  restaurantId: string,
  file: File | null,
  fallback: string | null,
  pastedUrl: string,
) {
  if (file && file.size > 0) {
    if (file.size > MAX_LOGO_BYTES) {
      return { error: "Logo must be 2 MB or smaller.", url: fallback };
    }
    const supabase = createSupabaseAdminClient();
    const ext = (file.name.split(".").pop() ?? "png")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const path = `${restaurantId}/${Date.now()}.${ext || "png"}`;
    const bytes = Buffer.from(await file.arrayBuffer());
    const { error } = await supabase.storage.from("branding").upload(path, bytes, {
      contentType: file.type || "image/png",
      upsert: true,
    });
    if (error) {
      return {
        error: `Logo upload failed (${error.message}).`,
        url: fallback,
      };
    }
    return {
      error: null,
      url: supabase.storage.from("branding").getPublicUrl(path).data.publicUrl,
    };
  }
  const pasted = pastedUrl.trim();
  return { error: null, url: pasted || fallback };
}

function parseTenantFields(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const slug = slugifyRestaurant(
    String(formData.get("slug") ?? "").trim() || name,
  );
  const manager_email = String(formData.get("manager_email") ?? "")
    .trim()
    .toLowerCase();
  const subscription_fee = Number(formData.get("subscription_fee"));
  const subscription_status = asStatus(
    String(formData.get("subscription_status") ?? "trial"),
  );
  const validRaw = String(formData.get("valid_until") ?? "").trim();
  const parsedDate = validRaw ? new Date(validRaw) : null;
  const valid_until =
    parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : null;
  const primary_color = normalizeHex(
    String(formData.get("primary_color") ?? ""),
    DEFAULT_BRAND.primary_color,
  );
  const secondary_color = normalizeHex(
    String(formData.get("secondary_color") ?? ""),
    DEFAULT_BRAND.secondary_color,
  );
  const bg_color = normalizeHex(
    String(formData.get("bg_color") ?? ""),
    DEFAULT_BRAND.bg_color,
  );
  const auto = autoBrandPalette({
    primary_color,
    secondary_color,
    bg_color,
  });
  const extendedColors = {
    text_color: normalizeHex(
      String(formData.get("text_color") ?? ""),
      auto.text_color,
    ),
    muted_text_color: normalizeHex(
      String(formData.get("muted_text_color") ?? ""),
      auto.muted_text_color,
    ),
    primary_text_color: normalizeHex(
      String(formData.get("primary_text_color") ?? ""),
      auto.primary_text_color,
    ),
    secondary_text_color: normalizeHex(
      String(formData.get("secondary_text_color") ?? ""),
      auto.secondary_text_color,
    ),
    price_color: normalizeHex(
      String(formData.get("price_color") ?? ""),
      auto.price_color,
    ),
    card_color: normalizeHex(
      String(formData.get("card_color") ?? ""),
      auto.card_color,
    ),
    border_color: normalizeHex(
      String(formData.get("border_color") ?? ""),
      auto.border_color,
    ),
  };
  const feeRaw = Number(formData.get("service_fee_percent"));
  const service_fee_percent = Number.isFinite(feeRaw)
    ? Math.min(100, Math.max(0, feeRaw))
    : 0;
  const googleRaw = String(
    formData.get("google_maps_review_url") ??
      formData.get("google_review_url") ??
      "",
  ).trim();
  let google_maps_review_url: string | null = null;
  if (googleRaw) {
    try {
      const parsed = new URL(googleRaw);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        google_maps_review_url = parsed.toString();
      }
    } catch {
      google_maps_review_url = null;
    }
  }
  return {
    name,
    slug,
    manager_email: manager_email || null,
    subscription_fee: Number.isFinite(subscription_fee) ? subscription_fee : 0,
    service_fee_percent,
    google_maps_review_url,
    google_review_url: google_maps_review_url,
    ai_plan: asAiPlan(String(formData.get("ai_plan") ?? "free")),
    ai_daily_token_limit: asTokenLimit(formData.get("ai_daily_token_limit")),
    ai_weekly_token_limit: asTokenLimit(formData.get("ai_weekly_token_limit")),
    subscription_status,
    valid_until,
    primary_color,
    secondary_color,
    bg_color,
    extendedColors,
    font: serializeFontAndColors(
      String(formData.get("font") ?? DEFAULT_BRAND.font),
      extendedColors,
    ),
  };
}

export async function loadSuperAdminPanel() {
  return loadSuperAdminNetwork();
}

export async function createSuperAdminRestaurant(formData: FormData) {
  await requireSuperAdmin();
  const fields = parseTenantFields(formData);
  if (!fields.name) return { error: "Restaurant name is required." };
  if (!fields.slug) {
    return { error: "Slug must contain at least one Latin letter or number." };
  }
  if (!fields.manager_email) {
    return { error: "Manager email is required." };
  }

  const supabase = createSupabaseAdminClient();
  const { data: taken } = await supabase
    .from("restaurants")
    .select("id")
    .eq("slug", fields.slug)
    .maybeSingle();
  if (taken) return { error: "That slug is already used." };

  const insertPayload = {
    name: fields.name,
    slug: fields.slug,
    manager_email: fields.manager_email,
    subscription_fee: fields.subscription_fee,
    subscription_status: fields.subscription_status,
    valid_until: fields.valid_until,
    primary_color: fields.primary_color,
    secondary_color: fields.secondary_color,
    bg_color: fields.bg_color,
    font: fields.font,
    service_fee_percent: fields.service_fee_percent,
    google_maps_review_url: fields.google_maps_review_url,
    google_review_url: fields.google_review_url,
    ai_plan: fields.ai_plan,
    ai_daily_token_limit: fields.ai_daily_token_limit,
    ai_weekly_token_limit: fields.ai_weekly_token_limit,
  };
  let { data: created, error: insertError } = await supabase
    .from("restaurants")
    .insert(insertPayload)
    .select("id")
    .maybeSingle();

  if (insertError && !created) {
    let message = insertError.message ?? "";
    if (isMissingAiOpsColumn(message)) {
      const retry = await supabase
        .from("restaurants")
        .insert({
          name: fields.name,
          slug: fields.slug,
          manager_email: fields.manager_email,
          subscription_fee: fields.subscription_fee,
          subscription_status: fields.subscription_status,
          valid_until: fields.valid_until,
          primary_color: fields.primary_color,
          secondary_color: fields.secondary_color,
          bg_color: fields.bg_color,
          font: fields.font,
          service_fee_percent: fields.service_fee_percent,
          google_maps_review_url: fields.google_maps_review_url,
          google_review_url: fields.google_review_url,
        })
        .select("id")
        .maybeSingle();
      created = retry.data;
      insertError = retry.error;
      message = insertError?.message ?? "";
    }
    if (insertError && !created && isMissingRestaurantColumn(message)) {
      const retry = await supabase
        .from("restaurants")
        .insert({
          name: fields.name,
          slug: fields.slug,
          manager_email: fields.manager_email,
          subscription_fee: fields.subscription_fee,
          subscription_status: fields.subscription_status,
          valid_until: fields.valid_until,
          primary_color: fields.primary_color,
          secondary_color: fields.secondary_color,
          bg_color: fields.bg_color,
          font: fields.font,
        })
        .select("id")
        .maybeSingle();
      created = retry.data;
      insertError = retry.error;
    }
  }

  if (insertError || !created) {
    return { error: insertError?.message ?? "Could not create restaurant." };
  }

  const logo = await uploadLogo(
    created.id,
    formData.get("logo") as File | null,
    null,
    String(formData.get("logo_url") ?? ""),
  );
  if (logo.error) return { error: logo.error };
  if (logo.url) {
    await supabase
      .from("restaurants")
      .update({ logo: logo.url, logo_url: logo.url })
      .eq("id", created.id);
  }

  await supabase.from("tables").insert([
    { restaurant_id: created.id, table_number: "Table 1" },
    { restaurant_id: created.id, table_number: "Table 2" },
  ]);

  await supabase.from("categories").insert(
    DEFAULT_CATEGORIES.map((name, order_index) => ({
      restaurant_id: created.id,
      name,
      order_index,
    })),
  );

  await ensureRestaurantAiHost(created.id);
  await seedRestaurantAiPrompts(created.id);
  invalidateWaiterCaches(created.id);

  const provision = await provisionPlatformUser({
    email: fields.manager_email,
    restaurantName: fields.name,
    restaurantSlug: fields.slug,
  });

  revalidatePath("/admin/super-admin");
  revalidatePath("/menu", "layout");
  return {
    error: null,
    slug: fields.slug,
    name: fields.name,
    manager_email: fields.manager_email,
    credentialsEmailed: provision.emailed,
    userCreated: provision.created,
    provisionError: provision.error,
  };
}

export async function updateSuperAdminRestaurant(formData: FormData) {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "Missing restaurant id." };

  const fields = parseTenantFields(formData);
  if (!fields.name) return { error: "Restaurant name is required." };
  if (!fields.slug) {
    return { error: "Slug must contain at least one Latin letter or number." };
  }

  const supabase = createSupabaseAdminClient();
  const { data: taken } = await supabase
    .from("restaurants")
    .select("id")
    .eq("slug", fields.slug)
    .neq("id", id)
    .maybeSingle();
  if (taken) return { error: "That slug is already used." };

  const current = await supabase
    .from("restaurants")
    .select("logo, logo_url, font, manager_email")
    .eq("id", id)
    .maybeSingle();

  const existingFontId = parseStoredFontAndColors(
    current.data?.font as string | null | undefined,
  ).fontId;
  const serializedFont = serializeFontAndColors(
    existingFontId,
    fields.extendedColors,
  );

  const fallback =
    (current.data?.logo_url as string | null) ||
    (current.data?.logo as string | null) ||
    null;

  const logo = await uploadLogo(
    id,
    formData.get("logo") as File | null,
    fallback,
    String(formData.get("logo_url") ?? ""),
  );
  if (logo.error) return { error: logo.error };

  const updatePayload = {
    name: fields.name,
    slug: fields.slug,
    manager_email: fields.manager_email,
    subscription_fee: fields.subscription_fee,
    subscription_status: fields.subscription_status,
    valid_until: fields.valid_until,
    primary_color: fields.primary_color,
    secondary_color: fields.secondary_color,
    bg_color: fields.bg_color,
    font: serializedFont,
    logo: logo.url,
    logo_url: logo.url,
    service_fee_percent: fields.service_fee_percent,
    google_maps_review_url: fields.google_maps_review_url,
    google_review_url: fields.google_review_url,
    ai_plan: fields.ai_plan,
    ai_daily_token_limit: fields.ai_daily_token_limit,
    ai_weekly_token_limit: fields.ai_weekly_token_limit,
  };
  let { error } = await supabase
    .from("restaurants")
    .update(updatePayload)
    .eq("id", id);

  if (error) {
    let message = error.message ?? "";
    if (isMissingAiOpsColumn(message)) {
      const retry = await supabase
        .from("restaurants")
        .update({
          name: fields.name,
          slug: fields.slug,
          manager_email: fields.manager_email,
          subscription_fee: fields.subscription_fee,
          subscription_status: fields.subscription_status,
          valid_until: fields.valid_until,
          primary_color: fields.primary_color,
          secondary_color: fields.secondary_color,
          bg_color: fields.bg_color,
          font: serializedFont,
          logo: logo.url,
          logo_url: logo.url,
          service_fee_percent: fields.service_fee_percent,
          google_maps_review_url: fields.google_maps_review_url,
          google_review_url: fields.google_review_url,
        })
        .eq("id", id);
      error = retry.error;
      message = error?.message ?? "";
    }
    if (error && isMissingRestaurantColumn(message)) {
      const retry = await supabase
        .from("restaurants")
        .update({
          name: fields.name,
          slug: fields.slug,
          manager_email: fields.manager_email,
          subscription_fee: fields.subscription_fee,
          subscription_status: fields.subscription_status,
          valid_until: fields.valid_until,
          primary_color: fields.primary_color,
          secondary_color: fields.secondary_color,
          bg_color: fields.bg_color,
          font: serializedFont,
          logo: logo.url,
          logo_url: logo.url,
        })
        .eq("id", id);
      error = retry.error;
    }
  }

  if (error) return { error: error.message };

  const previousEmail = normalizeStaffEmail(
    String(current.data?.manager_email ?? ""),
  );
  const nextEmail = normalizeStaffEmail(fields.manager_email ?? "");
  let provisionError: string | null = null;
  let credentialsEmailed = false;
  if (nextEmail && nextEmail !== previousEmail) {
    const provision = await provisionPlatformUser({
      email: nextEmail,
      restaurantName: fields.name,
      restaurantSlug: fields.slug,
    });
    credentialsEmailed = provision.emailed;
    provisionError = provision.error;
  }

  invalidateWaiterCaches(id);
  clearAiQuotaCache(id);
  revalidatePath("/admin/super-admin");
  revalidatePath("/menu", "layout");
  return { error: null, credentialsEmailed, provisionError };
}

export async function resendSuperAdminLoginEmail(restaurantId: string) {
  await requireSuperAdmin();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("restaurants")
    .select("id, name, slug, manager_email")
    .eq("id", restaurantId)
    .maybeSingle();
  if (error || !data) return { error: error?.message ?? "Restaurant not found." };
  if (!data.manager_email) return { error: "Manager email is required." };

  // Resend always issues a fresh temporary password so the manager can sign in.
  const provision = await provisionPlatformUser({
    email: String(data.manager_email),
    restaurantName: String(data.name ?? ""),
    restaurantSlug: data.slug ? String(data.slug) : null,
    forceResend: true,
    resetTempPassword: true,
  });
  if (provision.error && !provision.emailed) {
    return { error: provision.error };
  }
  return {
    error: null as string | null,
    credentialsEmailed: provision.emailed,
    userCreated: provision.created,
    tempPasswordSent: Boolean(provision.emailed),
  };
}

export async function toggleSuperAdminSubscription(id: string) {
  await requireSuperAdmin();
  const result = await withSuperAdminDb(async (supabase) => {
    const { data, error } = await supabase
      .from("restaurants")
      .select("subscription_status")
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      return { error: error?.message ?? "Restaurant not found." };
    }

    const next =
      data.subscription_status === "active" ? "suspended" : "active";

    const { error: updateError } = await supabase
      .from("restaurants")
      .update({ subscription_status: next })
      .eq("id", id);

    if (updateError) return { error: updateError.message };
    return { error: null as string | null };
  });

  if (result.error) return result;
  revalidatePath("/admin/super-admin");
  revalidatePath("/menu", "layout");
  return { error: null };
}

export async function deleteSuperAdminRestaurant(id: string) {
  await requireSuperAdmin();
  const result = await withSuperAdminDb(async (supabase) => {
    const { error } = await supabase.from("restaurants").delete().eq("id", id);
    if (error) return { error: error.message };
    return { error: null as string | null };
  });
  if (result.error) return result;
  invalidateWaiterCaches(id);
  revalidatePath("/admin/super-admin");
  revalidatePath("/menu", "layout");
  return { error: null };
}

export async function resetSuperAdminAiUsage(restaurantId: string) {
  await requireSuperAdmin();
  if (!isUuid(restaurantId)) return { error: "Restaurant not found." };
  const result = await resetRestaurantAiUsage(restaurantId);
  if (result.error) return result;
  clearAiQuotaCache(restaurantId);
  revalidatePath("/admin/super-admin");
  return { error: null };
}

export async function enterSuperAdminViewAs(restaurantId: string) {
  await requireSuperAdmin();
  return setSuperAdminViewAs(restaurantId);
}

export async function exitSuperAdminViewAs() {
  await requireSuperAdmin();
  await setSuperAdminViewAs(null);
}
