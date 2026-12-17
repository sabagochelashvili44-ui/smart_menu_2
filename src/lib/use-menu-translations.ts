"use client";

import {
  applyMenuTranslations,
  hasGeorgianScript,
  loadStoredMenuTranslations,
  needsLiveTranslation,
  staticMenuTranslation,
  type MenuLocale,
} from "@/lib/menu-copy";
import { useHydrated } from "@/lib/use-stored-value";
import { useEffect, useMemo, useState } from "react";

const NO_TRANSLATIONS: Record<string, string> = {};

function missingPhrases(signature: string, locale: MenuLocale) {
  const unique = [...new Set(signature.split("\n").filter(Boolean))];
  return unique.filter((text) => needsLiveTranslation(text, locale));
}

export function useMenuTranslations(
  locale: MenuLocale,
  phrases: string[],
  restaurantId?: string,
) {
  const signature = useMemo(
    () => phrases.map((item) => item.trim()).filter(Boolean).join("\n"),
    [phrases],
  );
  // One translation request per (language, restaurant, phrase set).
  const requestKey = `${locale}\n${restaurantId ?? ""}\n${signature}`;
  const [live, setLive] = useState<{ key: string; map: Record<string, string> }>({
    key: "",
    map: {},
  });
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const liveMap = live.key === requestKey ? live.map : NO_TRANSLATIONS;

  // Phrases the dictionary and the browser cache can't cover.
  const missingCount = useMemo(() => {
    if (locale === "ka") return 0;
    loadStoredMenuTranslations();
    return missingPhrases(signature, locale).length;
  }, [locale, signature]);
  // False on the server and during hydration, as before, so the markup matches.
  const hydrated = useHydrated();
  const translating = hydrated && missingCount > 0 && settledKey !== requestKey;

  useEffect(() => {
    if (locale === "ka") return;
    const missing = missingPhrases(signature, locale);
    if (missing.length === 0) return;

    const generation = { current: true };
    void fetch("/api/menu-translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: locale,
        texts: missing,
        restaurantId: restaurantId || undefined,
      }),
    })
      .then(async (res) => {
        const json = (await res.json()) as {
          translations?: Record<string, string>;
          error?: string | null;
        };
        if (json.error) {
          console.error("[menu-translate]", json.error);
        }
        const map = json.translations ?? {};
        if (!generation.current) return;
        if (Object.keys(map).length > 0) {
          applyMenuTranslations(locale, map);
          setLive((current) => ({
            key: requestKey,
            map: { ...(current.key === requestKey ? current.map : {}), ...map },
          }));
        }
      })
      .catch((error) => {
        console.error("[menu-translate] fetch failed", error);
      })
      .finally(() => {
        if (generation.current) setSettledKey(requestKey);
      });

    return () => {
      generation.current = false;
    };
  }, [locale, restaurantId, signature, requestKey]);

  const translate = useMemo(() => {
    return (text: string) => {
      if (!text) return text;
      if (locale === "ka") return text;
      const fromDict = staticMenuTranslation(text, locale);
      if (fromDict) return fromDict;
      const live = liveMap[text] || liveMap[text.trim()];
      if (live && !hasGeorgianScript(live)) return live;
      return translating ? "…" : text;
    };
  }, [liveMap, locale, translating]);

  return { translating, translate };
}
