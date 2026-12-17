"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { AltatabLogo } from "@/components/landing/altatab-logo";
import { LandingLanguageSwitcher } from "@/components/landing/landing-language-switcher";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { cn } from "@/lib/utils";

type AltatabHeaderProps = {
  signInHref?: string;
  className?: string;
  onRequestAccess?: () => void;
};

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavAnchor({
  href,
  children,
  onNavigate,
  className,
  active = false,
}: {
  href: string;
  children: ReactNode;
  onNavigate?: () => void;
  className?: string;
  active?: boolean;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "whitespace-nowrap text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0b] xl:text-sm",
        active
          ? "text-[#f6e7c1]"
          : "text-white/70 hover:text-white",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function AltatabHeader({
  signInHref = "/login",
  className,
  onRequestAccess,
}: AltatabHeaderProps) {
  const { t } = useLandingLocale();
  const pathname = usePathname() ?? "/";
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuId = useId();

  const desktopNav = useMemo(
    () =>
      [
        { href: "/features", label: t.navFeaturesShort },
        { href: "/how-it-works", label: t.navHowShort },
        { href: "/about", label: t.navAboutShort },
        { href: "/contact", label: t.navContactShort },
      ] as const,
    [t],
  );

  const mobileNav = useMemo(
    () =>
      [
        { href: "/features", label: t.navFeatures },
        { href: "/how-it-works", label: t.navHow },
        { href: "/about", label: t.navAbout },
        { href: "/contact", label: t.navContact },
      ] as const,
    [t],
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  function closeMobile() {
    setMobileOpen(false);
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full border-b border-white/10 bg-[#0a0a0b]/72 text-white backdrop-blur-md supports-backdrop-filter:bg-[#0a0a0b]/55",
        scrolled && "bg-[#0a0a0b]/88 shadow-[0_8px_32px_rgba(0,0,0,0.35)]",
        className,
      )}
    >
      <div className="mx-auto grid h-16 w-full max-w-6xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 sm:h-17 sm:gap-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="shrink-0 text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0b]"
          aria-label="Altatab home"
        >
          <AltatabLogo priority wordmarkClassName="text-white" />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden min-w-0 items-center justify-center gap-4 lg:flex xl:gap-6"
        >
          {desktopNav.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <NavAnchor key={item.href} href={item.href} active={active}>
                {item.label}
              </NavAnchor>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center justify-end gap-2">
          <LandingLanguageSwitcher className="hidden sm:block" />
          <Link
            href={signInHref}
            className="hidden h-9 items-center justify-center rounded-lg border border-white/15 bg-transparent px-3 text-sm font-medium text-white/90 transition hover:border-white/30 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/40 lg:inline-flex"
          >
            {t.signIn}
          </Link>
          <button
            type="button"
            onClick={onRequestAccess}
            className="hidden h-9 items-center justify-center rounded-lg bg-[#f3ebe0] px-3 text-sm font-semibold text-[#3a0a0a] shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/50 lg:inline-flex"
          >
            {t.requestAccess}
          </button>

          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/40 lg:hidden"
            aria-expanded={mobileOpen}
            aria-controls={menuId}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? (
              <X className="size-5" aria-hidden />
            ) : (
              <Menu className="size-5" aria-hidden />
            )}
          </button>
        </div>
      </div>

      <div
        id={menuId}
        className={cn(
          "border-t border-white/10 bg-[#0a0a0b]/95 backdrop-blur-md lg:hidden",
          mobileOpen ? "block" : "hidden",
        )}
      >
        <nav
          aria-label="Mobile"
          className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 sm:px-6"
        >
          {mobileNav.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMobile}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-3 text-base font-medium transition",
                  active
                    ? "bg-white/8 text-[#f6e7c1]"
                    : "text-white/80 hover:bg-white/5 hover:text-white",
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="mt-3 grid gap-2 border-t border-white/10 pt-4">
            <LandingLanguageSwitcher compact className="sm:hidden" />
            <Link
              href={signInHref}
              onClick={closeMobile}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-white/15 text-sm font-medium text-white transition hover:bg-white/5"
            >
              {t.signIn}
            </Link>
            <button
              type="button"
              onClick={() => {
                closeMobile();
                onRequestAccess?.();
              }}
              className="inline-flex h-11 items-center justify-center rounded-lg bg-[#f3ebe0] text-sm font-semibold text-[#3a0a0a] transition hover:bg-white"
            >
              {t.requestAccess}
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}
