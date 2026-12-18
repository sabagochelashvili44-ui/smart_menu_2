"use client";
import { DishProfitSection } from "@/components/admin/dish-profit-section";
import type { DishProfitReport } from "@/lib/dish-profit";

import { useAdminLocale } from "@/components/admin/admin-locale";
import {
  ChartLegend,
  ColumnChart,
  DonutChart,
  Sparkline,
  type DonutSlice,
} from "@/components/admin/analytics-charts";
import { DemandPeaksSection } from "@/components/admin/demand-peaks-section";
import { IngredientUseSection } from "@/components/admin/ingredient-use-section";
import { MenuReadingSection } from "@/components/admin/menu-reading-section";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  isAnalyticsRangePreset,
  type AnalyticsRangePreset,
} from "@/lib/analytics-range";
import type { SalesDayPoint, SalesDishRow, SalesSummary } from "@/lib/analytics-summary";
import type { AdminCopy } from "@/lib/admin-i18n";
import { categoryLabel, dishLabel, formatGel } from "@/lib/menu-copy";
import type { MenuReadingReport } from "@/lib/menu-reading";
import type { DemandPeaksReport } from "@/lib/guest-demand";
import type { CategoryShare } from "@/lib/overview-ops";
import type { IngredientUseRow } from "@/lib/sold-dishes";
import { cn } from "cn";
import {
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Banknote,
  CalendarDays,
  Clock,
  Eye,
  ReceiptText,
  SearchX,
  ShoppingBag,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type SalesPage = SalesSummary & {
  window: string;
  windowFromYmd: string;
  windowToYmd: string;
  trend?: SalesDayPoint[];
  categorySplit?: CategoryShare[];
  menuReading?: MenuReadingReport;
  ingredientUse?: IngredientUseRow[];
  demandPeaks?: DemandPeaksReport;
  dishProfit?: DishProfitReport | null;
};

const RANGE_PRESETS: AnalyticsRangePreset[] = ["today", "last7", "last30", "month", "custom"];
const DONUT_SLICES = 5;

function rangeQuery(preset: AnalyticsRangePreset, fromYmd: string, toYmd: string) {
  const params = new URLSearchParams();
  params.set("range", preset);
  if (preset === "custom") {
    params.set("from", fromYmd);
    params.set("to", toYmd);
  }
  return params.toString();
}

function useAnalyticsRange() {
  const searchParams = useSearchParams();
  const rangeParam = searchParams.get("range");
  const preset: AnalyticsRangePreset = isAnalyticsRangePreset(rangeParam)
    ? rangeParam
    : "last7";
  return {
    preset,
    fromYmd: searchParams.get("from") ?? "",
    toYmd: searchParams.get("to") ?? "",
  };
}

function presetLabel(preset: AnalyticsRangePreset, t: AdminCopy) {
  if (preset === "today") return t.rangeToday;
  if (preset === "last30") return t.rangeLast30;
  if (preset === "month") return t.rangeMonth;
  if (preset === "custom") return t.rangeCustom;
  return t.rangeLast7;
}

function shortDate(ymd: string) {
  const [, month, day] = ymd.split("-");
  return month && day ? `${day}.${month}` : ymd;
}

function shortGel(value: number) {
  if (value >= 1000) return `₾${(value / 1000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  return `₾${Math.round(value)}`;
}

export function AnalyticsBoard({
  restaurantId,
  initialData = null,
}: {
  restaurantId: string;
  initialData?: SalesPage | null;
}) {
  const { locale, t } = useAdminLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { preset, fromYmd, toYmd } = useAnalyticsRange();
  const [latest, setLatest] = useState<SalesPage | null>(initialData);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [customFrom, setCustomFrom] = useState(preset === "custom" ? fromYmd : "");
  const [customTo, setCustomTo] = useState(preset === "custom" ? toYmd : "");
  const seeded = Boolean(initialData) && preset === "last7" && !fromYmd && !toYmd;
  const skipSeededFetch = useRef(seeded);

  const query = useMemo(
    () => rangeQuery(preset, fromYmd, toYmd),
    [fromYmd, preset, toYmd],
  );
  const [loadedByQuery, setLoadedByQuery] = useState<Record<string, SalesPage>>(() =>
    seeded && initialData ? { [query]: initialData } : {},
  );
  const [loadedQuery, setLoadedQuery] = useState<string | null>(seeded ? query : null);
  const cached = loadedByQuery[query] ?? null;
  const data = cached ?? latest;
  const refreshing = !cached && Boolean(data) && loadedQuery !== query;

  useEffect(() => {
    let cancelled = false;
    if (skipSeededFetch.current) {
      skipSeededFetch.current = false;
      return () => {
        cancelled = true;
      };
    }
    setLoadError(null);
    void (async () => {
      try {
        const res = await fetch(
          `/api/admin/analytics?restaurantId=${restaurantId}&${query}`,
        );
        if (!res.ok) {
          const json = (await res.json()) as { error?: string };
          throw new Error(json.error ?? "Analytics failed");
        }
        const stats = (await res.json()) as SalesPage;
        if (!cancelled) {
          setLatest(stats);
          setLoadedByQuery((prev) => ({ ...prev, [query]: stats }));
          setLoadedQuery(query);
          setLoadError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadedQuery(query);
          setLoadError(
            error instanceof Error ? error.message : t.loadingAnalytics,
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [query, restaurantId, t.loadingAnalytics]);

  function applyRange(next: AnalyticsRangePreset, from = customFrom, to = customTo) {
    const qs = rangeQuery(next, from, to);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  if (loadError && !data) {
    return <p className="text-destructive text-sm">{loadError}</p>;
  }

  if (!data) {
    return <p className="text-muted-foreground text-sm">{t.loadingAnalytics}</p>;
  }

  const deltaLabel = preset === "month" ? t.vsPreviousMonth : t.vsPreviousPeriod;
  const trend = data.trend ?? [];
  const revenueSeries = trend.map((day) => day.revenue);
  const orderSeries = trend.map((day) => day.orders);
  const checkSeries = trend.map((day) => (day.orders ? day.revenue / day.orders : 0));

  const peakHourRow = data.demandPeaks?.peakHours.find((row) => row.isPeak);
  const offMenuAsks = (data.demandPeaks?.offMenu ?? []).reduce((sum, row) => sum + row.count, 0);

  return (
    <div className="dk-analytics space-y-5">
      <div className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-[10px] p-2 shadow-[0_1px_20px_0_rgba(45,0,0,0.07)]">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t.analytics}>
          {RANGE_PRESETS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={preset === option}
              onClick={() => {
                if (option === "custom") {
                  applyRange(
                    "custom",
                    customFrom || data.windowFromYmd || "",
                    customTo || data.windowToYmd || "",
                  );
                  return;
                }
                applyRange(option);
              }}
              className={cn(
                "h-9 rounded-md px-3.5 text-sm font-medium transition-colors",
                preset === option
                  ? "bg-accent text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {presetLabel(option, t)}
            </button>
          ))}
        </div>
        <p className="text-muted-foreground flex items-center gap-1.5 px-2 text-xs tabular-nums">
          <CalendarDays className="size-3.5" aria-hidden />
          {data.windowFromYmd && data.windowToYmd
            ? `${data.windowFromYmd} → ${data.windowToYmd}`
            : presetLabel(preset, t)}
          {refreshing ? (
            <span className="bg-primary ml-1 inline-block size-1.5 animate-pulse rounded-full" aria-hidden />
          ) : null}
        </p>
        {preset === "custom" ? (
          <div className="flex w-full flex-wrap items-end gap-2 px-1 pb-1">
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">{t.rangeStart}</span>
              <Input
                type="date"
                value={customFrom}
                onChange={(event) => setCustomFrom(event.target.value)}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">{t.rangeEnd}</span>
              <Input
                type="date"
                value={customTo}
                onChange={(event) => setCustomTo(event.target.value)}
              />
            </label>
            <Button
              type="button"
              size="sm"
              disabled={!customFrom || !customTo}
              onClick={() => applyRange("custom", customFrom, customTo)}
            >
              {t.rangeCustom}
            </Button>
          </div>
        ) : null}
      </div>

      {loadError ? <p className="text-destructive text-sm">{loadError}</p> : null}

      <div className={cn("space-y-6 transition-opacity", refreshing && "opacity-60")}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            solid
            icon={Banknote}
            title={t.confirmedRevenue}
            value={formatGel(data.revenue)}
            delta={data.revenueChange}
            deltaLabel={deltaLabel}
            hint={`${t.revenueWithoutFee}: ${formatGel(data.revenueDishes)} (${formatDelta(data.revenueDishesChange)})`}
            series={revenueSeries}
          />
          <Kpi
            icon={ShoppingBag}
            title={t.confirmedOrders}
            value={String(data.orderCount)}
            delta={data.orderCountChange}
            deltaLabel={deltaLabel}
            series={orderSeries}
          />
          <Kpi
            icon={ReceiptText}
            title={t.salesAverageCheck}
            value={data.averageCheck === null ? "—" : formatGel(data.averageCheck)}
            delta={data.averageCheckChange}
            deltaLabel={deltaLabel}
            series={checkSeries}
          />
          <Kpi
            icon={Timer}
            title={t.waitUntilConfirm}
            value={
              data.averageWaitMinutes === null
                ? "—"
                : `${data.averageWaitMinutes} ${t.minutesShort}`
            }
            delta={data.averageWaitChange}
            deltaLabel={deltaLabel}
            invert
          />
        </div>

        <Card className="py-0">
          <div className="grid grid-cols-2 divide-y divide-(--border) sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <StatTile
              icon={Eye}
              value={data.menuReading?.ready ? String(data.menuReading.sessionCount) : "—"}
              label={t.stripSessions}
            />
            <StatTile
              icon={Clock}
              value={peakHourRow ? peakHourRow.label.split("–")[0] : "—"}
              label={t.stripPeakHour}
            />
            <StatTile icon={SearchX} value={String(offMenuAsks)} label={t.stripOffMenu} />
            <StatTile
              icon={Archive}
              value={data.orderCount === 0 ? "—" : String(data.rareDishes.length)}
              label={t.stripRare}
            />
          </div>
        </Card>

        <DashboardSection title={t.analyticsSales}>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <RevenueTrendCard trend={trend} t={t} />
            <CategoryCard
              split={data.categorySplit ?? []}
              total={data.revenueDishes}
              locale={locale}
              t={t}
            />
          </div>
          <div className="grid gap-3 lg:grid-cols-5">
            <DishTable
              className="lg:col-span-3"
              rows={data.popularDishes}
              total={data.revenueDishes}
              locale={locale}
              t={t}
            />
            <RareDishList
              className="lg:col-span-2"
              title={t.rareDishes}
              rows={data.orderCount === 0 ? [] : data.rareDishes}
              empty={data.orderCount === 0 ? t.noConfirmedInRange : t.rareDishesEmpty}
              locale={locale}
              pieces={t.pieces}
            />
          </div>
        </DashboardSection>

        <DashboardSection title={t.analyticsDemand}>
          <DemandPeaksSection report={data.demandPeaks} />
        </DashboardSection>

        <DashboardSection title={t.analyticsGuests}>
          <MenuReadingSection report={data.menuReading} />
        </DashboardSection>

        {data.dishProfit ? (
          <DashboardSection title={t.analyticsProfit}>
            <DishProfitSection report={data.dishProfit} />
          </DashboardSection>
        ) : null}

        <DashboardSection title={t.analyticsStock}>
          <IngredientUseSection rows={data.ingredientUse} />
        </DashboardSection>
      </div>
    </div>
  );
}

function DashboardSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-primary text-[11px] font-semibold tracking-[0.12em] uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

function formatDelta(delta: number) {
  const arrow = delta > 0 ? "↑" : delta < 0 ? "↓" : "→";
  return `${arrow} ${Math.abs(delta)}%`;
}

function Kpi({
  icon: Icon,
  title,
  value,
  delta,
  deltaLabel,
  hint,
  series,
  invert = false,
  solid = false,
}: {
  icon: LucideIcon;
  title: string;
  value: string;
  delta?: number | null;
  deltaLabel?: string;
  hint?: string;
  series?: number[];
  invert?: boolean;
  solid?: boolean;
}) {
  const hasDelta = typeof delta === "number";
  const rising = hasDelta && delta > 0;
  const falling = hasDelta && delta < 0;
  const positive = invert ? falling : rising;
  const negative = invert ? rising : falling;
  const toneClass = positive
    ? "text-(--dk-success)"
    : negative
      ? "text-destructive"
      : "text-muted-foreground";
  const Arrow = rising ? ArrowUp : falling ? ArrowDown : ArrowRight;

  return (
    <Card className={cn("gap-0 pb-0", solid && "dk-solid")}>
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium leading-snug">{title}</p>
          <span className="bg-accent text-primary flex size-9 shrink-0 items-center justify-center rounded-full">
            <Icon className="size-4" aria-hidden />
          </span>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {hasDelta ? <Arrow className={cn("size-5 shrink-0", toneClass)} aria-hidden /> : null}
            <p className="truncate text-[1.7rem] leading-none font-medium tabular-nums">{value}</p>
          </div>
          {hasDelta ? (
            <p className={cn("shrink-0 text-sm font-medium tabular-nums", toneClass)}>
              {Math.abs(delta)}%
            </p>
          ) : null}
        </div>
        {deltaLabel && hasDelta ? (
          <p className="text-muted-foreground text-xs">{deltaLabel}</p>
        ) : null}
        {hint ? (
          <p className="text-muted-foreground text-xs leading-relaxed">{hint}</p>
        ) : null}
      </CardContent>
      {series ? (
        <Sparkline values={series} className="text-primary mt-2 h-12" />
      ) : (
        <div className="h-4" aria-hidden />
      )}
    </Card>
  );
}

function StatTile({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <div className="flex items-center gap-4 px-5 py-5">
      <Icon className="text-primary size-7 shrink-0" strokeWidth={1.6} aria-hidden />
      <div className="min-w-0">
        <p className="text-lg font-medium tabular-nums">{value}</p>
        <p className="text-muted-foreground truncate text-[11px] tracking-wide uppercase">{label}</p>
      </div>
    </div>
  );
}

function RevenueTrendCard({ trend, t }: { trend: SalesDayPoint[]; t: AdminCopy }) {
  const hasSales = trend.some((day) => day.revenue > 0);
  const best = hasSales
    ? trend.reduce((top, day) => (day.revenue > top.revenue ? day : top), trend[0])
    : null;
  const total = trend.reduce((sum, day) => sum + day.revenue, 0);
  const average = trend.length ? total / trend.length : 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.revenueTrend}</CardTitle>
        <p className="text-muted-foreground text-xs">{t.revenueTrendHint}</p>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-3 text-center">
          <TrendFigure value={formatGel(total)} label={t.trendTotal} />
          <TrendFigure value={formatGel(average)} label={t.trendAverage} />
          <TrendFigure
            value={best ? formatGel(best.revenue) : "—"}
            label={best ? `${t.trendBest} · ${shortDate(best.ymd)}` : t.trendBest}
          />
        </div>
        {!hasSales ? (
          <p className="text-muted-foreground flex h-48 items-center justify-center text-sm">
            {t.noConfirmedInRange}
          </p>
        ) : (
          <div className="space-y-3">
            <ColumnChart
              heightClass="h-60"
              formatAxis={shortGel}
              labelEvery={Math.max(1, Math.ceil(trend.length / 8))}
              line={{ values: trend.map((day) => day.orders), color: "var(--chart-2)" }}
              data={trend.map((day) => ({
                key: day.ymd,
                label: shortDate(day.ymd),
                value: day.revenue,
                highlight: day.ymd === best?.ymd,
                tooltip: `${shortDate(day.ymd)} · ${formatGel(day.revenue)} · ${day.orders} ${t.orderUnit}`,
              }))}
            />
            <ChartLegend
              items={[
                { label: t.colRevenue, color: "var(--primary)" },
                { label: t.trendOrders, color: "var(--chart-2)" },
              ]}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TrendFigure({ value, label }: { value: string; label: string }) {
  return (
    <div className="space-y-1 px-1">
      <p className="text-base font-medium tabular-nums">{value}</p>
      <p className="text-muted-foreground truncate text-xs">{label}</p>
    </div>
  );
}

function CategoryCard({
  split,
  total,
  locale,
  t,
}: {
  split: CategoryShare[];
  total: number;
  locale: "ka" | "en" | "ru";
  t: AdminCopy;
}) {
  const name = (category: string) =>
    !category || category === "__other__" ? t.otherCategory : categoryLabel(category, locale);
  const head: DonutSlice[] = split.slice(0, DONUT_SLICES).map((row) => ({
    key: row.category || "__other__",
    label: name(row.category),
    value: row.revenue,
    percent: row.percent,
  }));
  const tail = split.slice(DONUT_SLICES);
  const slices = tail.length
    ? [
        ...head,
        {
          key: "__rest__",
          label: t.otherCategory,
          value: tail.reduce((sum, row) => sum + row.revenue, 0),
          percent: Number(tail.reduce((sum, row) => sum + row.percent, 0).toFixed(1)),
          muted: true,
        },
      ]
    : head;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.categoryRevenue}</CardTitle>
      </CardHeader>
      <CardContent>
        {slices.length === 0 ? (
          <p className="text-muted-foreground flex h-48 items-center justify-center text-sm">
            {t.noConfirmedInRange}
          </p>
        ) : (
          <DonutChart
            slices={slices}
            centerLabel={t.dishesRevenue}
            centerValue={formatGel(total)}
            formatValue={formatGel}
          />
        )}
      </CardContent>
    </Card>
  );
}

function MiniBar({ percent, color = "var(--primary)" }: { percent: number; color?: string }) {
  return (
    <div className="bg-muted mt-1.5 h-1 w-full max-w-24 overflow-hidden rounded-full" aria-hidden>
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.max(0, Math.min(100, percent))}%`, background: color }}
      />
    </div>
  );
}

