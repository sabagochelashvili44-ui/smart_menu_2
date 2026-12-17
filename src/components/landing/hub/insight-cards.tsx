"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ScrollReveal } from "@/components/landing/hub/scroll-reveal";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingHubT } from "@/lib/landing-hub-i18n";
import { cn } from "@/lib/utils";

function ClarityMeter({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative h-18 w-29 overflow-hidden rounded-lg border border-[#f6e7c1]/22 bg-[#f6e7c1]/[0.07]",
        className,
      )}
    >
      <div className="absolute inset-x-0 top-0 h-px bg-[#f6e7c1]/25" />
      <div className="absolute inset-y-2 left-2 w-px bg-[#f6e7c1]/15" />
      <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-1">
        <span className="truncate text-[9px] font-semibold tracking-[0.08em] text-[#f6e7c1]/70 uppercase">
          {label}
        </span>
        <span className="shrink-0 text-[10px] font-semibold tabular-nums text-[#f6e7c1]/90">
          38%
        </span>
      </div>
      <div className="absolute right-3 bottom-3 left-3">
        <div className="h-1.5 overflow-hidden rounded-full bg-[#f6e7c1]/15">
          <div className="h-full w-[38%] rounded-full bg-[#f6e7c1]/75 transition duration-500 group-hover:w-[52%] group-hover:bg-[#f6e7c1]" />
        </div>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className={cn(
                "h-0.5 flex-1 rounded-full bg-[#f6e7c1]/20",
                i <= 2 && "bg-[#f6e7c1]/55",
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function UpsellSpark({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const bars = [28, 48, 36, 72, 44, 88];
  return (
    <div
      className={cn(
        "relative h-18 w-29 overflow-hidden rounded-lg border border-[#f6e7c1]/22 bg-[#f6e7c1]/[0.07]",
        className,
      )}
    >
      <div className="absolute inset-x-0 top-0 h-px bg-[#f6e7c1]/25" />
      <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-1">
        <span className="truncate text-[9px] font-semibold tracking-[0.08em] text-[#f6e7c1]/70 uppercase">
          {label}
        </span>
        <span className="shrink-0 text-[10px] font-semibold tabular-nums text-[#f6e7c1]/90">
          +18%
        </span>
      </div>
      <div className="absolute right-3 bottom-3 left-3 flex h-7 items-end gap-0.75">
        {bars.map((h, idx) => (
          <span
            key={idx}
            className="flex-1 rounded-xs bg-[#f6e7c1]/40 transition duration-500 group-hover:bg-[#f6e7c1]/80"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
      <svg
        aria-hidden
        className="pointer-events-none absolute right-3 bottom-3 left-3 h-7 opacity-70"
        viewBox="0 0 100 28"
        preserveAspectRatio="none"
      >
        <polyline
          fill="none"
          stroke="rgba(246,231,193,0.85)"
          strokeWidth="1.5"
          points="0,22 18,16 34,19 52,8 70,14 100,4"
        />
      </svg>
    </div>
  );
}

function LanguageGrid({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex h-18 w-32 flex-col justify-between overflow-hidden rounded-lg border border-[#f6e7c1]/22 bg-[#f6e7c1]/[0.07] px-3 py-2.5",
        className,
      )}
    >
      <div className="absolute inset-x-0 top-0 h-px bg-[#f6e7c1]/25" />
      <div className="relative flex items-center justify-between gap-2">
        <span className="truncate text-[9px] font-semibold tracking-[0.08em] text-[#f6e7c1]/70 uppercase">
          {label}
        </span>
        <span className="shrink-0 text-[10px] font-semibold tabular-nums text-[#f6e7c1]/90">
          1 / 12
        </span>
      </div>
      <div className="relative grid grid-cols-6 gap-1">
        {Array.from({ length: 12 }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "h-2 rounded-xs bg-[#f6e7c1]/18 transition duration-500",
              i === 0 && "bg-[#f6e7c1]/75 group-hover:bg-[#f6e7c1]",
              i > 0 && "group-hover:bg-[#f6e7c1]/35",
            )}
          />
        ))}
      </div>
    </div>
  );
}

export function InsightCards({ className }: { className?: string }) {
  const { locale } = useLandingLocale();
  const hub = landingHubT(locale);

  const cards = [
    {
      badge: hub.insight1Badge,
      title: hub.insight1Title,
      body: hub.insight1Body,
      cta: hub.insight1Cta,
      metric: hub.insight1Metric,
      href: "/features",
      tone: "from-[#3a0a0a] via-[#4a1010] to-[#6d0808]",
      Visual: ClarityMeter,
    },
    {
      badge: hub.insight2Badge,
      title: hub.insight2Title,
      body: hub.insight2Body,
      cta: hub.insight2Cta,
      metric: hub.insight2Metric,
      href: "/features",
      tone: "from-[#1a0c0a] via-[#3a2418] to-[#5a3a26]",
      Visual: UpsellSpark,
    },
    {
      badge: hub.insight3Badge,
      title: hub.insight3Title,
      body: hub.insight3Body,
      cta: hub.insight3Cta,
      metric: hub.insight3Metric,
      href: "/features",
      tone: "from-[#3a0a0a] via-[#4a1010] to-[#6d0808]",
      Visual: LanguageGrid,
    },
  ] as const;

  return (
    <section
      className={cn(
        "relative bg-[#ebe3d4] px-5 py-16 sm:px-8 sm:py-20",
        className,
      )}
    >
      <div className="mx-auto max-w-6xl">
        <ScrollReveal>
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6d0808] uppercase">
            {hub.insightsEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-4xl">
            {hub.insightsTitle}
          </h2>
        </ScrollReveal>

        <ul className="mt-12 grid gap-5 md:grid-cols-3">
          {cards.map((card, i) => {
            const Visual = card.Visual;
            return (
              <ScrollReveal key={card.href + card.title} delayMs={i * 90}>
                <li>
                  <Link
                    href={card.href}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#2d0000]/12 bg-[#f3ebe0] shadow-[0_1px_0_rgba(45,0,0,0.04)] transition duration-300 hover:-translate-y-1 hover:border-[#2d0000]/18 hover:shadow-[0_18px_36px_rgba(45,0,0,0.1)]"
                  >
                    <div
                      className={cn(
                        "relative h-40 overflow-hidden bg-linear-to-br p-5",
                        card.tone,
                      )}
                    >
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 opacity-40"
                        style={{
                          backgroundImage:
                            "linear-gradient(rgba(246,231,193,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(246,231,193,0.06) 1px, transparent 1px)",
                          backgroundSize: "20px 20px",
                        }}
                      />
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 opacity-0 transition duration-500 group-hover:opacity-100"
                        style={{
                          background:
                            "radial-gradient(circle at 82% 18%, rgba(246,231,193,0.22), transparent 48%)",
                        }}
                      />
                      <span className="relative inline-flex rounded-full border border-[#3a0a0a]/10 bg-[#f6e7c1]/95 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#3a0a0a] shadow-sm transition duration-300 group-hover:scale-[1.02]">
                        {card.badge}
                      </span>
                      <Visual
                        label={card.metric}
                        className="absolute right-4 bottom-4"
                      />
                    </div>
                    <div className="flex flex-1 flex-col px-5 pt-5 pb-5">
                      <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#2d0000]">
                        {card.title}
                      </h3>
                      <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#5c4038]">
                        {card.body}
                      </p>
                      <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-[#6d0808]">
                        {card.cta}
                        <ArrowUpRight className="size-4 transition duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </div>
                  </Link>
                </li>
              </ScrollReveal>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
