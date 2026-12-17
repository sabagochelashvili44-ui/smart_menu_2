"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Sparkles, XIcon } from "lucide-react";
import { LANDING_LOCALE_STORAGE_KEY } from "@/lib/landing-i18n";
import {
  demoShowcaseT,
  resolveDemoShowcaseLocale,
} from "@/lib/demo-showcase-i18n";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "altatab-demo-showcase-dismissed";

export function DemoShowcaseNotice({ enabled }: { enabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [locale, setLocale] = useState(resolveDemoShowcaseLocale(null));

  useEffect(() => {
    if (!enabled) return;

    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("lang");
    const fromLanding = window.localStorage.getItem(LANDING_LOCALE_STORAGE_KEY);
    const next = resolveDemoShowcaseLocale(fromQuery || fromLanding);
    setLocale(next);

    try {
      window.localStorage.setItem(LANDING_LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }

    // Fresh landing CTA (?notice=1) always re-opens the notice.
    const forceNotice = params.get("notice") === "1";
    if (forceNotice) {
      try {
        window.sessionStorage.removeItem(DISMISS_KEY);
      } catch {
        // ignore
      }
      setOpen(true);
      return;
    }

    const dismissed = window.sessionStorage.getItem(DISMISS_KEY) === "1";
    if (!dismissed) setOpen(true);
  }, [enabled]);

  const copy = useMemo(() => demoShowcaseT(locale), [locale]);
  const isRtl = locale === "ar";

  function dismiss() {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
    setOpen(false);

    // Drop notice flag so refresh doesn't keep forcing after dismiss.
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("notice")) {
        url.searchParams.delete("notice");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!enabled || !open) return null;

  return (
    <div className="fixed inset-0 z-80 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-[#140806]/55 supports-backdrop-filter:backdrop-blur-md"
        onClick={dismiss}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-showcase-title"
        dir={isRtl ? "rtl" : "ltr"}
        className={cn(
          "relative z-81 w-full max-w-lg overflow-hidden rounded-2xl border-0 bg-[#f7f1e8] text-[#2d0000] shadow-[0_28px_80px_rgba(20,8,6,0.45)] ring-1 ring-[#6d0808]/15",
          isRtl && "text-right",
        )}
      >
        <button
          type="button"
          onClick={dismiss}
          className="absolute top-3 right-3 z-10 inline-flex size-8 items-center justify-center rounded-lg text-[#2d0000]/70 transition hover:bg-[#2d0000]/8 hover:text-[#2d0000]"
          aria-label="Close"
        >
          <XIcon className="size-4" />
        </button>

        <div className="relative overflow-hidden px-6 pb-2 pt-7 sm:px-8 sm:pt-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(109,8,8,0.18),transparent_70%)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -left-8 bottom-0 h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(196,165,116,0.28),transparent_70%)]"
          />

          <div className="relative space-y-3">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6d0808]">
              <Sparkles className="size-3.5" aria-hidden />
              {copy.eyebrow}
            </p>
            <h2
              id="demo-showcase-title"
              className="text-balance text-2xl font-semibold leading-tight tracking-[-0.03em] text-[#2d0000] sm:text-[1.65rem]"
            >
              {copy.title}
            </h2>
            <div className="space-y-3 text-pretty text-[15px] leading-relaxed text-[#5c4038]">
              <p>{copy.lead}</p>
              <p>{copy.body}</p>
              <p className="font-medium text-[#3a1a12]">{copy.invite}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[#6d0808]/10 bg-[#efe6d8]/80 p-5 sm:px-8 sm:pb-7">
          <Link
            href="/?access=1"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#6d0808] px-5 text-sm font-semibold text-[#f3ebe0] transition hover:bg-[#5a0606]"
            onClick={dismiss}
          >
            {copy.contactLabel}
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#2d0000]/15 bg-transparent px-5 text-sm font-semibold text-[#2d0000] transition hover:bg-[#2d0000]/5"
            onClick={dismiss}
          >
            {copy.continueLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
