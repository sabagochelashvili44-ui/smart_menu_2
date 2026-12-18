"use client";

import { AuthPageShell } from "@/components/admin/auth-page-shell";
import { useAdminLocale } from "@/components/admin/admin-locale";
import { PasswordField } from "@/components/admin/password-field";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { authErrorMessage } from "@/lib/auth-error-message";
import { establishRecoverySession } from "@/lib/supabase/recovery-session";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

type SessionResult = { data: { session: Session | null } };

const authFieldClass =
  "h-11 rounded-xl border-[#2d0000]/15 bg-[#f3ebe0]/55 text-[#2d0000] placeholder:text-[#6a4f45]/55 focus-visible:border-[#6d0808]/45 focus-visible:ring-[#6d0808]/20";

export function ResetPasswordScreen() {
  return (
    <AuthPageShell titleKey="resetPasswordTitle" hintKey="resetPasswordHint">
      <ResetPasswordForm />
    </AuthPageShell>
  );
}

function ResetPasswordForm() {
  const { t, locale } = useAdminLocale();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let cancelled = false;

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event: string) => {
        if (
          event === "PASSWORD_RECOVERY" ||
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED" ||
          event === "INITIAL_SESSION"
        ) {
          void supabase.auth.getSession().then((result: SessionResult) => {
            if (cancelled || !result.data.session) return;
            setReady(true);
            setChecking(false);
            setError(null);
          });
        }
      },
    );

    void establishRecoverySession(supabase).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setReady(true);
        setChecking(false);
        setError(null);
        return;
      }
      void supabase.auth.getSession().then((sessionResult: SessionResult) => {
        if (cancelled) return;
        if (sessionResult.data.session) {
          setReady(true);
          setChecking(false);
          setError(null);
          return;
        }
        setReady(false);
        setChecking(false);
        setError(result.message ? authErrorMessage({ message: result.message }, locale) : t.resetLinkInvalid);
      });
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [t.resetLinkInvalid, locale]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (password !== confirmPassword) {
      setError(t.passwordsMismatch);
      return;
    }
    if (password.length < 6) {
      setError(t.passwordTooShort);
      return;
    }

    setPending(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) {
        setError(authErrorMessage(updateError, locale));
        return;
      }
      setSuccess(t.passwordResetSuccess);
      await supabase.auth.signOut({ scope: "local" });
      window.setTimeout(() => {
        window.location.assign("/login");
      }, 2000);
    } finally {
      setPending(false);
    }
  }

  if (checking && !ready) {
    return <p className="text-sm text-[#6a4f45]">{t.resetLinkChecking}</p>;
  }

  if (!ready) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[#6d0808]">{error ?? t.resetLinkInvalid}</p>
        <p className="text-center text-sm">
          <a
            href="/login"
            className="font-medium text-[#6d0808] underline-offset-4 hover:underline"
          >
            {t.backToLogin}
          </a>
        </p>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <PasswordField
        id="new-password"
        label={t.newPassword}
        placeholder={t.passwordPlaceholder}
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        inputClassName={authFieldClass}
      />
      <PasswordField
        id="confirm-new-password"
        label={t.confirmNewPassword}
        placeholder={t.confirmPlaceholder}
        autoComplete="new-password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        invalid={Boolean(confirmPassword) && confirmPassword !== password}
        inputClassName={authFieldClass}
      />
      {error ? <p className="text-sm text-[#6d0808]">{error}</p> : null}
      {success ? (
        <p
          role="status"
          className="rounded-xl border border-[#3d5c3a]/20 bg-[#3d5c3a]/10 px-3 py-2 text-sm text-[#3d5c3a]"
        >
          {success}
        </p>
      ) : null}
      <Button
        type="submit"
        className="h-11 w-full rounded-xl bg-[#6d0808] text-[#f3ebe0] hover:bg-[#5a0606]"
        disabled={pending || Boolean(success)}
      >
        {pending ? t.savingSecret : t.setNewPassword}
      </Button>
      {success ? null : (
        <p className="text-center text-sm">
          <a
            href="/login"
            className="text-[#6a4f45] underline-offset-4 transition hover:text-[#6d0808] hover:underline"
          >
            {t.backToLogin}
          </a>
        </p>
      )}
    </form>
  );
}
