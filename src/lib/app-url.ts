/**
 * Public address used in QR codes, password-reset and invite links when
 * NEXT_PUBLIC_APP_URL is not set. Matches the canonical site URL in
 * app/layout.tsx. QR codes printed earlier with the old Vercel address keep
 * working for as long as that domain stays attached to the project.
 */
const PRODUCTION_APP_URL = "https://www.altatab.com";
const LEGACY_VERCEL_HOST = "smart-menu-ai-phi.vercel.app";

function isPreviewOrLocalHost(hostname: string) {
  if (hostname === "localhost" || hostname === "127.0.0.1") return true;
  return hostname.endsWith(".vercel.app") && hostname !== LEGACY_VERCEL_HOST;
}

export function getPublicAppUrl() {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (fromEnv) {
    try {
      const parsed = new URL(fromEnv);
      // Honor explicit env always — including localhost for local DEV.
      // Only ignore ephemeral Vercel preview hostnames when somehow set.
      if (
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        !isPreviewOrLocalHost(parsed.hostname)
      ) {
        return parsed.origin;
      }
    } catch {
      // Fall through to the production host.
    }
  }

  return PRODUCTION_APP_URL;
}

export function guestMenuUrl(restaurantKey: string, tableKey: string) {
  return `${getPublicAppUrl()}/menu/${restaurantKey}/${tableKey}`;
}

export function guestTableMenuUrl(slug: string, tableNumber: string) {
  const table = tableNumber.trim();
  return `${getPublicAppUrl()}/menu/${slug}/table/${encodeURIComponent(table)}`;
}

export function publicMenuUrl(slug: string) {
  return `${getPublicAppUrl()}/menu/${slug}`;
}

export function adminLoginUrl(slug?: string | null) {
  const base = `${getPublicAppUrl()}/login`;
  const key = slug?.trim();
  return key ? `${base}?restaurant=${encodeURIComponent(key)}` : base;
}

export function passwordResetRedirectUrl() {
  return `${getPublicAppUrl()}/reset-password`;
}
