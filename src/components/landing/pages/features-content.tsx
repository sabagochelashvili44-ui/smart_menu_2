"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BellRing,
  ChefHat,
  Clock3,
  Globe2,
  LayoutDashboard,
  Package,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { useLandingActions } from "@/components/landing/landing-shell";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingFeaturesT } from "@/lib/landing-features-i18n";
import { cn } from "@/lib/utils";

const SECTION_ICONS: Record<string, LucideIcon[]> = {
  "digital-menu": [QrCode, Clock3, UtensilsCrossed],
  multilingual: [Globe2, Sparkles],
  "ai-chef": [ChefHat, ShieldCheck, ShoppingBag],
  "table-service": [ShoppingBag, BellRing, Star],
  "kitchen-floor": [LayoutDashboard, UtensilsCrossed, Package],
  "back-office": [QrCode, Sparkles],
  "analytics-stock": [Package, BarChart3, Search],
  "team-access": [Users, ShieldCheck],
};

export function FeaturesContent() {
  const { locale } = useLandingLocale();
  const copy = landingFeaturesT(locale);
  const { openAccess } = useLandingActions();
  const demoMenuHref = `/menu/altatab-demo/table/1?lang=${locale}&notice=1`;
  const [activeId, setActiveId] = useState(copy.sections[0]?.id ?? "");
  const [navPinned, setNavPinned] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const navSentinelRef = useRef<HTMLDivElement>(null);
  // Measured when the nav pins, so the placeholder keeps the page from jumping.
  const [navHeight, setNavHeight] = useState(0);

  useEffect(() => {
    const nodes = copy.sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (nodes.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              (b.intersectionRatio ?? 0) - (a.intersectionRatio ?? 0),
          );
        const top = visible[0]?.target as HTMLElement | undefined;
        if (top?.id) setActiveId(top.id);
      },
      {
        rootMargin: "-28% 0px -52% 0px",
        threshold: [0.08, 0.2, 0.4],
      },
    );

    for (const node of nodes) io.observe(node);
    return () => io.disconnect();
  }, [copy.sections]);

  useEffect(() => {
    const sentinel = navSentinelRef.current;
    if (!sentinel) return;

    const headerOffset = () => {
      const header = document.querySelector("header");
      return header?.getBoundingClientRect().height ?? 64;
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const navBox = navRef.current?.offsetHeight;
        if (navBox) setNavHeight(navBox);
        // Pin when the sentinel (start of nav) scrolls above the sticky header.
        setNavPinned(!entry.isIntersecting && entry.boundingClientRect.top < headerOffset());
      },
      {
        rootMargin: `-${headerOffset()}px 0px 0px 0px`,
        threshold: [0, 1],
      },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>(`[data-section="${activeId}"]`);
    if (!active) return;
    const navBox = nav.getBoundingClientRect();
    const chipBox = active.getBoundingClientRect();
    if (chipBox.left < navBox.left + 12 || chipBox.right > navBox.right - 12) {
      active.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [activeId, navPinned]);

  return (
    <div className="bg-[#f3ebe0]">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[#2d0000]/8 bg-[#120e0d] px-5 py-16 sm:px-8 sm:py-20">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(109,8,8,0.45),transparent_55%),radial-gradient(ellipse_at_90%_80%,rgba(246,231,193,0.08),transparent_45%)]"
        />
        <div className="relative mx-auto max-w-6xl">
          <h1 className="max-w-3xl text-3xl font-semibold tracking-[-0.03em] text-[#f6e7c1] sm:text-5xl">
            {copy.title}
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-relaxed text-[#f3ebe0]/72 sm:text-lg">
            {copy.sub}
          </p>
        </div>
      </section>

      {/* Scannable nav — fixed under site header while scrolling sections */}
      <div ref={navSentinelRef} aria-hidden className="h-0" />
      {navPinned ? (
        <div
          aria-hidden
          style={{ height: navHeight || 52 }}
          className="shrink-0"
        />
      ) : null}
      <div
        className={cn(
          "z-30 border-b border-[#2d0000]/8 bg-[#f3ebe0]/95 backdrop-blur-md supports-backdrop-filter:bg-[#f3ebe0]/88",
          navPinned ? "fixed inset-x-0 top-16 sm:top-17" : "relative",
        )}
      >
        <nav
          ref={navRef}
          aria-label={copy.eyebrow}
          className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-5 py-3 sm:px-8 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {copy.sections.map((section) => {
            const active = activeId === section.id;
            return (
              <a
                key={section.id}
                href={`#${section.id}`}
                data-section={section.id}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium tracking-wide transition",
                  active
                    ? "border-[#6d0808]/25 bg-[#6d0808] text-[#f6e7c1]"
                    : "border-[#2d0000]/10 bg-[#ebe3d4]/70 text-[#5c4038] hover:border-[#6d0808]/20 hover:text-[#2d0000]",
                )}
              >
                {section.navLabel}
              </a>
            );
          })}
        </nav>
      </div>

      {/* Feature sections */}
      {copy.sections.map((section, sectionIndex) => {
        const icons = SECTION_ICONS[section.id] ?? [Sparkles];
        const ivory = sectionIndex % 2 === 0;

        return (
          <section
            key={section.id}
            id={section.id}
            className={cn(
              "scroll-mt-36 border-b border-[#2d0000]/8 px-5 py-16 sm:scroll-mt-40 sm:px-8 sm:py-20",
              ivory ? "bg-[#f7f1e8]" : "bg-[#e8dfd1]",
            )}
          >
            <div className="mx-auto max-w-6xl">
              <h2 className="max-w-3xl text-2xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-[1.85rem] sm:leading-snug">
                {section.title}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5c4038] sm:text-[0.975rem]">
                {section.intro}
              </p>

              <ul
                className={cn(
                  "mt-10 grid gap-4",
                  section.items.length === 1
                    ? "max-w-2xl"
                    : section.items.length === 2
                      ? "sm:grid-cols-2"
                      : "sm:grid-cols-2 lg:grid-cols-3",
                )}
              >
                {section.items.map((item, itemIndex) => {
                  const Icon = icons[itemIndex % icons.length] ?? Sparkles;
                  return (
                    <li
                      key={item.title}
                      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#2d0000]/10 bg-[#faf6ef] px-5 pt-5 pb-6 sm:px-6 sm:pt-6 sm:pb-7"
                    >
                      <span
                        aria-hidden
                        className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#6d0808aa,transparent)] opacity-70"
                      />
                      <span className="inline-flex size-9 items-center justify-center rounded-lg border border-[#6d0808]/12 bg-[#f3ebe0] text-[#6d0808]">
                        <Icon className="size-4" aria-hidden strokeWidth={1.75} />
                      </span>
                      <h3 className="mt-4 text-[0.975rem] font-semibold tracking-[-0.02em] text-[#2d0000] sm:text-base">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#6a4f45]">
                        {item.body}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        );
      })}

      {/* Understated demo CTA */}
      <section className="border-t border-[#2d0000]/10 bg-[#f3ebe0] px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-[1.5rem] border border-[#2d0000]/10 bg-[#120e0d] px-6 py-10 sm:px-10 sm:py-12">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-xl">
                <p className="text-xs font-semibold tracking-[0.16em] text-[#f6e7c1]/55 uppercase">
                  {copy.eyebrow}
                </p>
                <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#f6e7c1] sm:text-3xl">
                  {copy.ctaTitle}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#f3ebe0]/62 sm:text-base">
                  {copy.ctaBody}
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
                  href={demoMenuHref}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#f3ebe0]/22 bg-transparent px-5 text-sm font-semibold text-[#f3ebe0]/90 transition hover:border-[#f6e7c1]/45 hover:text-[#f6e7c1]"
                >
                  {copy.ctaDemo}
                </Link>
                <Link
                  href="/how-it-works"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-transparent px-4 text-sm font-medium text-[#f3ebe0]/55 transition hover:text-[#f6e7c1]"
                >
                  {copy.ctaHow}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
