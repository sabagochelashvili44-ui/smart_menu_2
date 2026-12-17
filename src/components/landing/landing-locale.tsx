"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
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
  const [locale, setLocaleState] = useState<LandingLocale>(DEFAULT_LANDING_LOCALE);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LANDING_LOCALE_STORAGE_KEY);
      if (stored && isLandingLocale(stored)) setLocaleState(stored);
    } catch {
      /* ignore */
    }
  }, []);

  function setLocale(next: LandingLocale) {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LANDING_LOCALE_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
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
