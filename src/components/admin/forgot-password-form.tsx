"use client";

import { AuthPageShell } from "@/components/admin/auth-page-shell";
import { useAdminLocale } from "@/components/admin/admin-locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { passwordResetRedirectUrl } from "@/lib/app-url";
import { authErrorMessage } from "@/lib/auth-error-message";
import { getSupabaseClientCredentials } from "@/lib/supabaseClient";
import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { useState } from "react";

export function ForgotPasswordScreen() {
  return (
    <AuthPageShell titleKey="forgotPasswordTitle" hintKey="forgotPasswordHint">
      <ForgotPasswordForm />
    </AuthPageShell>
  );
}

function ForgotPasswordForm() {
  const { t, locale } = useAdminLocale();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const { url, key } = getSupabaseClientCredentials();
      // PKCE would tie the link to this browser; recovery links are often opened in a mail app.
      const supabase = createClient(url, key, {
        auth: {
          flowType: "implicit",
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: passwordResetRedirectUrl() },
      );
      if (resetError) {
        setError(authErrorMessage(resetError, locale));
        return;
      }
      setSent(true);
    } catch (caught) {
      setError(authErrorMessage(caught as { message?: string }, locale));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <div className="space-y-2">
        <Label htmlFor="reset-email" className="text-[#2d0000]">
          {t.email}
        </Label>
        <Input
          id="reset-email"
          type="email"
          autoComplete="email"
          required
          placeholder={t.emailPlaceholder}
          value={email}
          className="h-11 rounded-xl border-[#2d0000]/15 bg-[#f3ebe0]/55 text-[#2d0000] placeholder:text-[#6a4f45]/55 focus-visible:border-[#6d0808]/45 focus-visible:ring-[#6d0808]/20"
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      {error ? <p className="text-sm text-[#6d0808]">{error}</p> : null}
      {sent ? (
        <p role="status" className="text-sm text-[#3d5c3a]">
          {t.resetEmailSent}
        </p>
      ) : null}
      <Button
        type="submit"
        className="h-11 w-full rounded-xl bg-[#6d0808] text-[#f3ebe0] hover:bg-[#5a0606]"
        disabled={pending || sent}
      >
        {pending ? t.sendingResetLink : t.sendResetLink}
      </Button>
      <p className="text-center text-sm">
        <Link
          href="/login"
          className="text-[#6a4f45] underline-offset-4 transition hover:text-[#6d0808] hover:underline"
        >
          {t.backToLogin}
        </Link>
      </p>
    </form>
  );
}
