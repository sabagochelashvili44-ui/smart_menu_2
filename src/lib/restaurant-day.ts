/**
 * Restaurant floor clock. Each restaurant can set its own IANA time zone
 * (restaurants.timezone); until it does, Georgia (UTC+4, no daylight saving)
 * is the default. All helpers take an optional `timeZone` so callers that know
 * the restaurant pass it, and older call sites keep the Tbilisi default.
 */
export const DEFAULT_RESTAURANT_TZ = "Asia/Tbilisi";
/** @deprecated use DEFAULT_RESTAURANT_TZ or the restaurant's own zone. */
export const RESTAURANT_TZ = DEFAULT_RESTAURANT_TZ;

const validZones = new Map<string, boolean>();

export function isValidTimeZone(value: string | null | undefined): value is string {
  const zone = value?.trim();
  if (!zone) return false;
  const known = validZones.get(zone);
  if (known !== undefined) return known;
  let ok = false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(0);
    ok = true;
  } catch {
    ok = false;
  }
  validZones.set(zone, ok);
  return ok;
}

/** The restaurant's zone when valid, otherwise the Tbilisi default. */
export function resolveTimeZone(value: string | null | undefined) {
  return isValidTimeZone(value) ? value.trim() : DEFAULT_RESTAURANT_TZ;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string) {
  let fmt = partsFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, fmt);
  }
  return fmt;
}

/** Wall-clock fields of `date` in `timeZone`. */
export function zonedParts(date: Date, timeZone = DEFAULT_RESTAURANT_TZ) {
  const parts = partsFormatter(resolveTimeZone(timeZone)).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
}

/** Offset of `timeZone` from UTC at `date`, in milliseconds (east is positive). */
function offsetMs(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * The instant at which the clock in `timeZone` shows `ymd` + `minutes` past
 * midnight (+ `ms`). Handles daylight-saving shifts.
 */
export function zonedDateTime(
  ymd: string,
  minutes: number,
  timeZone = DEFAULT_RESTAURANT_TZ,
  ms = 0,
) {
  const zone = resolveTimeZone(timeZone);
  const [y, m, d] = ymd.split("-").map(Number);
  const wall = Date.UTC(y, (m || 1) - 1, d || 1, 0, minutes, 0, ms);
  let guess = wall - offsetMs(new Date(wall), zone);
  const corrected = wall - offsetMs(new Date(guess), zone);
  if (corrected !== guess) guess = corrected;
  return new Date(guess);
}

export function calendarDateInZone(now = new Date(), timeZone = DEFAULT_RESTAURANT_TZ) {
  const p = zonedParts(now, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Calendar day `days` after `ymd` (negative for before). */
export function shiftYmd(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days, 12));
  return date.toISOString().slice(0, 10);
}

export function startOfYmd(ymd: string, timeZone = DEFAULT_RESTAURANT_TZ) {
  return zonedDateTime(ymd, 0, timeZone);
}

export function endOfYmd(ymd: string, timeZone = DEFAULT_RESTAURANT_TZ) {
  return new Date(zonedDateTime(shiftYmd(ymd, 1), 0, timeZone).getTime() - 1);
}

/** Hour of day (0–23) of an ISO timestamp in the restaurant's zone. */
export function hourInZone(iso: string | Date, timeZone = DEFAULT_RESTAURANT_TZ) {
  return zonedParts(typeof iso === "string" ? new Date(iso) : iso, timeZone).hour;
}

/** Monday-first weekday index (0 = Monday) of a timestamp in the zone. */
export function weekdayInZone(iso: string | Date, timeZone = DEFAULT_RESTAURANT_TZ) {
  const ymd = calendarDateInZone(typeof iso === "string" ? new Date(iso) : iso, timeZone);
  const [y, m, d] = ymd.split("-").map(Number);
  const sunday0 = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (sunday0 + 6) % 7;
}

export function calendarDateInTbilisi(now = new Date(), timeZone = DEFAULT_RESTAURANT_TZ) {
  return calendarDateInZone(now, timeZone);
}

export function tbilisiDayStart(now = new Date(), timeZone = DEFAULT_RESTAURANT_TZ) {
  return startOfYmd(calendarDateInZone(now, timeZone), timeZone);
}

export function tbilisiDayEnd(now = new Date(), timeZone = DEFAULT_RESTAURANT_TZ) {
  return endOfYmd(calendarDateInZone(now, timeZone), timeZone);
}

/** Inclusive window of `days` calendar days ending today (restaurant zone). */
export function tbilisiTrailingRange(
  days: number,
  now = new Date(),
  timeZone = DEFAULT_RESTAURANT_TZ,
) {
  const today = calendarDateInZone(now, timeZone);
  return {
    from: startOfYmd(shiftYmd(today, -(days - 1)), timeZone),
    to: endOfYmd(today, timeZone),
  };
}

export function rollingWindowDays(days: number, now = new Date()) {
  return {
    from: new Date(now.getTime() - days * 86_400_000),
    to: now,
  };
}

export function isTimestampInRange(
  iso: string | null | undefined,
  from: Date,
  to: Date,
) {
  if (!iso) return false;
  const time = new Date(iso).getTime();
  return time >= from.getTime() && time <= to.getTime();
}
