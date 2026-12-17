"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { MessageCircle, X } from "lucide-react";
import { useLandingActions } from "@/components/landing/landing-shell";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingHubT } from "@/lib/landing-hub-i18n";
import { cn } from "@/lib/utils";

export function FloatingContact() {
  const { locale, t } = useLandingLocale();
  const hub = landingHubT(locale);
  const { openAccess } = useLandingActions();
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={hub.floatContactLabel}
          className="mb-3 w-[min(100vw-2rem,20rem)] rounded-2xl border border-[#2d0000]/10 bg-[#f3ebe0] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#2d0000]">
                {hub.floatContactTitle}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5c4038]">
                {hub.floatContactBody}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-[#5c4038] transition hover:bg-[#2d0000]/6"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-3 grid gap-2">
            <Link
              href="/contact"
              onClick={() => setOpen(false)}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-[#6d0808] text-sm font-semibold text-[#f3ebe0] transition hover:bg-[#5a0606]"
            >
              {hub.floatContactGo}
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openAccess();
              }}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[#2d0000]/15 text-sm font-semibold text-[#2d0000] transition hover:bg-[#2d0000]/5"
            >
              {hub.floatContactAccess}
            </button>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex h-12 items-center gap-2 rounded-full bg-[#6d0808] px-4 text-sm font-semibold text-[#f3ebe0] shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition hover:bg-[#5a0606] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/50",
        )}
      >
        <MessageCircle className="size-4" aria-hidden />
        <span className="hidden sm:inline">{hub.floatContactLabel}</span>
        <span className="sm:hidden">{t.navContactShort}</span>
      </button>
    </div>
  );
}
