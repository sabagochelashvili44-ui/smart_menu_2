"use client";

import { useAdminLocale } from "@/components/admin/admin-locale";
import { ColumnChart } from "@/components/admin/analytics-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DemandPeaksReport, WeekdayKey } from "@/lib/guest-demand";
import type { AdminCopy } from "@/lib/admin-i18n";
import { dishLabel } from "@/lib/menu-copy";

function weekdayLabel(key: WeekdayKey, t: AdminCopy) {
  if (key === "mon") return t.weekdayMon;
  if (key === "tue") return t.weekdayTue;
  if (key === "wed") return t.weekdayWed;
  if (key === "thu") return t.weekdayThu;
  if (key === "fri") return t.weekdayFri;
  if (key === "sat") return t.weekdaySat;
  return t.weekdaySun;
}

export function DemandPeaksSection({
  report,
}: {
  report: DemandPeaksReport | null | undefined;
}) {
  const { locale, t } = useAdminLocale();
  const data = report ?? {
    offMenu: [],
    peakHours: [],
    peakDays: [],
    peakDemand: [],
  };
  const byHour = new Map(data.peakHours.map((row) => [row.hour, row]));
  const peakDayOrders = Math.max(0, ...data.peakDays.map((row) => row.orders));
  const maxOffMenu = Math.max(1, ...data.offMenu.map((row) => row.count));

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>{t.peakHoursRange}</CardTitle>
            <p className="text-muted-foreground text-xs leading-relaxed">
              {t.peakHoursHint}
            </p>
          </CardHeader>
          <CardContent>
            {data.peakHours.length === 0 ? (
              <p className="text-muted-foreground flex h-40 items-center justify-center text-sm">
                {t.peakHoursEmpty}
              </p>
            ) : (
              <ColumnChart
                heightClass="h-44"
                showValues
                labelEvery={3}
                data={Array.from({ length: 24 }, (_, hour) => {
                  const row = byHour.get(hour);
                  const orders = row?.orders ?? 0;
                  const label = String(hour).padStart(2, "0");
                  return {
                    key: String(hour),
                    label,
                    value: orders,
                    highlight: row?.isPeak,
                    tooltip: `${row?.label ?? `${label}:00`} · ${orders} ${t.orderUnit}${row?.isPeak ? ` · ${t.peakHour}` : ""}`,
                  };
                })}
              />
            )}
          </CardContent>
        </Card>

        <Card className="dk-solid lg:col-span-2">
          <CardHeader>
            <CardTitle>{t.peakDays}</CardTitle>
          </CardHeader>
          <CardContent>
            {peakDayOrders === 0 ? (
              <p className="text-muted-foreground flex h-40 items-center justify-center text-sm">
                {t.peakDaysEmpty}
              </p>
            ) : (
              <ColumnChart
                heightClass="h-44"
                showValues
                data={data.peakDays.map((row) => ({
                  key: row.key,
                  label: weekdayLabel(row.key, t).slice(0, 3),
                  value: row.orders,
                  highlight: row.isPeak,
                  tooltip: `${weekdayLabel(row.key, t)} · ${row.orders} ${t.orderUnit}${row.isPeak ? ` · ${t.peakHour}` : ""}`,
                }))}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.peakDemand}</CardTitle>
            <p className="text-muted-foreground text-xs leading-relaxed">
              {t.peakDemandHint}
            </p>
          </CardHeader>
          <CardContent>
            {data.peakDemand.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t.peakDemandEmpty}</p>
            ) : (
              <ul className="divide-secondary/20 divide-y">
                {data.peakDemand.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-3 py-1.5 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {dishLabel(row.name, locale)}
                    </span>
                    <span className="flex shrink-0 gap-1 text-xs tabular-nums">
                      {row.sold > 0 ? (
                        <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5">
                          {row.sold} {t.pieces}
                        </span>
                      ) : null}
                      {row.interest > 0 ? (
                        <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5">
                          {row.interest} {t.offMenuRequests}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.offMenuDemand}</CardTitle>
            <p className="text-muted-foreground text-xs leading-relaxed">
              {t.offMenuDemandHint}
            </p>
          </CardHeader>
          <CardContent>
            {data.offMenu.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t.offMenuDemandEmpty}</p>
            ) : (
              <ul className="space-y-2.5">
                {data.offMenu.map((row) => (
                  <li key={row.key} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate">{row.name}</span>
                      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {row.count} {t.offMenuRequests}
                      </span>
                    </div>
                    <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(row.count / maxOffMenu) * 100}%`,
                          background: "var(--chart-4)",
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
