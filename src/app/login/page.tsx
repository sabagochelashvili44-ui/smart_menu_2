import { LoginScreen } from "@/components/admin/login-form";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

/** Public restaurant name for the tenant login heading (server side, RLS-safe). */
async function loginRestaurantName(query: Record<string, string | string[] | undefined>) {
  const raw = query.restaurant ?? query.slug;
  const slug = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase() ?? "";
  if (!slug || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  try {
    const { data } = await createSupabaseAdminClient({ timeoutMs: 4000 })
      .from("restaurants")
      .select("name")
      .eq("slug", slug)
      .maybeSingle();
    return data?.name ? String(data.name) : null;
  } catch {
    return null;
  }
}

export default async function LoginPage({
  searchParams,
}: PageProps<"/login">) {
  const query = await searchParams;
  return (
    <LoginScreen
      initialMode="signin"
      query={query}
      restaurantName={await loginRestaurantName(query)}
    />
  );
}
