"use client";

import Link from "next/link";
import { BarChart3, HeartHandshake, LayoutDashboard } from "lucide-react";
import { useLandingActions } from "@/components/landing/landing-shell";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingAboutT } from "@/lib/landing-about-i18n";

const PILLAR_ICONS = [HeartHandshake, LayoutDashboard, BarChart3] as const;

export function AboutContent() {
  const { locale } = useLandingLocale();
  const copy = landingAboutT(locale);
  const { openAccess } = useLandingActions();

  return (
    <div className="bg-[#f3ebe0]">
      <section className="relative overflow-x-clip border-b border-[#2d0000]/8 bg-[#120e0d] px-4 py-16 sm:px-8 sm:py-28">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(109,8,8,0.45),transparent_55%),radial-gradient(ellipse_at_90%_80%,rgba(246,231,193,0.08),transparent_45%)]"
        />
        <div className="relative mx-auto max-w-4xl text-center">
          <h1 className="text-balance text-[1.65rem] font-semibold tracking-[-0.03em] text-[#f6e7c1] sm:text-5xl sm:leading-[1.18]">
            {copy.title}
          </h1>
          <p className="mt-6 text-pretty text-base leading-[1.75] text-[#f3ebe0]/72 sm:mt-10 sm:text-lg sm:leading-[1.8]">
            {copy.lead}
          </p>
          <p className="mt-5 text-pretty text-base leading-[1.75] text-[#f3ebe0]/62 sm:mt-8 sm:text-lg sm:leading-[1.8]">
            {copy.belief}
          </p>
        </div>
      </section>

      <section className="border-b border-[#2d0000]/8 bg-[#f7f1e8] px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6d0808] uppercase">
            {copy.uniteEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl text-2xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-3xl">
            {copy.uniteTitle}
          </h2>

          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {copy.pillars.map((pillar, index) => {
              const Icon = PILLAR_ICONS[index] ?? HeartHandshake;
              return (
                <li
                  key={pillar.title}
                  className="relative flex flex-col overflow-hidden rounded-2xl border border-[#2d0000]/10 bg-[#faf6ef] px-5 pt-5 pb-6 sm:px-6 sm:pt-6 sm:pb-7"
                >
                  <span
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#6d0808aa,transparent)] opacity-70"
                  />
                  <span className="inline-flex size-9 items-center justify-center rounded-lg border border-[#6d0808]/12 bg-[#f3ebe0] text-[#6d0808]">
                    <Icon className="size-4" aria-hidden strokeWidth={1.75} />
                  </span>
                  <h3 className="mt-4 text-base font-semibold tracking-[-0.02em] text-[#2d0000]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6a4f45]">
                    {pillar.body}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#2d0000]/8 bg-[#e8dfd1] px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6d0808] uppercase">
            {copy.approachEyebrow}
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-3xl">
            {copy.approachTitle}
          </h2>
          <p className="mt-5 text-base leading-relaxed text-[#5c4038] sm:text-lg">
            {copy.approachBody}
          </p>
        </div>
      </section>

      <section className="bg-[#f3ebe0] px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-[1.5rem] border border-[#2d0000]/10 bg-[#120e0d] px-6 py-10 sm:px-10 sm:py-12">
            <div className="flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#f6e7c1] sm:text-3xl">
                  {copy.ctaContact}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#f3ebe0]/62 sm:text-base">
                  {copy.approachBody}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={openAccess}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#f6e7c1] px-5 text-sm font-semibold text-[#3a0a0a] transition hover:bg-[#ebe3d4]"
                >
                  {copy.ctaContact}
                </button>
                <Link
                  href="/features"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#f3ebe0]/22 bg-transparent px-5 text-sm font-semibold text-[#f3ebe0]/90 transition hover:border-[#f6e7c1]/45 hover:text-[#f6e7c1]"
                >
                  {copy.ctaFeatures}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
