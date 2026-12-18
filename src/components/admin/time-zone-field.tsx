"use client";

import { Label } from "@/components/ui/label";
import { useSyncExternalStore } from "react";

/** Common restaurant zones; the saved and the browser's own zone are added. */
const COMMON_ZONES = [
  "Asia/Tbilisi",
  "Asia/Yerevan",
  "Asia/Baku",
  "Europe/Istanbul",
  "Europe/Kyiv",
  "Europe/Moscow",
  "Europe/Athens",
  "Europe/Berlin",
  "Europe/Paris",
  "Europe/Rome",
  "Europe/Madrid",
  "Europe/Amsterdam",
  "Europe/Warsaw",
  "Europe/Prague",
  "Europe/Vienna",
  "Europe/London",
  "Europe/Lisbon",
  "Asia/Dubai",
  "Asia/Tel_Aviv",
  "Asia/Almaty",
  "Asia/Tashkent",
  "Asia/Kolkata",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Australia/Sydney",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "UTC",
];

function noop() {
  return () => {};
}

function browserZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

/** "GMT+4" style offset of a zone right now, or "" if unknown. */
function offsetLabel(zone: string) {
  try {
    const part = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "shortOffset",
    })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName")?.value;
    return part && part !== "GMT" ? part : "GMT+0";
  } catch {
    return "";
  }
}

function zoneLabel(zone: string) {
  const city = zone.split("/").pop()?.replace(/_/g, " ") || zone;
  const offset = offsetLabel(zone);
  return offset ? `${city} (${offset}) — ${zone}` : zone;
}

export function useBrowserTimeZone() {
  // Server snapshot "" so the first client render matches the server HTML.
  return useSyncExternalStore(noop, browserZone, () => "");
}

export function TimeZoneField({
  id,
  label,
  hint,
  detectedHint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  /** Shown when nothing is saved yet and the browser's zone is pre-selected. */
  detectedHint: string;
  /** Saved zone, or null when the restaurant has none yet. */
  value: string | null;
  onChange: (zone: string) => void;
}) {
  const detected = useBrowserTimeZone();
  const effective = value || detected || "Asia/Tbilisi";
  const zones = Array.from(
    new Set([effective, ...(detected ? [detected] : []), ...COMMON_ZONES]),
  );

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        name="timezone"
        value={effective}
        onChange={(event) => onChange(event.target.value)}
        className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
      >
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zoneLabel(zone)}
          </option>
        ))}
      </select>
      <p className="text-muted-foreground text-xs">
        {value ? hint : detectedHint}
      </p>
    </div>
  );
}
