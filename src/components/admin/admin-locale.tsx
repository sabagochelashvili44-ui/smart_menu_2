"use client";

import {
  ADMIN_LANGS,
  ADMIN_LOCALE_KEY,
  isAdminLocale,
  adminUi,
  type AdminCopy,
  type AdminLocale,
} from "@/lib/admin-i18n";
import { useStoredValue, writeStoredValue } from "@/lib/use-stored-value";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";

function rememberForServer(locale: AdminLocale) {
  document.cookie = `${ADMIN_LOCALE_KEY}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/** Cookie the server reads as the time zone fallback until the restaurant saves one. */
const BROWSER_TZ_COOKIE = "altatab_tz";

function rememberBrowserZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone) return;
    const value = encodeURIComponent(zone);
    if (document.cookie.includes(`${BROWSER_TZ_COOKIE}=${value}`)) return;
    document.cookie = `${BROWSER_TZ_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // Old browsers without Intl time zones: the server keeps its default.
  }
}

const AdminLocaleContext = createContext<{
  locale: AdminLocale;
  setLocale: (locale: AdminLocale) => void;
  t: AdminCopy;
} | null>(null);

export function AdminLocaleProvider({
  children,
  // Sign-in and password pages open in English until a language is chosen;
  // the admin layout passes the saved language.
  initialLocale = "en",
}: {
  children: ReactNode;
  /** From the cookie, so the server and the first client render agree. */
  initialLocale?: AdminLocale;
}) {
  const stored = useStoredValue(ADMIN_LOCALE_KEY);
  const locale: AdminLocale = isAdminLocale(stored) ? stored : initialLocale;

  // Browsers that chose a language before the cookie existed: copy it over
  // so the next page load renders in it from the server.
  useEffect(() => {
    if (isAdminLocale(stored) && stored !== initialLocale) rememberForServer(stored);
  }, [initialLocale, stored]);

  useEffect(() => {
    rememberBrowserZone();
  }, []);

  const setLocale = useCallback((next: AdminLocale) => {
    writeStoredValue(ADMIN_LOCALE_KEY, next);
    rememberForServer(next);
    document.documentElement.lang = next;
  }, []);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: adminUi[locale],
    }),
    [locale, setLocale],
  );

  return (
    <AdminLocaleContext.Provider value={value}>
      {children}
    </AdminLocaleContext.Provider>
  );
}

export function useAdminLocale() {
  const ctx = useContext(AdminLocaleContext);
  if (!ctx) {
    throw new Error("useAdminLocale must be used inside AdminLocaleProvider");
  }
  return ctx;
}

export function AdminLanguageSwitcher() {
  const { locale, setLocale, t } = useAdminLocale();

  return (
    <label className="auth-lang flex items-center gap-2 text-sm">
      <span className="auth-lang-label text-muted-foreground hidden sm:inline">
        {t.language}
      </span>
      <select
        aria-label={t.language}
        className="auth-lang-select border-input bg-background text-foreground h-9 rounded-lg border px-2.5 text-sm font-medium outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
        value={locale}
        onChange={(event) => setLocale(event.target.value as AdminLocale)}
      >
        {ADMIN_LANGS.map((lang) => (
          <option key={lang.id} value={lang.id}>
            {lang.flag} {lang.short}
          </option>
        ))}
      </select>
    </label>
  );
}
