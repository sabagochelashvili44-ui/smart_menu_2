import {
  calendarDateInZone,
  DEFAULT_RESTAURANT_TZ,
  endOfYmd,
  startOfYmd,
  tbilisiDayEnd,
  tbilisiDayStart,
  tbilisiTrailingRange,
} from "@/lib/restaurant-day";

export const ANALYTICS_RANGE_PRESETS = [
  "today",
  "last7",
  "last30",
  "month",
  "custom",
] as const;

export type AnalyticsRangePreset = (typeof ANALYTICS_RANGE_PRESETS)[number];

export function isAnalyticsRangePreset(
  value: string | null | undefined,
): value is AnalyticsRangePreset {
  return ANALYTICS_RANGE_PRESETS.includes(value as AnalyticsRangePreset);
}

export function ymdInTbilisi(date: Date, timeZone = DEFAULT_RESTAURANT_TZ) {
  return calendarDateInZone(date, timeZone);
}

export function tbilisiStartOfYmd(ymd: string, timeZone = DEFAULT_RESTAURANT_TZ) {
  return startOfYmd(ymd, timeZone);
}

export function tbilisiEndOfYmd(ymd: string, timeZone = DEFAULT_RESTAURANT_TZ) {
  return endOfYmd(ymd, timeZone);
}

export function tbilisiMonthStart(now = new Date(), timeZone = DEFAULT_RESTAURANT_TZ) {
  const ymd = calendarDateInZone(now, timeZone);
  return startOfYmd(`${ymd.slice(0, 7)}-01`, timeZone);
}

export function parseYmd(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T12:00:00Z`);
  return Number.isFinite(time) ? value : null;
}

export function precedingEqualRange(from: Date, to: Date) {
  const lengthMs = Math.max(1, to.getTime() - from.getTime());
  const prevTo = new Date(from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - lengthMs);
  return { from: prevFrom, to: prevTo };
}

export function tbilisiPreviousCalendarMonth(
  monthStart: Date,
  timeZone = DEFAULT_RESTAURANT_TZ,
) {
  const prevEnd = new Date(monthStart.getTime() - 1);
  const prevYmd = calendarDateInZone(prevEnd, timeZone);
  return {
    from: startOfYmd(`${prevYmd.slice(0, 7)}-01`, timeZone),
    to: endOfYmd(prevYmd, timeZone),
  };
}

export function comparisonRange(
  window: {
    preset: AnalyticsRangePreset;
    from: Date;
    to: Date;
  },
  timeZone = DEFAULT_RESTAURANT_TZ,
) {
  if (window.preset === "month") {
    return tbilisiPreviousCalendarMonth(window.from, timeZone);
  }
  return precedingEqualRange(window.from, window.to);
}

export function percentChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function pack(preset: AnalyticsRangePreset, from: Date, to: Date, timeZone: string) {
  const days = Math.max(
    1,
    Math.round((to.getTime() - from.getTime()) / 86_400_000),
  );
  return {
    preset,
    from,
    to,
    fromYmd: calendarDateInZone(from, timeZone),
    toYmd: calendarDateInZone(to, timeZone),
    days,
    timeZone,
  };
}

export function resolveAnalyticsWindow(input: {
  range?: string | null;
  from?: string | null;
  to?: string | null;
  now?: Date;
  timeZone?: string;
}) {
  const now = input.now ?? new Date();
  const tz = input.timeZone ?? DEFAULT_RESTAURANT_TZ;
  const preset = isAnalyticsRangePreset(input.range) ? input.range : "last7";

  if (preset === "today") {
    return pack("today", tbilisiDayStart(now, tz), tbilisiDayEnd(now, tz), tz);
  }
  if (preset === "last30") {
    const { from, to } = tbilisiTrailingRange(30, now, tz);
    return pack("last30", from, to, tz);
  }
  if (preset === "month") {
    return pack("month", tbilisiMonthStart(now, tz), tbilisiDayEnd(now, tz), tz);
  }
  if (preset === "custom") {
    const fallback = tbilisiTrailingRange(7, now, tz);
    let fromYmd = parseYmd(input.from) ?? calendarDateInZone(fallback.from, tz);
    let toYmd = parseYmd(input.to) ?? calendarDateInZone(now, tz);
    if (fromYmd > toYmd) {
      const swap = fromYmd;
      fromYmd = toYmd;
      toYmd = swap;
    }
    return pack("custom", startOfYmd(fromYmd, tz), endOfYmd(toYmd, tz), tz);
  }

  const { from, to } = tbilisiTrailingRange(7, now, tz);
  return pack("last7", from, to, tz);
}
