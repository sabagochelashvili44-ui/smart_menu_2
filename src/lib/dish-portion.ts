/**
 * Portion facts a restaurant can set per dish: how many people one serving is
 * meant for, and the serving size as printed on the menu. Both optional.
 */

export const MAX_SERVES = 20;
export const MAX_PORTION_SIZE_LENGTH = 40;

/** 1–20 people, or null when unset / not a number. */
export function parseServes(value: unknown): number | null {
  if (value == null) return null;
  const raw = String(value).trim().replace(",", ".");
  if (!raw) return null;
  const parsed = Math.round(Number(raw));
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.min(parsed, MAX_SERVES);
}

/** Trimmed serving size ("350 გ", "5 ც.", "500 მლ"), or null. */
export function parsePortionSize(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.slice(0, MAX_PORTION_SIZE_LENGTH);
}

export function servesDraftValue(value: number | null | undefined) {
  return value == null || value < 1 ? "" : String(value);
}

/** People one serving feeds; 1 when the restaurant has not said otherwise. */
export function servesOf(dish: { serves?: number | null }) {
  const serves = parseServes(dish.serves);
  return serves ?? 1;
}

/** Servings needed so that `people` guests are covered. */
export function servingsFor(dish: { serves?: number | null }, people: number) {
  return Math.max(1, Math.ceil(Math.max(1, people) / servesOf(dish)));
}

type Locale = "ka" | "en" | "ru";

function ruPeople(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "человека";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "человека";
  return "человек";
}

/** "2–3 პერსონაზე"-style label for guests; null for a single serving. */
export function servesLabel(serves: number | null | undefined, locale: Locale) {
  const n = parseServes(serves);
  if (n == null || n < 2) return null;
  if (locale === "en") return `Serves ${n}`;
  if (locale === "ru") return `На ${n} ${ruPeople(n)}`;
  return `${n} პერსონაზე`;
}

/** One guest-facing line: "350 გ · 2 პერსონაზე". Null when nothing is set. */
export function portionLine(
  dish: { serves?: number | null; portion_size?: string | null },
  locale: Locale,
) {
  const parts = [localizePortionSize(dish.portion_size, locale), servesLabel(dish.serves, locale)].filter(
    Boolean,
  );
  return parts.length ? parts.join(" · ") : null;
}

const UNIT_LABELS: Record<string, Record<Locale, string>> = {
  g: { ka: "გ", en: "g", ru: "г" },
  kg: { ka: "კგ", en: "kg", ru: "кг" },
  ml: { ka: "მლ", en: "ml", ru: "мл" },
  l: { ka: "ლ", en: "l", ru: "л" },
  pcs: { ka: "ც.", en: "pcs", ru: "шт." },
};
const UNIT_ALIASES: Array<[RegExp, keyof typeof UNIT_LABELS]> = [
  [/^(?:კგ|kg|кг)$/iu, "kg"],
  [/^(?:გრ?|gr?|грамм?|гр?)$/iu, "g"],
  [/^(?:მლ|ml|мл)$/iu, "ml"],
  [/^(?:ლ|l|л|ლიტრი|литр)$/iu, "l"],
  [/^(?:ც\.?|ცალი|pcs?\.?|pieces?|шт\.?|штук)$/iu, "pcs"],
];
const SIZE_TOKEN_RE =
  /(\d+(?:[.,]\d+)?)\s*(კგ|kg|кг|გრ|გ|gr|g|грамм|гр|г|მლ|ml|мл|ლიტრი|литр|ლ|l|л|ცალი|ც\.?|pcs\.?|pc|pieces?|шт\.?|штук)(?![\p{L}])/giu;

/** "150 გ" → "150 g" for an English guest; text without a known unit is kept. */
export function localizePortionSize(value: string | null | undefined, locale: Locale) {
  const size = parsePortionSize(value);
  if (!size) return null;
  return size.replace(SIZE_TOKEN_RE, (whole, amount: string, unit: string) => {
    const key = UNIT_ALIASES.find(([re]) => re.test(unit))?.[1];
    if (!key) return whole;
    const number = locale === "en" ? amount.replace(",", ".") : amount;
    return `${number} ${UNIT_LABELS[key][locale]}`;
  });
}
