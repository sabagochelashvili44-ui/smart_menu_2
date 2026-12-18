"use client";

import { useAdminLocale } from "@/components/admin/admin-locale";
import { Button } from "@/components/ui/button";
import { formatGel } from "@/lib/menu-copy";
import type { RestaurantFeatureKey } from "@/lib/restaurant-features";
import type { ControlRow, ControlWarning } from "@/lib/super-admin-control";

const USD_TO_GEL = 2.7;
/** Network-wide fallback when a restaurant has no answers this month yet. */
const DEFAULT_TOKENS_PER_ANSWER = 11_000;

type T = ReturnType<typeof useAdminLocale>["t"];

const FEATURE_LABEL: Record<RestaurantFeatureKey, (t: T) => string> = {
  telegram_alerts: (t) => t.featTelegram,
  review_alerts: (t) => t.featReviewAlerts,
  split_bill: (t) => t.featSplitBill,
  profit_analytics: (t) => t.featProfit,
  auto_sold_out: (t) => t.featAutoSoldOut,
};

function compact(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

function usd(n: number) {
  return `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
}

function relative(minutes: number | null, t: T) {
  if (minutes == null) return t.ctlNever;
  if (minutes < 2) return t.ctlJustNow;
  if (minutes < 60) return t.ctlAgoMin.replace("{n}", String(minutes));
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t.ctlAgoHour.replace("{n}", String(hours));
  return t.ctlAgoDay.replace("{n}", String(Math.round(hours / 24)));
}

/** dd.mm.yyyy in UTC: identical on the server and in every browser. */
function shortDate(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

function warningText(warning: ControlWarning, row: ControlRow, t: T) {
  const key = `ctlWarn_${warning.code}` as keyof T;
  return String(t[key])
    .replace("{n}", String(Math.max(0, row.daysLeft ?? 0)))
    .replace("{gel}", formatGel(row.aiMonthCostUsd * USD_TO_GEL));
}

function Meter({ used, limit, label, perAnswer, t }: {
  used: number;
  limit: number | null;
  label: string;
  perAnswer: number;
  t: T;
}) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const tone = pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-[11px] text-slate-500">
        <span>{label}</span>
        <span className="tabular-nums text-slate-700">
          {compact(used)} / {limit ? compact(limit) : t.ctlUnlimited}
        </span>
      </div>
      {limit ? (
        <>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="text-[11px] text-slate-400">
            {t.ctlAboutAnswers.replace("{n}", String(Math.max(1, Math.floor(limit / perAnswer))))}
          </p>
        </>
      ) : null}
    </div>
  );
}

export function SuperAdminControl({
  rows,
  errors,
  onEdit,
}: {
  rows: ControlRow[];
  errors: string[];
  onEdit?: (restaurantId: string) => void;
}) {
  const { t } = useAdminLocale();
  const statusLabel: Record<string, string> = {
    active: t.statusActive,
    trial: t.statusTrial,
    suspended: t.statusSuspended,
  };
  const attention = rows.flatMap((row) => row.warnings.map((warning) => ({ row, warning })));
  attention.sort((a, b) =>
    a.warning.level === b.warning.level ? 0 : a.warning.level === "danger" ? -1 : 1,
  );
  const answered = rows.reduce((sum, row) => sum + row.aiMonthMessages, 0);
  const answerTokens = rows.reduce(
    (sum, row) => sum + (row.avgTokensPerAnswer ?? 0) * row.aiMonthMessages,
    0,
  );
  const networkAvg = answered ? Math.round(answerTokens / answered) : DEFAULT_TOKENS_PER_ANSWER;

  const stateBadge: Record<ControlRow["aiState"], { text: string; cls: string }> = {
    ok: { text: t.ctlStateOk, cls: "bg-emerald-50 text-emerald-800" },
    near: { text: t.ctlStateNear, cls: "bg-amber-100 text-amber-900" },
    blocked: { text: t.ctlStateBlocked, cls: "bg-rose-100 text-rose-900" },
    unlimited: { text: t.ctlStateUnlimited, cls: "bg-slate-100 text-slate-700" },
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{t.ctlTitle}</h2>
        <p className="mt-0.5 text-sm text-slate-500">{t.ctlHint}</p>
      </div>

      {errors.length ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="status">
          {errors.join(" · ")}
        </p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900">
          {t.ctlAttention}
          {attention.length ? ` (${attention.length})` : ""}
        </h3>
        {attention.length ? (
          <ul className="mt-3 space-y-2">
            {attention.map(({ row, warning }) => (
              <li
                key={`${row.id}-${warning.code}`}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ${
                  warning.level === "danger" ? "bg-rose-50 text-rose-950" : "bg-amber-50 text-amber-950"
                }`}
              >
                <span>
                  <span className="font-semibold">{row.name}</span>
                  {" — "}
                  {warningText(warning, row, t)}
                </span>
                {warning.code.startsWith("ai_") ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => onEdit?.(row.id)}>
                    {t.ctlEdit}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-emerald-700">{t.ctlAllGood}</p>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">{t.ctlColRestaurant}</th>
                <th className="px-4 py-3">{t.ctlColPlan}</th>
                <th className="px-4 py-3">{t.ctlColAiLimit}</th>
                <th className="px-4 py-3">{t.ctlColAiMonth}</th>
                <th className="px-4 py-3">{t.ctlColFeatures}</th>
                <th className="px-4 py-3">{t.ctlColMenu}</th>
                <th className="px-4 py-3">{t.ctlColActivity}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {rows.map((row) => {
                const perAnswer = row.avgTokensPerAnswer ?? networkAvg;
                const enabled = (Object.keys(row.features) as RestaurantFeatureKey[]).filter(
                  (key) => row.features[key],
                );
                const badge = stateBadge[row.aiState];
                return (
                  <tr key={row.id} className={row.warnings.some((w) => w.level === "danger") ? "bg-rose-50/40" : ""}>
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate-900">{row.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{row.slug ?? "—"}</p>
                      <p className="mt-1 break-all text-xs text-slate-500">{row.managerEmail ?? "—"}</p>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      <p className="text-sm font-medium text-slate-900">
                        {statusLabel[row.status] ?? row.status} · {formatGel(row.fee)}
                      </p>
                      <p className="mt-0.5">
                        {row.validUntil
                          ? t.ctlPaidUntil.replace("{date}", shortDate(row.validUntil))
                          : t.ctlNoEnd}
                      </p>
                      {row.daysLeft != null ? (
                        <p className={row.daysLeft < 0 ? "text-rose-700" : row.daysLeft <= 7 ? "text-amber-700" : ""}>
                          {row.daysLeft < 0
                            ? t.ctlExpiredAgo.replace("{n}", String(-row.daysLeft))
                            : t.ctlDaysLeft.replace("{n}", String(row.daysLeft))}
                        </p>
                      ) : null}
                      <p className="mt-1 text-[11px] text-slate-400">AI: {row.aiPlan}</p>
                    </td>
                    <td className="w-56 px-4 py-4">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>
                        {badge.text}
                      </span>
                      <div className="mt-2 space-y-2">
                        <Meter used={row.usedToday} limit={row.dailyLimit} label={t.ctlPerDay} perAnswer={perAnswer} t={t} />
                        <Meter used={row.usedWeek} limit={row.weeklyLimit} label={t.ctlPerWeek} perAnswer={perAnswer} t={t} />
                      </div>
                      <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => onEdit?.(row.id)}>
                        {t.ctlEdit}
                      </Button>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      <p className="text-sm font-medium text-slate-900">
                        {formatGel(row.aiMonthCostUsd * USD_TO_GEL)}
                        <span className="ml-1 text-xs font-normal text-slate-500">({usd(row.aiMonthCostUsd)})</span>
                      </p>
                      <p>{t.ctlAnswers.replace("{n}", String(row.aiMonthMessages))}</p>
                      <p>{t.ctlTokens.replace("{n}", compact(row.aiMonthTokens))}</p>
                    </td>
                    <td className="px-4 py-4 text-xs">
                      {enabled.length ? (
                        <ul className="flex max-w-56 flex-wrap gap-1">
                          {enabled.map((key) => (
                            <li key={key} className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-900">
                              {FEATURE_LABEL[key](t)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-slate-400">{t.ctlNoFeatures}</p>
                      )}
                      <p className={`mt-1.5 ${row.telegramConnected ? "text-emerald-700" : "text-slate-400"}`}>
                        {row.telegramConnected ? t.ctlTelegramOn : t.ctlTelegramOff}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      <p>
                        {t.ctlDishes
                          .replace("{a}", String(row.dishesAvailable))
                          .replace("{n}", String(row.dishes))}
                      </p>
                      <p>{t.ctlTables.replace("{n}", String(row.tables))}</p>
                      <p>{t.ctlStaff.replace("{n}", String(row.staff))}</p>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      <p>{t.ctlLastGuest.replace("{when}", relative(row.lastGuestMinutes, t))}</p>
                      <p>{t.ctlLastOrder.replace("{when}", relative(row.lastOrderMinutes, t))}</p>
                      <p className="mt-1">{t.ctlOrdersMonth.replace("{n}", String(row.ordersMonth))}</p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="space-y-1 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <p>{t.ctlLimitHint}</p>
          <p>{t.ctlAvgNote.replace("{n}", compact(networkAvg))}</p>
        </div>
      </section>
    </div>
  );
}
