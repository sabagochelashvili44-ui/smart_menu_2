"use client";

import {
  BarChart3,
  Globe2,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingHubT } from "@/lib/landing-hub-i18n";
import { cn } from "@/lib/utils";

export function ValueBanner({ className }: { className?: string }) {
  const { locale } = useLandingLocale();
  const hub = landingHubT(locale);

  const pillars = [
    {
      n: "01",
      icon: Globe2,
      title: hub.valueLangTitle,
      focus: hub.valueLangFocus,
    },
    {
      n: "02",
      icon: ShoppingBag,
      title: hub.valueCartTitle,
      focus: hub.valueCartFocus,
    },
    {
      n: "03",
      icon: Sparkles,
      title: hub.valueAssistTitle,
      focus: hub.valueAssistFocus,
    },
    {
      n: "04",
      icon: BarChart3,
      title: hub.valueAnalyticsTitle,
      focus: hub.valueAnalyticsFocus,
    },
  ] as const;

  return (
    <section className={cn("relative px-5 py-10 sm:px-8 sm:py-12", className)}>
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] bg-[#2a0a0a] px-6 py-12 sm:px-10 sm:py-14 md:px-12 md:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_10%,rgba(196,165,116,0.26),transparent_45%),radial-gradient(ellipse_at_85%_90%,rgba(109,8,8,0.55),transparent_52%),linear-gradient(145deg,#1a0808_0%,#2a0a0a_48%,#3a1210_100%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-[linear-gradient(90deg,transparent,#f6e7c160,transparent)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -bottom-20 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(246,231,193,0.12),transparent_70%)] blur-2xl"
        />

        <div className="relative">
          <div className="mx-auto max-w-3xl text-center">
            <div className="flex items-center justify-center gap-3">
              <span aria-hidden className="h-px w-9 bg-[#f6e7c1]/45" />
              <p className="text-sm font-semibold tracking-[0.18em] text-[#f6e7c1]/75 uppercase">
                {hub.valueEyebrow}
              </p>
              <span aria-hidden className="h-px w-9 bg-[#f6e7c1]/45" />
            </div>
            <h2 className="mt-5 text-balance text-3xl font-semibold tracking-[-0.035em] text-[#f6e7c1] sm:text-4xl md:text-[2.55rem] md:leading-[1.12]">
              {hub.valueTitle}
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-[#f3ebe0]/72 sm:text-lg">
              {hub.valueSub}
            </p>
          </div>

          <ul className="mt-12 grid gap-x-10 gap-y-0 sm:grid-cols-2">
            {pillars.map(({ n, icon: Icon, title, focus }) => (
              <li
                key={title}
                className="group border-t border-[#f6e7c1]/15 py-7"
              >
                <div className="flex items-start gap-4 sm:gap-5">
                  <div className="flex flex-col items-center gap-3 pt-0.5">
                    <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#f6e7c1]/55">
                      {n}
                    </span>
                    <span className="flex size-10 items-center justify-center rounded-full bg-[#f6e7c1]/10 text-[#f6e7c1] transition duration-300 group-hover:bg-[#f6e7c1] group-hover:text-[#3a0a0a]">
                      <Icon className="size-4" aria-hidden />
                    </span>
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <h3 className="text-[1.05rem] font-semibold tracking-[-0.02em] text-[#f6e7c1] sm:text-lg">
                      {title}
                    </h3>
                    <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-[#f3ebe0]/65 sm:text-[0.95rem]">
                      {focus}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-10 border-t border-[#f6e7c1]/15 pt-8 text-center text-lg font-semibold tracking-[-0.02em] text-[#f6e7c1] sm:text-xl">
            {hub.valueResultLine}
          </p>
        </div>
      </div>
    </section>
  );
}
