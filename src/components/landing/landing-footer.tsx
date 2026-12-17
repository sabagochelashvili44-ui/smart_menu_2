"use client";

import type { ReactNode, SVGProps } from "react";
import Link from "next/link";
import { ArrowUp, Mail, MapPin, MessageCircle } from "lucide-react";
import { AltatabLogo } from "@/components/landing/altatab-logo";
import { ADMIN_LOGIN_HREF } from "@/components/landing/landing-shell";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { cn } from "@/lib/utils";

const CONTACT_EMAIL = "menu@altatab.com";

function SocialIcon({
  children,
  ...props
}: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="size-4"
      {...props}
    >
      {children}
    </svg>
  );
}

function FacebookIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <SocialIcon {...props}>
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </SocialIcon>
  );
}

function InstagramIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <SocialIcon {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
    </SocialIcon>
  );
}

function LinkedinIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <SocialIcon {...props}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </SocialIcon>
  );
}

function YoutubeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <SocialIcon {...props}>
      <path d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.7 4.8 12 4.8 12 4.8s-6.7 0-8.5.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 1.2 12a29 29 0 0 0 .3 4.8 2.8 2.8 0 0 0 2 2c1.8.4 8.5.4 8.5.4s6.7 0 8.5-.4a2.8 2.8 0 0 0 2-2 29 29 0 0 0 .3-4.8 29 29 0 0 0-.3-4.8z" />
      <path d="m10 15.2 5.2-3.2L10 8.8v6.4z" fill="currentColor" stroke="none" />
    </SocialIcon>
  );
}

const SOCIALS = [
  {
    key: "facebook" as const,
    href: "https://www.facebook.com/altatab",
    Icon: FacebookIcon,
  },
  {
    key: "instagram" as const,
    href: "https://www.instagram.com/altatab",
    Icon: InstagramIcon,
  },
  {
    key: "linkedin" as const,
    href: "https://www.linkedin.com/company/altatab",
    Icon: LinkedinIcon,
  },
  {
    key: "youtube" as const,
    href: "https://www.youtube.com/@altatab",
    Icon: YoutubeIcon,
  },
];

function FooterLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="text-sm text-[#f3ebe0]/65 transition hover:text-[#f6e7c1]"
    >
      {children}
    </Link>
  );
}

export function LandingFooter({ className }: { className?: string }) {
  const { t } = useLandingLocale();
  const year = new Date().getFullYear();

  const socialLabels = {
    facebook: t.footerSocialFacebook,
    instagram: t.footerSocialInstagram,
    linkedin: t.footerSocialLinkedin,
    youtube: t.footerSocialYoutube,
  };

  const platformLinks = [
    { href: "/features", label: t.navFeatures },
    { href: "/how-it-works", label: t.navHow },
    { href: "/about", label: t.navAbout },
    { href: "/contact", label: t.navContact },
    { href: ADMIN_LOGIN_HREF, label: t.signIn },
  ];

  const solutionLinks = [
    { href: "/features", label: t.footerSolutionRestaurants },
    { href: "/features", label: t.footerSolutionWine },
    { href: "/features", label: t.footerSolutionTourist },
    { href: "/features", label: t.footerSolutionMenu },
  ];

  const scrollToTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <footer className={cn("bg-[#120e0d] text-[#f3ebe0]", className)}>
      {/* Main grid */}
      <div className="border-b border-[#f3ebe0]/10">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 sm:py-14 md:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {/* Brand */}
          <div className="min-w-0">
            <Link
              href="/"
              className="inline-flex text-[#f6e7c1] transition hover:opacity-90"
              aria-label="AltaTab"
            >
              <AltatabLogo
                wordmarkClassName="text-lg font-semibold tracking-[-0.03em] text-[#f6e7c1]"
                markClassName="size-10 sm:size-11"
              />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#f3ebe0]/55">
              {t.footerTag}
            </p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {SOCIALS.map(({ key, href, Icon }) => (
                <li key={key}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={socialLabels[key]}
                    className="inline-flex size-9 items-center justify-center rounded-lg border border-[#f3ebe0]/12 text-[#f3ebe0]/70 transition hover:border-[#f6e7c1]/35 hover:text-[#f6e7c1]"
                  >
                    <Icon className="size-4" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Platform nav */}
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#f6e7c1]/80 uppercase">
              {t.footerNavHeading}
            </p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {platformLinks.map((item) => (
                <li key={item.href + item.label}>
                  <FooterLink href={item.href}>{item.label}</FooterLink>
                </li>
              ))}
            </ul>
          </div>

          {/* Solutions */}
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#f6e7c1]/80 uppercase">
              {t.footerSolutionsHeading}
            </p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {solutionLinks.map((item) => (
                <li key={item.label}>
                  <FooterLink href={item.href}>{item.label}</FooterLink>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#f6e7c1]/80 uppercase">
              {t.footerContactHeading}
            </p>
            <ul className="mt-4 flex flex-col gap-3.5 text-sm">
              <li className="flex items-start gap-2.5 text-[#f3ebe0]/65">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-[#f6e7c1]/70"
                  aria-hidden
                />
                <span>{t.footerLocation}</span>
              </li>
              <li>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="flex items-start gap-2.5 text-[#f3ebe0]/65 transition hover:text-[#f6e7c1]"
                >
                  <Mail
                    className="mt-0.5 size-4 shrink-0 text-[#f6e7c1]/70"
                    aria-hidden
                  />
                  <span>
                    <span className="sr-only">{t.footerEmailLabel}: </span>
                    {CONTACT_EMAIL}
                  </span>
                </a>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="flex items-start gap-2.5 text-[#f3ebe0]/65 transition hover:text-[#f6e7c1]"
                >
                  <MessageCircle
                    className="mt-0.5 size-4 shrink-0 text-[#f6e7c1]/70"
                    aria-hidden
                  />
                  <span>{t.footerQuickContact}</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Legal bar */}
      <div className="px-5 py-5 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#f3ebe0]/40">
            © {year} AltaTab. {t.footerCopy}
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href="/terms"
              className="text-xs text-[#f3ebe0]/50 transition hover:text-[#f6e7c1]"
            >
              {t.footerTerms}
            </Link>
            <Link
              href="/privacy"
              className="text-xs text-[#f3ebe0]/50 transition hover:text-[#f6e7c1]"
            >
              {t.footerPrivacy}
            </Link>
            <button
              type="button"
              onClick={scrollToTop}
              aria-label={t.footerBackToTop}
              className="inline-flex size-8 items-center justify-center rounded-lg border border-[#f3ebe0]/12 text-[#f3ebe0]/60 transition hover:border-[#f6e7c1]/30 hover:text-[#f6e7c1]"
            >
              <ArrowUp className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
