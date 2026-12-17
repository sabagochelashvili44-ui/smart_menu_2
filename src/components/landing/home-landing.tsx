"use client";

import Image from "next/image";
import Link from "next/link";
import { FloatingContact } from "@/components/landing/hub/floating-contact";
import { InsightCards } from "@/components/landing/hub/insight-cards";
import { LiveMetrics } from "@/components/landing/hub/live-metrics";
import { EditorialSlogan } from "@/components/landing/hub/editorial-slogan";
import { RoutingCards } from "@/components/landing/hub/routing-cards";
import { ScrollProgress } from "@/components/landing/hub/scroll-progress";
import { ScrollReveal } from "@/components/landing/hub/scroll-reveal";
import { ValueBanner } from "@/components/landing/hub/value-banner";
import { HeroPhoneMock } from "@/components/landing/hero-phone-mock";
import { LandingShell } from "@/components/landing/landing-shell";
import { useLandingLocale } from "@/components/landing/landing-locale";

function HomeHero() {
  const { locale, t } = useLandingLocale();
  const demoMenuHref = `/menu/altatab-demo/table/1?lang=${locale}&notice=1`;

  return (
    <section className="relative isolate min-h-[calc(100svh-4.25rem)] overflow-hidden">
      <Image
        src="/landing/altatab-hero-dining.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        className="pointer-events-none object-cover object-center"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,rgba(12,4,4,0.92)_0%,rgba(20,8,6,0.78)_42%,rgba(20,8,6,0.45)_70%,rgba(12,4,4,0.7)_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-20 right-[8%] h-[55vmin] w-[55vmin] rounded-full bg-[radial-gradient(circle,rgba(196,165,116,0.22),transparent_70%)] blur-2xl"
      />

      <div className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-8 lg:py-24">
        <div className="max-w-xl">
          <p className="mb-4 bg-[linear-gradient(110deg,#f6e7c1_20%,#fff8ea_45%,#c4a574_70%,#f6e7c1_95%)] bg-clip-text text-5xl font-semibold tracking-[-0.04em] text-transparent sm:text-6xl md:text-7xl">
            AltaTab
          </p>
          <h1 className="text-balance text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#f3ebe0] sm:text-3xl md:text-[2.15rem]">
            {t.heroTitle}
          </h1>
          <p className="mt-5 text-pretty text-base leading-relaxed text-[#f3ebe0]/78 sm:text-lg">
            {t.heroSub}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href={demoMenuHref}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#f3ebe0] px-6 text-base font-semibold text-[#3a0a0a] shadow-[0_14px_40px_rgba(0,0,0,0.35)] transition hover:bg-white"
            >
              {t.ctaDemo}
            </Link>
            <Link
              href="/how-it-works"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#f3ebe0]/35 px-6 text-base font-semibold text-[#f3ebe0] transition hover:bg-white/10"
            >
              {t.howEyebrow}
            </Link>
          </div>
        </div>

        <div className="relative flex items-center justify-center lg:justify-end">
          <HeroPhoneMock className="relative z-10" />
        </div>
      </div>
    </section>
  );
}

function HomeLandingInner() {
  return (
    <>
      <ScrollProgress />
      <HomeHero />
      <ScrollReveal>
        {/* Value proposition banner (replaces before/after) */}
        <ValueBanner />
      </ScrollReveal>
      <EditorialSlogan />
      <InsightCards />
      <LiveMetrics />
      <RoutingCards />
      <FloatingContact />
    </>
  );
}

export function HomeLanding() {
  return (
    <LandingShell>
      <HomeLandingInner />
    </LandingShell>
  );
}
