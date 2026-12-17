"use client";

import Link from "next/link";
import { ScrollReveal } from "@/components/landing/hub/scroll-reveal";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingHubT } from "@/lib/landing-hub-i18n";
import { cn } from "@/lib/utils";

export function LiveMetrics({ className }: { className?: string }) {
  const { locale } = useLandingLocale();
  const hub = landingHubT(locale);

  const metrics = [
    {
      label: hub.metric1Label,
      detail: hub.metric1Detail,
    },
    {
      label: hub.metric2Label,
      detail: hub.metric2Detail,
    },
    {
      label: hub.metric3Label,
      detail: hub.metric3Detail,
    },
    {
      label: hub.metric4Label,
      detail: hub.metric4Detail,
    },
  ];

  return (
    <section
      className={cn(
        "relative border-t border-[#2d0000]/8 bg-[#f3ebe0] px-5 py-16 sm:px-8 sm:py-20",
        className,
      )}
    >
      <div className="mx-auto max-w-6xl">
        <ScrollReveal>
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6d0808] uppercase">
            {hub.metricsEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-4xl">
            {hub.metricsTitle}
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5c4038]">
            {hub.metricsSub}
          </p>
        </ScrollReveal>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((m, i) => (
            <ScrollReveal key={m.label} delayMs={i * 70}>
              <li className="flex h-full flex-col rounded-2xl border border-[#2d0000]/10 bg-[#ebe3d4] p-5 sm:p-6">
                <p className="text-base font-semibold tracking-[-0.02em] text-[#2d0000] sm:text-lg">
                  {m.label}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#5c4038]">
                  {m.detail}
                </p>
              </li>
            </ScrollReveal>
          ))}
        </ul>

        <ScrollReveal delayMs={120}>
          <div className="mt-12 flex justify-center">
            <Link
              href="/features"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#6d0808] px-6 text-sm font-semibold text-[#f3ebe0] transition hover:bg-[#5a0606]"
            >
              {hub.metricsFeaturesCta}
            </Link>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
