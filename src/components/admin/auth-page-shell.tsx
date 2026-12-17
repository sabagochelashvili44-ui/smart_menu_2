"use client";

import Link from "next/link";
import {
  AdminLanguageSwitcher,
  AdminLocaleProvider,
  useAdminLocale,
} from "@/components/admin/admin-locale";
import { AltatabLogo } from "@/components/landing/altatab-logo";
import type { AdminUiStringKey } from "@/lib/admin-i18n";
import type { ReactNode } from "react";

export function AuthPageShell({
  title,
  titleKey,
  hint,
  hintKey,
  children,
}: {
  title?: string;
  titleKey?: AdminUiStringKey;
  hint?: string | null;
  hintKey?: AdminUiStringKey;
  children: ReactNode;
}) {
  return (
    <AdminLocaleProvider>
      <AuthPageShellFromKeys
        title={title}
        titleKey={titleKey}
        hint={hint}
        hintKey={hintKey}
      >
        {children}
      </AuthPageShellFromKeys>
    </AdminLocaleProvider>
  );
}

function AuthPageShellFromKeys({
  title,
  titleKey,
  hint,
  hintKey,
  children,
}: {
  title?: string;
  titleKey?: AdminUiStringKey;
  hint?: string | null;
  hintKey?: AdminUiStringKey;
  children: ReactNode;
}) {
  const { t } = useAdminLocale();
  const heading = title ?? (titleKey ? String(t[titleKey]) : "");
  const sub =
    hint === null
      ? null
      : (hint ?? (hintKey ? String(t[hintKey]) : null));

  return (
    <AuthVisualShell title={heading} hint={sub}>
      {children}
    </AuthVisualShell>
  );
}

/** Visual shell when locale provider is already mounted (e.g. login). */
export function AuthVisualShell({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="auth-page relative flex min-h-dvh items-center justify-center overflow-x-clip bg-[#120e0d] px-4 py-8 text-[#2d0000] sm:px-8 sm:py-14 [padding-bottom:max(2rem,env(safe-area-inset-bottom))] [padding-top:max(2rem,env(safe-area-inset-top))]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(109,8,8,0.42),transparent_55%),radial-gradient(ellipse_at_85%_100%,rgba(246,231,193,0.07),transparent_45%)]"
      />

      <div className="relative z-10 w-full min-w-0 max-w-md">
        <div className="mb-5 flex items-center justify-between gap-2 sm:mb-6 sm:gap-3">
          <Link
            href="/"
            className="min-w-0 shrink rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/35"
          >
            <AltatabLogo
              wordmarkClassName="text-[#f6e7c1]"
              markClassName="size-8 sm:size-9"
              priority
            />
          </Link>
          <div className="shrink-0">
            <AdminLanguageSwitcher />
          </div>
        </div>

        <div className="rounded-[1.25rem] border border-[#f3ebe0]/12 bg-[#faf6ef] px-4 py-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)] sm:rounded-[1.5rem] sm:px-8 sm:py-9">
          <div className="mb-5 sm:mb-6">
            <h1 className="text-xl font-semibold tracking-[-0.03em] break-words text-[#2d0000] sm:text-[1.7rem]">
              {title}
            </h1>
            {hint ? (
              <p className="mt-2 text-sm leading-relaxed text-[#6a4f45]">
                {hint}
              </p>
            ) : null}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
