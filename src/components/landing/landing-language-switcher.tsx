"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Globe } from "lucide-react";
import { useLandingLocale } from "@/components/landing/landing-locale";
import {
  LANDING_LOCALES,
  landingLocaleMeta,
  type LandingLocale,
} from "@/lib/landing-i18n";
import { cn } from "@/lib/utils";

type LandingLanguageSwitcherProps = {
  className?: string;
  compact?: boolean;
};

export function LandingLanguageSwitcher({
  className,
  compact = false,
}: LandingLanguageSwitcherProps) {
  const { locale, setLocale, t } = useLandingLocale();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = landingLocaleMeta(locale);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function choose(next: LandingLocale) {
    setLocale(next);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={t.language}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 text-sm font-medium text-white/90 transition hover:border-white/30 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50",
          compact && "w-full justify-between px-3",
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          <Globe className="size-3.5 opacity-80" aria-hidden />
          <span className="tabular-nums">{compact ? current.native : current.short}</span>
        </span>
        <ChevronDown
          className={cn("size-3.5 opacity-70 transition", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={t.language}
          className={cn(
            "absolute z-50 mt-2 max-h-72 w-48 overflow-y-auto rounded-xl border border-white/10 bg-[#0c0d10]/98 p-1.5 shadow-[0_16px_48px_rgba(0,0,0,0.45)] backdrop-blur-xl",
            compact ? "left-0 right-0 w-full" : "right-0",
          )}
        >
          {LANDING_LOCALES.map((item) => {
            const active = item.id === locale;
            return (
              <li key={item.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => choose(item.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition",
                    active
                      ? "bg-cyan-400/15 text-cyan-200"
                      : "text-white/80 hover:bg-white/5 hover:text-white",
                  )}
                >
                  <span>{item.native}</span>
                  <span className="text-xs opacity-60">{item.short}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
