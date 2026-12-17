"use client";

import {
  AdminLocaleProvider,
  useAdminLocale,
} from "@/components/admin/admin-locale";
import { AuthVisualShell } from "@/components/admin/auth-page-shell";
import { PasswordField } from "@/components/admin/password-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bindManagerTenant } from "@/app/admin/tenant-session";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { adminLandingPath, hardRedirectToAdmin } from "@/lib/login-redirect";
import { authErrorMessage } from "@/lib/auth-error-message";
import Link from "next/link";
import { useEffect, useState } from "react";

const authFieldClass =
  "h-11 rounded-xl border-[#2d0000]/15 bg-[#f3ebe0]/55 text-[#2d0000] placeholder:text-[#6a4f45]/55 focus-visible:border-[#6d0808]/45 focus-visible:ring-[#6d0808]/20";

function firstQuery(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? "";
}

function loginPropsFromSearchParams(query: {
  restaurant?: string | string[];
  slug?: string | string[];
  email?: string | string[];
  next?: string | string[];
}) {
  return {
    restaurantSlug: firstQuery(query.restaurant) || firstQuery(query.slug),
    invitedEmail: firstQuery(query.email),
    nextPath: firstQuery(query.next) || null,
  };
}

export function LoginScreen({
  query,
}: {
  initialMode?: "signin" | "signup";
  query?: {
    restaurant?: string | string[];
    slug?: string | string[];
    email?: string | string[];
    next?: string | string[];
  };
}) {
  const { restaurantSlug, invitedEmail, nextPath } =
    loginPropsFromSearchParams(query ?? {});
  return (
    <AdminLocaleProvider>
      <LoginScreenInner
        restaurantSlug={restaurantSlug}
        invitedEmail={invitedEmail}
        nextPath={nextPath}
      />
    </AdminLocaleProvider>
  );
}

function LoginScreenInner({
  restaurantSlug,
  invitedEmail,
  nextPath,
}: {
  restaurantSlug: string;
  invitedEmail: string;
  nextPath: string | null;
}) {
  const { t } = useAdminLocale();
  const [restaurantName, setRestaurantName] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantSlug) return;
    void createSupabaseBrowserClient()
      .from("restaurants")
      .select("name")
      .eq("slug", restaurantSlug)
      .maybeSingle()
      .then((result: { data: { name?: string | null } | null }) => {
        if (result.data?.name) setRestaurantName(String(result.data.name));
      });
  }, [restaurantSlug]);

  const heading = restaurantSlug
    ? `${t.loginForTenant}: ${restaurantName ?? restaurantSlug}`
    : t.loginTitle;

  return (
    <AuthVisualShell
      title={heading}
      hint={restaurantSlug ? null : t.loginHint}
    >
      <LoginForm
        initialEmail={invitedEmail}
        restaurantSlug={restaurantSlug}
        nextPath={nextPath}
      />
    </AuthVisualShell>
  );
}

export function LoginForm({
  initialEmail = "",
  restaurantSlug = "",
  nextPath = null,
}: {
  initialEmail?: string;
  initialMode?: "signin" | "signup";
  restaurantSlug?: string;
  nextPath?: string | null;
}) {
  const { t, locale } = useAdminLocale();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [hasActiveSession, setHasActiveSession] = useState(false);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  useEffect(() => {
    let active = true;
    const supabase = createSupabaseBrowserClient();
    void supabase.auth
      .getUser()
      .then(async (res: { data?: { user?: { email?: string | null } } }) => {
        if (!active || !res.data?.user) return;
        setHasActiveSession(true);
        setPending(true);
        const sessionEmail = res.data.user.email?.trim() || "";
        if (sessionEmail) setEmail(sessionEmail);
        try {
          await goToAdmin(sessionEmail);
        } catch {
          if (active) setPending(false);
        }
      });
    return () => {
      active = false;
    };
    // Intentionally once on mount / tenant invite slug change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantSlug]);

  async function goToAdmin(sessionEmail?: string) {
    const landingEmail = (sessionEmail || email).trim();
    const fallback = adminLandingPath(landingEmail, nextPath);
    if (fallback === "/admin/super-admin") {
      void bindManagerTenant(restaurantSlug || null);
      hardRedirectToAdmin("/admin/super-admin");
      return;
    }

    try {
      const bound = await Promise.race([
        bindManagerTenant(restaurantSlug || null),
        new Promise<null>((resolve) => {
          window.setTimeout(() => resolve(null), 2500);
        }),
      ]);
      if (bound?.isSuperAdmin) {
        hardRedirectToAdmin("/admin/super-admin");
        return;
      }
      const url =
        bound?.redirectTo && bound.redirectTo !== "/login"
          ? bound.redirectTo
          : fallback;
      hardRedirectToAdmin(url);
    } catch {
      hardRedirectToAdmin(fallback);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setPending(true);
    const supabase = createSupabaseBrowserClient();

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(authErrorMessage(signInError, locale));
        return;
      }
      setSuccess(t.signedIn);
      await goToAdmin();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      {hasActiveSession ? (
        <p className="text-sm text-[#6a4f45]">{t.signingIn}</p>
      ) : null}

      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <div className="space-y-2">
          <Label htmlFor="email" className="text-[#2d0000]">
            {t.email}
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            placeholder={t.emailPlaceholder}
            value={email}
            className={authFieldClass}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <PasswordField
          id="password"
          label={t.password}
          placeholder={t.passwordPlaceholder}
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          inputClassName={authFieldClass}
        />
        <p className="text-center">
          <Link
            href="/forgot-password"
            className="text-sm text-[#6a4f45] underline-offset-4 transition hover:text-[#6d0808] hover:underline"
          >
            {t.forgotPassword}
          </Link>
        </p>
        {error ? <p className="text-sm text-[#6d0808]">{error}</p> : null}
        {success ? (
          <p className="text-sm text-[#3d5c3a]">{success}</p>
        ) : null}
        <Button
          type="submit"
          className="h-11 w-full rounded-xl bg-[#6d0808] text-[#f3ebe0] hover:bg-[#5a0606]"
          disabled={pending}
        >
          {pending ? t.signingIn : t.signIn}
        </Button>
      </form>
      <p className="text-center text-xs leading-relaxed text-[#6a4f45]">
        {t.inviteOnlyBody}
      </p>
    </div>
  );
}
