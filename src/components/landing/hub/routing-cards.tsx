"use client";

import Link from "next/link";
import { ArrowRight, Compass, Layers, MessagesSquare, Users } from "lucide-react";
import { ScrollReveal } from "@/components/landing/hub/scroll-reveal";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingHubT } from "@/lib/landing-hub-i18n";
import { cn } from "@/lib/utils";

export function RoutingCards({ className }: { className?: string }) {
  const { locale } = useLandingLocale();
  const hub = landingHubT(locale);

  const routes = [
    {
      href: "/features",
      hook: hub.routeFeaturesHook,
      cta: hub.routeFeaturesCta,
      icon: Layers,
    },
    {
      href: "/how-it-works",
      hook: hub.routeHowHook,
      cta: hub.routeHowCta,
      icon: Compass,
    },
    {
      href: "/about",
      hook: hub.routeAboutHook,
      cta: hub.routeAboutCta,
      icon: Users,
    },
    {
      href: "/contact",
      hook: hub.routeContactHook,
      cta: hub.routeContactCta,
      icon: MessagesSquare,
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
            {hub.routesEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-4xl">
            {hub.routesTitle}
          </h2>
        </ScrollReveal>

        <ul className="mt-12 grid gap-4 sm:grid-cols-2">
          {routes.map((route, i) => {
            const Icon = route.icon;
            return (
              <ScrollReveal key={route.href} delayMs={i * 70}>
                <li>
                  <Link
                    href={route.href}
                    className="group flex h-full items-start gap-4 rounded-2xl border border-[#2d0000]/10 bg-[#f3ebe0] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-[#6d0808]/25 hover:shadow-[0_16px_36px_rgba(0,0,0,0.08)] sm:p-6"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#6d0808] text-[#f3ebe0] transition group-hover:scale-105">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-relaxed text-[#5c4038]">
                        {route.hook}
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#6d0808]">
                        {route.cta}
                        <ArrowRight className="size-4 transition group-hover:translate-x-1" />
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
