/**
 * Coerce Gemini/CSV values into a single clean string and collapse
 * accidental repetitions (e.g. the same sentence pasted dozens of times).
 */
export function coerceMenuText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((part) => coerceMenuText(part))
      .map((part) => part.trim())
      .filter(Boolean);
    return collapseRepeatedText(parts.join(" ").trim());
  }
  if (typeof value === "object") {
    // Avoid "[object Object]" / accidental JSON dumps in description.
    const record = value as Record<string, unknown>;
    if (typeof record.text === "string") return coerceMenuText(record.text);
    if (typeof record.value === "string") return coerceMenuText(record.value);
    return "";
  }
  return collapseRepeatedText(String(value));
}

function normalizeSpaces(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

/** If `text` is an exact N× repeat of a shorter unit, return that unit. */
function collapseExactRepeat(text: string): string | null {
  const t = text.trim();
  if (t.length < 8) return null;
  const maxUnit = Math.floor(t.length / 2);
  for (let len = 1; len <= maxUnit; len += 1) {
    if (t.length % len !== 0) continue;
    const unit = t.slice(0, len);
    if (!unit.trim()) continue;
    const times = t.length / len;
    if (times < 2) continue;
    if (unit.repeat(times) === t) return unit.trim();
  }
  return null;
}

/** Collapse consecutive duplicate lines / sentences. */
function collapseConsecutivePhrases(text: string): string {
  const chunks = text
    .split(/\n+|•|\u2022|(?<=[.!?…])\s+/)
    .map((part) => normalizeSpaces(part))
    .filter(Boolean);

  if (chunks.length <= 1) return normalizeSpaces(text);

  const uniqueRuns: string[] = [];
  for (const chunk of chunks) {
    const prev = uniqueRuns[uniqueRuns.length - 1];
    if (prev && prev.toLocaleLowerCase("ka") === chunk.toLocaleLowerCase("ka")) {
      continue;
    }
    uniqueRuns.push(chunk);
  }

  // Same phrase repeated with separators → keep one.
  if (
    uniqueRuns.length >= 1 &&
    chunks.length >= 3 &&
    uniqueRuns.length === 1
  ) {
    return uniqueRuns[0];
  }

  // If >60% of chunks are identical to the mode, and mode appears ≥3 times, keep mode once + other unique bits once.
  const counts = new Map<string, number>();
  for (const chunk of chunks) {
    const key = chunk.toLocaleLowerCase("ka");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let modeKey = "";
  let modeCount = 0;
  for (const [key, count] of counts) {
    if (count > modeCount) {
      modeKey = key;
      modeCount = count;
    }
  }
  if (modeCount >= 3 && modeCount / chunks.length >= 0.5) {
    const modeText =
      chunks.find((c) => c.toLocaleLowerCase("ka") === modeKey) ?? uniqueRuns[0];
    const others = uniqueRuns.filter(
      (c) => c.toLocaleLowerCase("ka") !== modeKey,
    );
    return [modeText, ...others].join(" ").trim();
  }

  return uniqueRuns.join(" ").trim();
}

function collapseRegexRepeat(text: string): string | null {
  const spaced = text.match(/^(.{4,}?)(?:\s+\1){2,}$/u);
  if (spaced?.[1]) return spaced[1].trim();
  const glued = text.match(/^(.{4,}?)(?:\1){2,}$/u);
  if (glued?.[1]) return glued[1].trim();
  return null;
}

export function collapseRepeatedText(raw: string): string {
  let text = normalizeSpaces(String(raw ?? ""));
  if (!text) return "";

  const viaRegex = collapseRegexRepeat(text);
  if (viaRegex) text = viaRegex;

  const spacedExact = collapseExactRepeat(text);
  if (spacedExact) text = spacedExact;

  const compact = text.replace(/\s+/g, "");
  const exact = collapseExactRepeat(compact);
  if (exact && exact.length >= 4 && compact === exact.repeat(compact.length / exact.length)) {
    // Restore a readable form from the original unit if possible.
    text = collapseRegexRepeat(text) ?? exact;
  }

  text = collapseConsecutivePhrases(text);

  // Hard cap — real menu descriptions are short.
  if (text.length > 600) {
    text = `${text.slice(0, 597).trim()}…`;
  }
  return text;
}

export function sanitizeStagedDescription(value: unknown): string {
  return coerceMenuText(value);
}

export function sanitizeStagedField(value: unknown): string {
  return coerceMenuText(value);
}

/** Pull the first numeric amount from cells like "$12.50", "450 kcal", "12,5 ₾". */
export function extractNumericString(value: unknown): string {
  const raw = sanitizeStagedField(value);
  if (!raw) return "";
  const match = raw.replace(/,/g, ".").match(/-?\d+(?:\.\d+)?/);
  return match ? match[0] : "";
}

const LATIN_LETTER = /[A-Za-z]/;
const GEORGIAN_LETTER = /\p{Script=Georgian}/u;

export function looksLatinName(value: string) {
  const text = value.trim();
  if (!text) return false;
  if (GEORGIAN_LETTER.test(text)) return false;
  return LATIN_LETTER.test(text);
}

export function looksLikeSectionHeader(name: string, hasPrice: boolean) {
  const text = name.trim();
  if (!text || hasPrice) return false;
  if (text.length > 48) return false;
  if (/[.!?]/.test(text)) return false;
  return true;
}
