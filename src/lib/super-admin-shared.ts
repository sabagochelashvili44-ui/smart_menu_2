export type SubscriptionStatus = "active" | "trial" | "suspended";

export const SUPER_ADMIN_FALLBACK_EMAILS: string[] = [];

export function parseSuperAdminEmails() {
  // Server-only list. Never read a NEXT_PUBLIC_* variant: it would be inlined
  // into any client bundle that imports this module.
  const fromEnv = (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...SUPER_ADMIN_FALLBACK_EMAILS, ...fromEnv])];
}

export function userLooksLikeSuperAdmin(user: {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
}) {
  const email = user.email?.trim().toLowerCase() ?? "";
  if (email && parseSuperAdminEmails().includes(email)) {
    return true;
  }
  const appRole = String(user.app_metadata?.role ?? "");
  return appRole === "super_admin";
}

export function userHasSuperAdminClaim(user: {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
}) {
  return userLooksLikeSuperAdmin(user);
}
