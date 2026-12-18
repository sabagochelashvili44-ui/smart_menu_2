import {
  calendarDateInZone,
  DEFAULT_RESTAURANT_TZ,
  resolveTimeZone,
  shiftYmd,
  tbilisiDayEnd,
  tbilisiDayStart,
  zonedDateTime,
  zonedParts,
} from "@/lib/restaurant-day";

export type RestaurantHours = {
  hours_enabled?: boolean | null;
  hours_open?: string | null;
  hours_close?: string | null;
  /** IANA zone of the restaurant; Tbilisi when unset. */
  timezone?: string | null;
};

const TIME_RE = /^(\d{1,2}):(\d{2})$/;

export function parseHourClock(value: string | null | undefined) {
  const match = String(value ?? "").trim().match(TIME_RE);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatHourClock(value: string | null | undefined) {
  const minutes = parseHourClock(value);
  if (minutes == null) return "";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function tbilisiMinutesNow(now = new Date(), timeZone = DEFAULT_RESTAURANT_TZ) {
  const p = zonedParts(now, timeZone);
  return p.hour * 60 + p.minute;
}

export function isRestaurantOpen(hours: RestaurantHours | null | undefined, now = new Date()) {
  if (!hours?.hours_enabled) return true;
  const open = parseHourClock(hours.hours_open);
  const close = parseHourClock(hours.hours_close);
  if (open == null || close == null || open === close) return true;
  const current = tbilisiMinutesNow(now, resolveTimeZone(hours.timezone));
  if (open < close) return current >= open && current < close;
  return current >= open || current < close;
}

export function restaurantHoursLabel(hours: RestaurantHours | null | undefined) {
  if (!hours?.hours_enabled) return "";
  const open = formatHourClock(hours.hours_open);
  const close = formatHourClock(hours.hours_close);
  if (!open || !close) return "";
  return `${open}–${close}`;
}

export function tbilisiDateAtMinutes(
  ymd: string,
  minutes: number,
  timeZone = DEFAULT_RESTAURANT_TZ,
) {
  return zonedDateTime(ymd, minutes, timeZone);
}

/** Today's service window: opening clock through closing clock (restaurant zone). */
export function operatingWindow(
  hours: RestaurantHours | null | undefined,
  now = new Date(),
) {
  const tz = resolveTimeZone(hours?.timezone);
  const open = parseHourClock(hours?.hours_open);
  const close = parseHourClock(hours?.hours_close);
  if (!hours?.hours_enabled || open == null || close == null || open === close) {
    return { from: tbilisiDayStart(now, tz), to: tbilisiDayEnd(now, tz) };
  }

  const ymd = calendarDateInZone(now, tz);
  const current = tbilisiMinutesNow(now, tz);
  const at = (day: string, minutes: number) => tbilisiDateAtMinutes(day, minutes, tz);

  if (open < close) {
    return { from: at(ymd, open), to: at(ymd, close) };
  }
  if (current >= open) {
    return { from: at(ymd, open), to: at(shiftYmd(ymd, 1), close) };
  }
  if (current < close) {
    return { from: at(shiftYmd(ymd, -1), open), to: at(ymd, close) };
  }
  return { from: at(ymd, open), to: at(shiftYmd(ymd, 1), close) };
}
