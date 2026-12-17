"use client";

import Link from "next/link";
import { useLandingLocale } from "@/components/landing/landing-locale";

type LegalKind = "terms" | "privacy";

const copy = {
  terms: {
    ka: {
      title: "წესები და პირობები",
      body: "AltaTab-ის გამოყენების პირობები მოკლედ განიხილება წვდომის მოთხოვნისა და ხელშეკრულების პროცესში. დეტალური დოკუმენტისთვის დაგვიკავშირდით.",
    },
    en: {
      title: "Terms & conditions",
      body: "AltaTab usage terms are reviewed during access request and contracting. Contact us for the full document.",
    },
    ru: {
      title: "Условия использования",
      body: "Условия использования AltaTab обсуждаются при запросе доступа и заключении договора. Свяжитесь с нами за полным документом.",
    },
  },
  privacy: {
    ka: {
      title: "კონფიდენციალურობის პოლიტიკა",
      body: "ჩვენ ვიცავთ სტუმრისა და ობიექტის მონაცემებს პროდუქტის მუშაობის ფარგლებში. სრული პოლიტიკისთვის დაგვიკავშირდით.",
    },
    en: {
      title: "Privacy policy",
      body: "We protect guest and venue data within how the product operates. Contact us for the full policy.",
    },
    ru: {
      title: "Политика конфиденциальности",
      body: "Мы защищаем данные гостей и заведений в рамках работы продукта. Свяжитесь с нами за полной политикой.",
    },
  },
} as const;

export function LegalContent({ kind }: { kind: LegalKind }) {
  const { locale, t } = useLandingLocale();
  const pack = copy[kind][locale === "ka" || locale === "ru" ? locale : "en"];

  return (
    <div className="bg-[#f3ebe0]">
      <section className="px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-4xl">
            {pack.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#5c4038]">
            {pack.body}
          </p>
          <Link
            href="/contact"
            className="mt-8 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#6d0808] px-5 text-sm font-semibold text-[#f3ebe0] transition hover:bg-[#5a0606]"
          >
            {t.navContact}
          </Link>
        </div>
      </section>
    </div>
  );
}
