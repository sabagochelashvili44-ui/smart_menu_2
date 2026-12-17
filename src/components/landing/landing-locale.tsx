"use client";

import { useStoredValue, writeStoredValue } from "@/lib/use-stored-value";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  DEFAULT_LANDING_LOCALE,
  LANDING_LOCALE_STORAGE_KEY,
  isLandingLocale,
  landingT,
  type LandingLocale,
} from "@/lib/landing-i18n";

type LandingLocaleContextValue = {
  locale: LandingLocale;
  setLocale: (locale: LandingLocale) => void;
  t: ReturnType<typeof landingT>;
};

const LandingLocaleContext = createContext<LandingLocaleContextValue | null>(
  null,
);

export function LandingLocaleProvider({ children }: { children: ReactNode }) {
  const stored = useStoredValue(LANDING_LOCALE_STORAGE_KEY);
  const locale: LandingLocale =
    stored && isLandingLocale(stored) ? stored : DEFAULT_LANDING_LOCALE;

  function setLocale(next: LandingLocale) {
    writeStoredValue(LANDING_LOCALE_STORAGE_KEY, next);
    document.documentElement.lang = next;
  }

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: landingT(locale),
    }),
    [locale],
  );

  return (
    <LandingLocaleContext.Provider value={value}>
      {children}
    </LandingLocaleContext.Provider>
  );
}

export function useLandingLocale() {
  const ctx = useContext(LandingLocaleContext);
  if (!ctx) {
    throw new Error("useLandingLocale must be used within LandingLocaleProvider");
  }
  return ctx;
}