function DishTable({
  className,
  rows,
  total,
  locale,
  t,
}: {
  className?: string;
  rows: SalesDishRow[];
  total: number;
  locale: "ka" | "en" | "ru";
  t: AdminCopy;
}) {
  const maxQty = Math.max(1, ...rows.map((row) => row.quantity));
  const maxRevenue = Math.max(1, ...rows.map((row) => row.revenue));
  return (
    <Card className={cn("pb-0", className)}>
      <CardHeader>
        <CardTitle>{t.popularDishes}</CardTitle>
      </CardHeader>
      {rows.length === 0 ? (
        <CardContent className="pb-4">
          <p className="text-muted-foreground text-sm">{t.noConfirmedInRange}</p>
        </CardContent>
      ) : (
        <div className="-mt-(--card-spacing) overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-muted/70 text-muted-foreground text-left text-[11px] tracking-wide uppercase">
              <tr>
                <th className="w-10 py-3 pl-4 font-semibold">#</th>
                <th className="py-3 pr-3 font-semibold">{t.colDish}</th>
                <th className="py-3 pr-3 font-semibold">{t.colQty}</th>
                <th className="py-3 pr-3 font-semibold">{t.colRevenue}</th>
                <th className="py-3 pr-4 text-right font-semibold">{t.colShare}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border)">
              {rows.map((row, index) => (
                <tr key={row.id}>
                  <td className="text-muted-foreground py-3 pl-4 tabular-nums">{index + 1}</td>
                  <td className="max-w-56 truncate py-3 pr-3 font-medium">
                    {dishLabel(row.name, locale)}
                  </td>
                  <td className="py-3 pr-3 tabular-nums">
                    {row.quantity} {t.pieces}
                    <MiniBar percent={(row.quantity / maxQty) * 100} />
                  </td>
                  <td className="py-3 pr-3 tabular-nums">
                    {formatGel(row.revenue)}
                    <MiniBar percent={(row.revenue / maxRevenue) * 100} color="var(--chart-2)" />
                  </td>
                  <td className="text-muted-foreground py-3 pr-4 text-right tabular-nums">
                    {total > 0 ? `${((row.revenue / total) * 100).toFixed(1)}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function RareDishList({
  className,
  title,
  rows,
  empty,
  locale,
  pieces,
}: {
  className?: string;
  title: string;
  rows: SalesDishRow[];
  empty: string;
  locale: "ka" | "en" | "ru";
  pieces: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="grid-cols-[1fr_auto] items-center">
        <CardTitle>{title}</CardTitle>
        {rows.length ? (
          <span className="bg-accent text-primary rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums">
            {rows.length}
          </span>
        ) : null}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{empty}</p>
        ) : (
          <ul className="-mt-1 max-h-96 divide-y divide-(--border) overflow-y-auto pr-1">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0 truncate">{dishLabel(row.name, locale)}</span>
                <span
                  className={cn(
                    "shrink-0 text-xs font-medium tabular-nums",
                    row.quantity === 0 ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {row.quantity} {pieces}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

