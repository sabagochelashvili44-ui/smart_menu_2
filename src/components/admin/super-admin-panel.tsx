"use client";

import { SuperAdminControl } from "@/components/admin/super-admin-control";
import type { ControlRow } from "@/lib/super-admin-control";
import {
  createSuperAdminRestaurant,
  deleteSuperAdminRestaurant,
  enterSuperAdminViewAs,
  resendSuperAdminLoginEmail,
  resetSuperAdminAiUsage,
  toggleSuperAdminSubscription,
  updateSuperAdminRestaurant,
  type SuperAdminCmsInventory,
  type SuperAdminHourlyBucket,
  type SuperAdminKpis,
  type SuperAdminLoadError,
  type SuperAdminRestaurant,
  type SuperAdminSiteStats,
} from "@/app/admin/super-admin/actions";
import { useAdminLocale } from "@/components/admin/admin-locale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminLoginUrl, getPublicAppUrl, publicMenuUrl } from "@/lib/app-url";
import { formatGel } from "@/lib/menu-copy";
import {
  DEFAULT_BRAND,
  autoBrandPalette,
  brandCssVars,
  normalizeHex,
  resolvedBrand,
  restaurantLogo,
  restaurantPublicKey,
  slugifyRestaurant,
} from "@/lib/restaurant-brand";
import type { SubscriptionStatus } from "@/lib/super-admin-shared";
import {
  Activity,
  AlertTriangle,
  Building2,
  DollarSign,
  Eye,
  LayoutGrid,
  MousePointerClick,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";

type SuperAdminTab = "control" | "analytics" | "projects" | "cms";

function parseTab(value: string | null): SuperAdminTab {
  if (value === "projects" || value === "cms" || value === "analytics" || value === "control") {
    return value;
  }
  return "control";
}

function formatUsd(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "$0.00";
  if (value >= 1) return `$${value.toFixed(2)}`;
  if (value >= 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(6)}`;
}

function formatUsdMonthly(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "$0.00";
  if (value >= 0.01) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(4)}`;
}

function formatTokenCount(value: number) {
  return Math.max(0, Math.round(value)).toLocaleString();
}

function formatCap(used: number, limit: number | null | undefined, unlimited: string) {
  const usedLabel = formatTokenCount(used);
  if (!limit) return `${usedLabel} / ${unlimited}`;
  return `${usedLabel} / ${formatTokenCount(limit)}`;
}

function toDatetimeLocal(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const EMPTY_SITE_STATS: SuperAdminSiteStats = {
  sessionsToday: 0,
  sessionsTotal: 0,
  viewsToday: 0,
  viewsTotal: 0,
  cartsToday: 0,
  cartsTotal: 0,
  dishDwellsToday: 0,
  categoryDwellsToday: 0,
  reviewCount: 0,
  reviewAvg: null,
  aiCallsToday: 0,
};

export function SuperAdminPanel({
  kpis,
  restaurants,
  hourly = [],
  siteStats = EMPTY_SITE_STATS,
  cmsInventory = [],
  loadErrors = [],
  control = { rows: [], errors: [] },
}: {
  control?: { rows: ControlRow[]; errors: string[] };
  kpis: SuperAdminKpis;
  restaurants: SuperAdminRestaurant[];
  hourly?: SuperAdminHourlyBucket[];
  siteStats?: SuperAdminSiteStats;
  cmsInventory?: SuperAdminCmsInventory[];
  loadErrors?: SuperAdminLoadError[];
}) {
  const { t } = useAdminLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<SuperAdminTab>(() =>
    parseTab(searchParams.get("tab")),
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<SuperAdminRestaurant | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [onboarded, setOnboarded] = useState<{
    name: string;
    slug: string;
    manager_email: string | null;
    credentialsEmailed?: boolean;
    userCreated?: boolean;
    provisionError?: string | null;
  } | null>(null);

  // Back/forward or a link changed ?tab=: follow it.
  const [shownParams, setShownParams] = useState(searchParams);
  if (shownParams !== searchParams) {
    setShownParams(searchParams);
    setTab(parseTab(searchParams.get("tab")));
  }
  // Subscription expiry is judged against when the page loaded.
  const [loadedAt] = useState(() => Date.now());

  function selectTab(next: SuperAdminTab) {
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === "control") params.delete("tab");
    else params.set("tab", next);
    const query = params.toString();
    router.replace(query ? `?${query}` : "?", { scroll: false });
  }

  const derivedKpis = useMemo(() => {
    const active = restaurants.filter((row) => row.subscription_status === "active");
    const trial = restaurants.filter((row) => row.subscription_status === "trial");
    const suspended = restaurants.filter(
      (row) => row.subscription_status === "suspended",
    );
    return {
      totalRestaurants: restaurants.length,
      activeSubscribers: active.length,
      trialCount: kpis.trialCount ?? trial.length,
      suspendedCount: kpis.suspendedCount ?? suspended.length,
      mrr: active.reduce((sum, row) => sum + row.subscription_fee, 0),
      totalOrders: kpis.totalOrders,
      aiCostUsd: restaurants.reduce((sum, row) => sum + (row.ai_cost_usd ?? 0), 0),
      aiMonthlyUsd: restaurants.reduce(
        (sum, row) => sum + (row.ai_monthly_projected_usd ?? 0),
        0,
      ),
      aiAlertCount:
        kpis.ai_alert_count ??
        restaurants.filter((row) => row.ai_alert && row.ai_alert !== "ok").length,
    };
  }, [kpis.ai_alert_count, kpis.suspendedCount, kpis.totalOrders, kpis.trialCount, restaurants]);

  const alerted = useMemo(
    () => restaurants.filter((row) => row.ai_alert && row.ai_alert !== "ok"),
    [restaurants],
  );

  const sparkValues = useMemo(() => {
    if (hourly.length === 0) return [0];
    return Array.from({ length: 24 }, (_, hour) => {
      const found = hourly.find((row) => row.hour === hour);
      return found?.totalTokens ?? 0;
    });
  }, [hourly]);

  const activeRate =
    derivedKpis.totalRestaurants > 0
      ? Math.round((derivedKpis.activeSubscribers / derivedKpis.totalRestaurants) * 100)
      : 0;
  const alertRate =
    derivedKpis.totalRestaurants > 0
      ? Math.round((derivedKpis.aiAlertCount / derivedKpis.totalRestaurants) * 100)
      : 0;

  useEffect(() => {
    const refresh = () => router.refresh();
    const interval = window.setInterval(refresh, 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  async function onViewAs(id: string) {
    setActionError(null);
    setBusyId(id);
    try {
      const result = await enterSuperAdminViewAs(id);
      if (!result.error) {
        window.location.href = `/admin?impersonate_restaurant_id=${encodeURIComponent(id)}`;
        return;
      }
      setActionError(result.error);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "View-as failed.");
    }
    setBusyId(null);
  }

  async function onToggle(id: string) {
    setActionError(null);
    setBusyId(id);
    try {
      const result = await toggleSuperAdminSubscription(id);
      if (result.error) {
        setActionError(result.error);
        setBusyId(null);
        return;
      }
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Subscription update failed.");
    }
    setBusyId(null);
  }

  async function onDelete(row: SuperAdminRestaurant) {
    if (!window.confirm(`${t.deleteTenantConfirm} (${row.name})`)) return;
    setActionError(null);
    setBusyId(row.id);
    try {
      const result = await deleteSuperAdminRestaurant(row.id);
      if (result.error) {
        setActionError(result.error);
        setBusyId(null);
        return;
      }
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Delete failed.");
    }
    setBusyId(null);
  }

  async function onResetTokens(row: SuperAdminRestaurant) {
    if (!window.confirm(t.resetTokensConfirm.replace("{name}", row.name))) return;
    setActionError(null);
    setBusyId(row.id);
    try {
      const result = await resetSuperAdminAiUsage(row.id);
      if (result.error) {
        setActionError(result.error);
        setBusyId(null);
        return;
      }
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Token reset failed.");
    }
    setBusyId(null);
  }

  async function onResendLogin(row: SuperAdminRestaurant) {
    setActionError(null);
    setBusyId(row.id);
    try {
      const result = await resendSuperAdminLoginEmail(row.id);
      if (result.error) {
        setActionError(result.error);
        setBusyId(null);
        return;
      }
      if (row.manager_email) {
        window.alert(
          t.tempPasswordResent.replace("{email}", row.manager_email),
        );
      }
      router.refresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not resend login email.",
      );
    }
    setBusyId(null);
  }

  const tabs: { id: SuperAdminTab; label: string }[] = [
    { id: "control", label: t.tabControl },
    { id: "analytics", label: t.tabAnalytics },
    { id: "projects", label: t.tabProjectManagement },
    { id: "cms", label: t.tabCmsDashboard },
  ];

  return (
    <div className="sa-dash space-y-5 sm:space-y-6">
      <nav className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`rounded-xl px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${
                active
                  ? "bg-[#2563eb] text-white shadow-sm"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {loadErrors.length > 0 ? (
        <div
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950"
          role="status"
        >
          <p className="font-medium">{t.loadErrorsBanner}</p>
          <ul className="mt-2 space-y-1 text-rose-900/80">
            {loadErrors.map((err) => (
              <li key={`${err.source}-${err.message}`}>
                {err.source}: {err.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {actionError ? (
        <div
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950"
          role="alert"
        >
          <p className="font-medium">{actionError}</p>
        </div>
      ) : null}

      {tab === "control" ? (
        <SuperAdminControl
          rows={control.rows}
          errors={control.errors}
          onEdit={(id) => {
            const row = restaurants.find((item) => item.id === id);
            if (row) setEditing(row);
          }}
        />
      ) : null}

      {tab === "analytics" ? (
        <div className="space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title={t.networkOrders}
              value={String(derivedKpis.totalOrders)}
              accent="blue"
              icon={ShoppingBag}
            />
            <KpiCard
              title={t.monthlyRevenue}
              value={formatGel(derivedKpis.mrr)}
              accent="emerald"
              icon={DollarSign}
            />
            <KpiCard
              title={t.activeSubscribers}
              value={String(derivedKpis.activeSubscribers)}
              accent="violet"
              icon={Users}
            />
            <KpiCard
              title={t.networkAiAlerts}
              value={String(derivedKpis.aiAlertCount)}
              accent="coral"
              icon={AlertTriangle}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <KpiMini
              title={t.totalRestaurants}
              value={String(derivedKpis.totalRestaurants)}
              icon={Building2}
            />
            <KpiMini
              title={t.networkAiSpend}
              value={formatUsd(derivedKpis.aiCostUsd)}
              icon={Sparkles}
            />
            <KpiMini
              title={t.networkAiMonthly}
              value={`${formatUsdMonthly(derivedKpis.aiMonthlyUsd)} / ${t.aiPerMonth}`}
              icon={Activity}
              className="col-span-2 lg:col-span-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiMini
              title={t.guestSessions}
              value={`${siteStats.sessionsToday} / ${siteStats.sessionsTotal}`}
              icon={Users}
            />
            <KpiMini
              title={t.guestViews}
              value={`${siteStats.viewsToday} / ${siteStats.viewsTotal}`}
              icon={Eye}
            />
            <KpiMini
              title={t.guestCarts}
              value={`${siteStats.cartsToday} / ${siteStats.cartsTotal}`}
              icon={MousePointerClick}
            />
            <KpiMini
              title={t.networkReviews}
              value={
                siteStats.reviewAvg == null
                  ? String(siteStats.reviewCount)
                  : `${siteStats.reviewAvg} · ${siteStats.reviewCount}`
              }
              icon={Star}
              className="col-span-2 lg:col-span-1"
            />
          </div>

          {alerted.length > 0 ? (
            <div
              className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              role="status"
            >
              <p className="font-medium">{t.aiAlertBanner}</p>
              <ul className="mt-2 space-y-1">
                {alerted.map((row) => (
                  <li key={row.id} className="text-amber-900/80">
                    {t.aiAlertToday
                      .replace("{name}", row.name)
                      .replace("{used}", formatTokenCount(row.ai_tokens_today ?? 0))
                      .replace(
                        "{limit}",
                        row.ai_daily_token_limit
                          ? formatTokenCount(row.ai_daily_token_limit)
                          : t.aiCapUnlimited,
                      )}
                    {" · "}
                    {t.aiAlertWeek
                      .replace("{name}", row.name)
                      .replace("{used}", formatTokenCount(row.ai_tokens_week ?? 0))
                      .replace(
                        "{limit}",
                        row.ai_weekly_token_limit
                          ? formatTokenCount(row.ai_weekly_token_limit)
                          : t.aiCapUnlimited,
                      )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <HourlyUsageChart hourly={hourly} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-5">
                <p className="text-sm font-semibold text-slate-900">
                  {t.comparedNetwork}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-around gap-4">
                  <CircularGauge
                    label={t.activeRate}
                    percent={activeRate}
                    color="#10b981"
                  />
                  <CircularGauge
                    label={t.alertRate}
                    percent={alertRate}
                    color="#f43f5e"
                  />
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {t.aiMonthlySpark}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-[#2563eb]">
                      {formatUsdMonthly(derivedKpis.aiMonthlyUsd)}
                    </p>
                    <p className="text-xs text-slate-500">/ {t.aiPerMonth}</p>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-[#2563eb]/10 text-[#2563eb]">
                    <Activity className="size-4" aria-hidden />
                  </span>
                </div>
                <SparkArea values={sparkValues} className="mt-4" />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "projects" ? (
        <div className="space-y-5 sm:space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiMini
              title={t.totalRestaurants}
              value={String(derivedKpis.totalRestaurants)}
              icon={Building2}
            />
            <KpiMini
              title={t.activeSubscribers}
              value={String(derivedKpis.activeSubscribers)}
              icon={Users}
            />
            <KpiMini
              title={t.trialSubscribers}
              value={String(derivedKpis.trialCount)}
              icon={Sparkles}
            />
            <KpiMini
              title={t.suspendedSubscribers}
              value={String(derivedKpis.suspendedCount)}
              icon={AlertTriangle}
            />
          </div>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">
                  {t.tenantsHeading}
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">{t.tenantsHeadingHint}</p>
              </div>
              <Button type="button" onClick={() => setCreateOpen(true)}>
                {t.addRestaurant}
              </Button>
            </div>

            <div className="divide-y divide-slate-100">
              {restaurants.length === 0 ? (
                <p className="px-4 py-10 text-sm text-slate-500 sm:px-5">
                  {t.noTenants}
                </p>
              ) : (
                restaurants.map((row) => {
                  const slug = restaurantPublicKey(row);
                  const expired =
                    row.valid_until &&
                    new Date(row.valid_until).getTime() < loadedAt;
                  const rowTone =
                    row.ai_alert === "over"
                      ? "bg-rose-50/60"
                      : row.ai_alert === "warn"
                        ? "bg-amber-50/50"
                        : "bg-white";
                  return (
                    <article
                      key={row.id}
                      className={`px-4 py-5 sm:px-5 ${rowTone}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-slate-900">
                              {row.name}
                            </h3>
                            <AiPlanBadge plan={row.ai_plan} />
                            <StatusBadge
                              status={row.subscription_status}
                              expired={Boolean(expired)}
                            />
                          </div>
                          <p className="mt-1 break-all font-mono text-[11px] text-slate-500">
                            {row.slug ?? "—"}
                          </p>
                          <p className="mt-1 break-all text-sm text-slate-600">
                            {row.manager_email ?? "—"}
                          </p>
                          <p className="mt-1 text-xs tabular-nums text-slate-500">
                            {formatGel(row.subscription_fee)}
                            {row.valid_until
                              ? ` · ${new Date(row.valid_until).toLocaleDateString()}`
                              : ""}
                            {" · "}
                            {t.tenantOrderCount.replace(
                              "{count}",
                              String(row.order_count ?? 0),
                            )}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-semibold tabular-nums text-slate-900">
                            {formatUsd(row.ai_cost_usd ?? 0)}
                          </p>
                          <p className="text-[11px] tabular-nums text-slate-500">
                            {t.tenantAiMonthly}:{" "}
                            {formatUsdMonthly(row.ai_monthly_projected_usd ?? 0)}
                            {` / ${t.aiPerMonth}`}
                          </p>
                          {(row.ai_heavy_monthly_usd ?? 0) >
                          (row.ai_monthly_projected_usd ?? 0) * 1.15 ? (
                            <p className="text-[11px] tabular-nums text-slate-600">
                              {t.tenantAiHeavyMonthly}:{" "}
                              {formatUsdMonthly(row.ai_heavy_monthly_usd ?? 0)}
                              {` / ${t.aiPerMonth}`}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                        <div>
                          <p className="mb-2 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                            {t.geminiTokenUsage}
                          </p>
                          <GeminiUsageCell restaurant={row} />
                        </div>
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === row.id}
                              onClick={() => void onViewAs(row.id)}
                            >
                              {t.viewAsManager}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === row.id}
                              onClick={() => void onToggle(row.id)}
                            >
                              {row.subscription_status === "active"
                                ? t.suspendTenant
                                : t.activateTenant}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === row.id}
                              onClick={() => void onResetTokens(row)}
                            >
                              {t.resetTokens}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === row.id || !row.manager_email}
                              onClick={() => void onResendLogin(row)}
                            >
                              {t.resendLoginEmail}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditing(row)}
                            >
                              {t.editTenant}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={busyId === row.id}
                              onClick={() => void onDelete(row)}
                            >
                              {t.deleteTenant}
                            </Button>
                            <a
                              href={`/menu/${slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 items-center px-2 text-sm font-medium text-[#2563eb] underline-offset-4 hover:underline"
                            >
                              {t.openMenu}
                            </a>
                          </div>
                          <CopyLinkField url={adminLoginUrl(slug)} />
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
            <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">
              {getPublicAppUrl()}/menu/[slug]
            </p>
          </section>
        </div>
      ) : null}

      {tab === "cms" ? (
        <div className="space-y-5 sm:space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t.livePulse}</h2>
            <p className="mt-0.5 text-sm text-slate-500">{t.livePulseHint}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <KpiCard
              title={t.guestSessionsToday}
              value={String(siteStats.sessionsToday)}
              accent="blue"
              icon={Users}
            />
            <KpiCard
              title={t.guestViewsToday}
              value={String(siteStats.viewsToday)}
              accent="violet"
              icon={Eye}
            />
            <KpiCard
              title={t.guestCartsToday}
              value={String(siteStats.cartsToday)}
              accent="emerald"
              icon={MousePointerClick}
            />
            <KpiCard
              title={t.networkOrders}
              value={String(derivedKpis.totalOrders)}
              accent="coral"
              icon={ShoppingBag}
            />
            <KpiCard
              title={t.aiCallsToday}
              value={String(siteStats.aiCallsToday)}
              accent="blue"
              icon={Sparkles}
            />
          </div>

          <HourlyUsageChart hourly={hourly} />

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <h2 className="text-base font-semibold text-slate-900">
                {t.contentReadiness}
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">{t.contentReadinessHint}</p>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
              {cmsInventory.length === 0 ? (
                <p className="text-sm text-slate-500 sm:col-span-2 xl:col-span-3">
                  {t.noTenants}
                </p>
              ) : (
                cmsInventory.map((item) => {
                  const slug = restaurantPublicKey({
                    id: item.restaurantId,
                    slug: item.slug,
                  });
                  return (
                    <article
                      key={item.restaurantId}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-slate-900">{item.name}</h3>
                          <p className="mt-1 break-all font-mono text-[11px] text-slate-500">
                            {item.slug ?? "—"}
                          </p>
                        </div>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#2563eb] shadow-sm">
                          <LayoutGrid className="size-4" aria-hidden />
                        </span>
                      </div>
                      <p className="mt-3 text-xs font-medium text-slate-600">
                        {item.hasLogo ? t.hasLogo : t.noLogo}
                      </p>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-white px-2 py-2">
                          <dt className="text-[10px] text-slate-500">
                            {t.categoryCountLabel}
                          </dt>
                          <dd className="text-sm font-semibold tabular-nums text-slate-900">
                            {item.categoryCount}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-white px-2 py-2">
                          <dt className="text-[10px] text-slate-500">
                            {t.dishCountLabel}
                          </dt>
                          <dd className="text-sm font-semibold tabular-nums text-slate-900">
                            {item.dishCount}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-white px-2 py-2">
                          <dt className="text-[10px] text-slate-500">
                            {t.tableCountLabel}
                          </dt>
                          <dd className="text-sm font-semibold tabular-nums text-slate-900">
                            {item.tableCount}
                          </dd>
                        </div>
                      </dl>
                      {slug ? (
                        <a
                          href={`/menu/${slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex text-sm font-medium text-[#2563eb] underline-offset-4 hover:underline"
                        >
                          {t.openMenu}
                        </a>
                      ) : null}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>
      ) : null}

      <TenantDialog
        open={createOpen}
        title={t.addRestaurant}
        restaurant={null}
        onOpenChange={setCreateOpen}
        onSaved={(created) => {
          setCreateOpen(false);
          if (created) setOnboarded(created);
          router.refresh();
        }}
      />
      <TenantDialog
        open={Boolean(editing)}
        title={t.editTenant}
        restaurant={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        onSaved={() => {
          setEditing(null);
          router.refresh();
        }}
      />
      <OnboardSuccessDialog
        tenant={onboarded}
        onOpenChange={(open) => {
          if (!open) setOnboarded(null);
        }}
      />
    </div>
  );
}

function AiPlanBadge({ plan }: { plan: SuperAdminRestaurant["ai_plan"] }) {
  const { t } = useAdminLocale();
  const paid = plan === "paid";
  return (
    <Badge variant={paid ? "default" : "outline"} className="font-medium">
      {paid ? t.aiPlanPaid : t.aiPlanFree}
    </Badge>
  );
}

function usagePercent(used: number, limit: number | null | undefined) {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, used) / limit) * 100));
}

function UsageMeter({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number | null | undefined;
}) {
  const { t } = useAdminLocale();
  const percent = usagePercent(used, limit);
  const tone =
    percent >= 100
      ? "bg-destructive"
      : percent >= 80
        ? "bg-amber-500"
        : "bg-primary";
  return (
    <div className="space-y-1">
      <div className="text-muted-foreground flex items-center justify-between gap-3 text-[11px]">
        <span>{label}</span>
        <span className="tabular-nums">
          {formatCap(used, limit, t.aiCapUnlimited)}
        </span>
      </div>
      {limit ? (
        <div className="bg-muted h-1.5 overflow-hidden rounded-full">
          <div
            className={`h-full rounded-full ${tone}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function GeminiUsageCell({ restaurant }: { restaurant: SuperAdminRestaurant }) {
  const { t } = useAdminLocale();
  const topModel = (restaurant.ai_models ?? []).find(
    (model) => (model.provider || "gemini") !== "openai",
  );
  return (
    <div className="min-w-56 max-w-72 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-semibold tabular-nums">
          {formatTokenCount(restaurant.ai_total_tokens ?? 0)}
        </span>
        <Badge variant="secondary" className="shrink-0">
          Gemini
        </Badge>
      </div>
      <UsageMeter
        label={t.aiUsageTodayShort}
        used={restaurant.ai_tokens_today ?? 0}
        limit={restaurant.ai_daily_token_limit}
      />
      <UsageMeter
        label={t.aiUsageWeekShort}
        used={restaurant.ai_tokens_week ?? 0}
        limit={restaurant.ai_weekly_token_limit}
      />
      {topModel ? (
        <p className="text-muted-foreground truncate font-mono text-[11px]">
          {topModel.model}
        </p>
      ) : null}
    </div>
  );
}

function HourlyUsageChart({ hourly }: { hourly: SuperAdminHourlyBucket[] }) {
  const { t } = useAdminLocale();
  const [mode, setMode] = useState<"chat" | "all">("chat");
  const buckets = useMemo(() => {
    const filled = Array.from({ length: 24 }, (_, hour) => {
      const found = hourly.find((row) => row.hour === hour);
      return (
        found ?? {
          hour,
          chatCalls: 0,
          allCalls: 0,
          chatTokens: 0,
          totalTokens: 0,
        }
      );
    });
    return filled;
  }, [hourly]);
  const values = buckets.map((row) =>
    mode === "chat" ? row.chatCalls : row.allCalls,
  );
  const peak = Math.max(0, ...values);
  const hasUsage = buckets.some((row) => row.allCalls > 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-slate-900">{t.networkActivity}</h3>
          <p className="text-xs text-slate-500">{t.networkActivityHint}</p>
        </div>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              mode === "chat"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
            onClick={() => setMode("chat")}
          >
            {t.aiUsageChatOnly}
          </button>
          <button
            type="button"
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              mode === "all"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
            onClick={() => setMode("all")}
          >
            {t.aiUsageAllFeatures}
          </button>
        </div>
      </div>
      <div className="mt-5">
        {!hasUsage ? (
          <p className="py-10 text-center text-sm text-slate-500">{t.aiNoUsageYet}</p>
        ) : (
          <div className="flex h-44 items-end gap-1 sm:h-52 sm:gap-1.5">
            {buckets.map((row, index) => {
              const value = values[index] ?? 0;
              const height = peak
                ? Math.max(value > 0 ? 8 : 0, (value / peak) * 100)
                : 0;
              const tokens = mode === "chat" ? row.chatTokens : row.totalTokens;
              return (
                <div
                  key={row.hour}
                  className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                  title={`${String(row.hour).padStart(2, "0")}:00 · ${value} · ${formatTokenCount(tokens)}`}
                >
                  <div
                    className="w-full rounded-t-md bg-linear-to-t from-[#1d4ed8] to-[#60a5fa] transition-[height] duration-500"
                    style={{ height: `${height}%` }}
                  />
                  {row.hour % 3 === 0 ? (
                    <span className="text-[10px] tabular-nums text-slate-400">
                      {row.hour}
                    </span>
                  ) : (
                    <span className="h-3" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function CircularGauge({
  label,
  percent,
  color,
}: {
  label: string;
  percent: number;
  color: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative size-24">
        <svg viewBox="0 0 96 96" className="size-full -rotate-90" aria-hidden>
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="8"
          />
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-semibold tabular-nums text-slate-900">
            {clamped}%
          </span>
        </div>
      </div>
      <p className="max-w-28 text-center text-xs font-medium text-slate-500">{label}</p>
    </div>
  );
}

function SparkArea({
  values,
  className = "",
}: {
  values: number[];
  className?: string;
}) {
  const peak = Math.max(1, ...values);
  const points = values
    .map((value, index) => {
      const x = values.length <= 1 ? 0 : (index / (values.length - 1)) * 100;
      const y = 100 - (value / peak) * 88;
      return `${x},${y}`;
    })
    .join(" ");
  const area = `0,100 ${points} 100,100`;

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`h-16 w-full overflow-visible ${className}`}
      aria-hidden
    >
      <defs>
        <linearGradient id="sa-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#sa-spark-fill)" />
      <polyline
        points={points}
        fill="none"
        stroke="#2563eb"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StatusBadge({
  status,
  expired,
}: {
  status: SubscriptionStatus;
  expired: boolean;
}) {
  const { t } = useAdminLocale();
  const label =
    status === "active"
      ? t.statusActive
      : status === "trial"
        ? t.statusTrial
        : t.statusSuspended;
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge
        variant={
          status === "suspended"
            ? "destructive"
            : status === "trial"
              ? "outline"
              : "default"
        }
      >
        {label}
      </Badge>
      {expired ? <Badge variant="outline">{t.expired}</Badge> : null}
    </span>
  );
}

const KPI_ACCENTS = {
  blue: {
    value: "text-[#2563eb]",
    icon: "bg-[#2563eb]/10 text-[#2563eb]",
    bar: "from-[#2563eb] to-[#60a5fa]",
  },
  emerald: {
    value: "text-emerald-600",
    icon: "bg-emerald-500/10 text-emerald-600",
    bar: "from-emerald-500 to-emerald-300",
  },
  violet: {
    value: "text-violet-600",
    icon: "bg-violet-500/10 text-violet-600",
    bar: "from-violet-500 to-violet-300",
  },
  coral: {
    value: "text-rose-500",
    icon: "bg-rose-500/10 text-rose-500",
    bar: "from-rose-500 to-rose-300",
  },
} as const;

function KpiCard({
  title,
  value,
  accent,
  icon: Icon,
}: {
  title: string;
  value: string;
  accent: keyof typeof KPI_ACCENTS;
  icon: typeof ShoppingBag;
}) {
  const tone = KPI_ACCENTS[accent];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p
            className={`mt-2 truncate text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl ${tone.value}`}
          >
            {value}
          </p>
        </div>
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}
        >
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
      <div
        className={`mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100`}
        aria-hidden
      >
        <div className={`h-full w-2/3 rounded-full bg-linear-to-r ${tone.bar}`} />
      </div>
    </div>
  );
}

function KpiMini({
  title,
  value,
  icon: Icon,
  className = "",
}: {
  title: string;
  value: string;
  icon: typeof Building2;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.03)] ${className}`}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-slate-500">{title}</p>
        <p className="truncate text-base font-semibold tabular-nums text-slate-900">
          {value}
        </p>
      </div>
    </div>
  );
}

function TenantDialog({
  open,
  title,
  restaurant,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  title: string;
  restaurant: SuperAdminRestaurant | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (created?: {
    name: string;
    slug: string;
    manager_email: string | null;
    credentialsEmailed?: boolean;
    userCreated?: boolean;
    provisionError?: string | null;
  }) => void;
}) {
  const { t } = useAdminLocale();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(restaurant?.name ?? "");
  const [slug, setSlug] = useState(restaurant?.slug ?? "");
  const [email, setEmail] = useState(restaurant?.manager_email ?? "");
  const [fee, setFee] = useState(String(restaurant?.subscription_fee ?? "49"));
  const [serviceFeePercent, setServiceFeePercent] = useState(
    String(restaurant?.service_fee_percent ?? 0),
  );
  const [googleMapsUrl, setGoogleMapsUrl] = useState(
    restaurant?.google_maps_review_url ?? restaurant?.google_review_url ?? "",
  );
  const [aiPlan, setAiPlan] = useState<SuperAdminRestaurant["ai_plan"]>(
    restaurant?.ai_plan ?? "free",
  );
  const [dailyLimit, setDailyLimit] = useState(
    restaurant
      ? restaurant.ai_daily_token_limit == null
        ? ""
        : String(restaurant.ai_daily_token_limit)
      : "10000000",
  );
  const [weeklyLimit, setWeeklyLimit] = useState(
    restaurant
      ? restaurant.ai_weekly_token_limit == null
        ? ""
        : String(restaurant.ai_weekly_token_limit)
      : "50000000",
  );
  const [status, setStatus] = useState<SubscriptionStatus>(
    restaurant?.subscription_status ?? "trial",
  );
  const [validUntil, setValidUntil] = useState(
    toDatetimeLocal(restaurant?.valid_until ?? null),
  );
  const initialBrand = useMemo(() => resolvedBrand(restaurant), [restaurant]);
  const [primary, setPrimary] = useState(initialBrand.primary);
  const [secondary, setSecondary] = useState(initialBrand.secondary);
  const [bg, setBg] = useState(initialBrand.background);
  const [textColor, setTextColor] = useState(initialBrand.foreground);
  const [mutedTextColor, setMutedTextColor] = useState(
    initialBrand.mutedForeground,
  );
  const [primaryTextColor, setPrimaryTextColor] = useState(
    initialBrand.onPrimary,
  );
  const [secondaryTextColor, setSecondaryTextColor] = useState(
    initialBrand.onSecondary,
  );
  const [priceColor, setPriceColor] = useState(initialBrand.priceColor);
  const [cardColor, setCardColor] = useState(initialBrand.card);
  const [borderColor, setBorderColor] = useState(initialBrand.border);
  const [logoUrl, setLogoUrl] = useState(restaurantLogo(restaurant ?? {}) ?? "");
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const isEdit = Boolean(restaurant);

  // Dialog opened (or switched to another restaurant): load that row into the form.
  const [formFor, setFormFor] = useState({ open, restaurant });
  if (formFor.open !== open || formFor.restaurant !== restaurant) {
    setFormFor({ open, restaurant });
    if (open) {
      const resolved = resolvedBrand(restaurant);
      setName(restaurant?.name ?? "");
      setSlug(restaurant?.slug ?? "");
      setEmail(restaurant?.manager_email ?? "");
      setFee(String(restaurant?.subscription_fee ?? "49"));
      setServiceFeePercent(String(restaurant?.service_fee_percent ?? 0));
      setGoogleMapsUrl(
        restaurant?.google_maps_review_url ?? restaurant?.google_review_url ?? "",
      );
      setStatus(restaurant?.subscription_status ?? "trial");
      setAiPlan(restaurant?.ai_plan ?? "free");
      setDailyLimit(
        restaurant
          ? restaurant.ai_daily_token_limit == null
            ? ""
            : String(restaurant.ai_daily_token_limit)
          : "10000000",
      );
      setWeeklyLimit(
        restaurant
          ? restaurant.ai_weekly_token_limit == null
            ? ""
            : String(restaurant.ai_weekly_token_limit)
          : "50000000",
      );
      setValidUntil(toDatetimeLocal(restaurant?.valid_until ?? null));
      setPrimary(resolved.primary);
      setSecondary(resolved.secondary);
      setBg(resolved.background);
      setTextColor(resolved.foreground);
      setMutedTextColor(resolved.mutedForeground);
      setPrimaryTextColor(resolved.onPrimary);
      setSecondaryTextColor(resolved.onSecondary);
      setPriceColor(resolved.priceColor);
      setCardColor(resolved.card);
      setBorderColor(resolved.border);
      setLogoUrl(restaurantLogo(restaurant ?? {}) ?? "");
      setLogoPreview(null);
      setError(null);
    }
  }

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  const previewVars = useMemo(
    () =>
      brandCssVars({
        id: restaurant?.id ?? "preview",
        name,
        primary_color: primary,
        secondary_color: secondary,
        bg_color: bg,
        text_color: textColor,
        muted_text_color: mutedTextColor,
        primary_text_color: primaryTextColor,
        secondary_text_color: secondaryTextColor,
        price_color: priceColor,
        card_color: cardColor,
        border_color: borderColor,
      }) as CSSProperties,
    [
      restaurant?.id,
      name,
      primary,
      secondary,
      bg,
      textColor,
      mutedTextColor,
      primaryTextColor,
      secondaryTextColor,
      priceColor,
      cardColor,
      borderColor,
    ],
  );

  function applyAutoContrast() {
    const auto = autoBrandPalette({
      primary_color: primary,
      secondary_color: secondary,
      bg_color: bg,
    });
    setTextColor(auto.text_color);
    setMutedTextColor(auto.muted_text_color);
    setPrimaryTextColor(auto.primary_text_color);
    setSecondaryTextColor(auto.secondary_text_color);
    setPriceColor(auto.price_color);
    setCardColor(auto.card_color);
    setBorderColor(auto.border_color);
  }

  const previewLogo = logoPreview || logoUrl;
  const previewSlug = slugifyRestaurant(slug || name) || "machakhela";

  function onNameChange(next: string) {
    const previousAuto = slugifyRestaurant(name);
    setName(next);
    if (!isEdit && (!slug || slug === previousAuto)) {
      setSlug(slugifyRestaurant(next));
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    if (!restaurant && !email.trim()) {
      setError(t.managerEmailRequired);
      setPending(false);
      return;
    }
    const form = new FormData(event.currentTarget);
    if (restaurant) form.set("id", restaurant.id);
    form.set("name", name);
    form.set("slug", slugifyRestaurant(slug || name));
    form.set("manager_email", email);
    form.set("subscription_fee", fee);
    form.set("service_fee_percent", serviceFeePercent);
    form.set("google_maps_review_url", googleMapsUrl);
    form.set("google_review_url", googleMapsUrl);
    form.set("subscription_status", status);
    form.set("ai_plan", aiPlan);
    form.set("ai_daily_token_limit", dailyLimit);
    form.set("ai_weekly_token_limit", weeklyLimit);
    form.set("valid_until", validUntil);
    form.set("primary_color", normalizeHex(primary, DEFAULT_BRAND.primary_color));
    form.set(
      "secondary_color",
      normalizeHex(secondary, DEFAULT_BRAND.secondary_color),
    );
    form.set("bg_color", normalizeHex(bg, DEFAULT_BRAND.bg_color));
    form.set("text_color", textColor);
    form.set("muted_text_color", mutedTextColor);
    form.set("primary_text_color", primaryTextColor);
    form.set("secondary_text_color", secondaryTextColor);
    form.set("price_color", priceColor);
    form.set("card_color", cardColor);
    form.set("border_color", borderColor);
    form.set("logo_url", logoUrl);
    const result = restaurant
      ? await updateSuperAdminRestaurant(form)
      : await createSuperAdminRestaurant(form);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (!restaurant) {
      onSaved({
        name,
        slug: slugifyRestaurant(slug || name),
        manager_email: email.trim() || null,
        credentialsEmailed:
          "credentialsEmailed" in result
            ? Boolean(result.credentialsEmailed)
            : false,
        userCreated:
          "userCreated" in result ? Boolean(result.userCreated) : undefined,
        provisionError:
          "provisionError" in result ? (result.provisionError ?? null) : null,
      });
      return;
    }
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sa-shell max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{t.superAdminFormHint}</DialogDescription>
          </DialogHeader>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t.tenantBasics}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t.tenantName}>
                <Input
                  value={name}
                  onChange={(e) => onNameChange(e.target.value)}
                  required
                />
              </Field>
              <Field label={t.slug}>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder={t.slugExample}
                />
              </Field>
              <Field label={t.managerEmail}>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.emailPlaceholder}
                  required={!restaurant}
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.serviceFeePercent}>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={serviceFeePercent}
                  onChange={(e) => setServiceFeePercent(e.target.value)}
                  placeholder="10"
                />
              </Field>
              <Field label={t.googleReviewUrl}>
                <Input
                  type="url"
                  value={googleMapsUrl}
                  onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  placeholder={t.googleReviewPlaceholder}
                />
              </Field>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t.tenantVisuals}</h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={(event) => {
                  event.preventDefault();
                  applyAutoContrast();
                }}
              >
                {t.autoContrastColors}
              </Button>
            </div>
            <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <ColorField
                    label={t.primaryVar}
                    value={primary}
                    onChange={setPrimary}
                  />
                  <ColorField
                    label={t.secondaryVar}
                    value={secondary}
                    onChange={setSecondary}
                  />
                  <ColorField label={t.bgVar} value={bg} onChange={setBg} />
                  <Field label={t.logo}>
                    <Input
                      name="logo"
                      type="file"
                      accept="image/*"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (logoPreview) URL.revokeObjectURL(logoPreview);
                        setLogoPreview(file ? URL.createObjectURL(file) : null);
                      }}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label={t.logoUrl}>
                      <Input
                        value={logoUrl}
                        onChange={(e) => setLogoUrl(e.target.value)}
                        placeholder="https://"
                      />
                    </Field>
                  </div>
                </div>
                <div className="border-border/60 space-y-2 rounded-lg border p-3">
                  <p className="text-xs font-semibold">{t.wordColorsSection}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ColorField
                      label={t.textColor}
                      value={textColor}
                      onChange={setTextColor}
                    />
                    <ColorField
                      label={t.mutedTextColor}
                      value={mutedTextColor}
                      onChange={setMutedTextColor}
                    />
                    <ColorField
                      label={t.priceColor}
                      value={priceColor}
                      onChange={setPriceColor}
                    />
                    <ColorField
                      label={t.primaryTextColor}
                      value={primaryTextColor}
                      onChange={setPrimaryTextColor}
                    />
                    <ColorField
                      label={t.secondaryTextColor}
                      value={secondaryTextColor}
                      onChange={setSecondaryTextColor}
                    />
                  </div>
                </div>
                <div className="border-border/60 space-y-2 rounded-lg border p-3">
                  <p className="text-xs font-semibold">{t.surfaceColorsSection}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ColorField
                      label={t.cardColor}
                      value={cardColor}
                      onChange={setCardColor}
                    />
                    <ColorField
                      label={t.borderColor}
                      value={borderColor}
                      onChange={setBorderColor}
                    />
                  </div>
                </div>
              </div>
              <aside
                className="space-y-3 rounded-xl border p-4"
                style={{
                  ...previewVars,
                  backgroundColor: bg,
                  color: textColor,
                  borderColor,
                }}
              >
                <p
                  className="text-xs uppercase tracking-wide"
                  style={{ color: mutedTextColor }}
                >
                  {t.preview}
                </p>
                <div className="flex items-center gap-3">
                  {previewLogo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewLogo}
                      alt=""
                      className="size-12 rounded-full object-cover ring-1 ring-foreground/10"
                    />
                  ) : (
                    <div
                      className="flex size-12 items-center justify-center rounded-full text-lg font-semibold"
                      style={{ backgroundColor: cardColor, color: textColor }}
                    >
                      {(name || "R").slice(0, 1)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p
                      className="truncate font-semibold"
                      style={{ color: textColor }}
                    >
                      {name || t.tenantName}
                    </p>
                    <p
                      className="truncate text-xs"
                      style={{ color: mutedTextColor }}
                    >
                      /menu/{previewSlug}
                    </p>
                  </div>
                </div>
                <div
                  className="space-y-2 rounded-lg border p-2.5"
                  style={{ backgroundColor: cardColor, borderColor }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="truncate text-xs font-semibold"
                      style={{ color: textColor }}
                    >
                      {t.previewSampleDish}
                    </span>
                    <span
                      className="text-xs font-semibold tabular-nums"
                      style={{ color: priceColor }}
                    >
                      ₾24.00
                    </span>
                  </div>
                  <p className="text-[11px]" style={{ color: mutedTextColor }}>
                    {t.previewSampleDesc}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                      style={{ backgroundColor: primary, color: primaryTextColor }}
                    >
                      Primary
                    </span>
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: secondary,
                        color: secondaryTextColor,
                      }}
                    >
                      Secondary
                    </span>
                  </div>
                </div>
              </aside>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t.tenantSubscription}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t.monthlyFee}>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                />
              </Field>
              <Field label={t.subscriptionStatus}>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as SubscriptionStatus)
                  }
                  className="border-input h-8 w-full rounded-lg border bg-transparent px-2.5 text-sm"
                >
                  <option value="active">{t.statusActive}</option>
                  <option value="trial">{t.statusTrial}</option>
                  <option value="suspended">{t.statusSuspended}</option>
                </select>
              </Field>
              <Field label={t.expirationDate}>
                <Input
                  type="datetime-local"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </Field>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t.tenantAiOps}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t.aiPlan}>
                <select
                  value={aiPlan}
                  onChange={(e) =>
                    setAiPlan(e.target.value === "paid" ? "paid" : "free")
                  }
                  className="border-input h-8 w-full rounded-lg border bg-transparent px-2.5 text-sm"
                >
                  <option value="free">{t.aiPlanFree}</option>
                  <option value="paid">{t.aiPlanPaid}</option>
                </select>
              </Field>
              <Field label={t.aiDailyTokenLimit}>
                <Input
                  type="number"
                  min="0"
                  step="1000"
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                  placeholder={t.aiCapUnlimited}
                />
              </Field>
              <Field label={t.aiWeeklyTokenLimit}>
                <Input
                  type="number"
                  min="0"
                  step="1000"
                  value={weeklyLimit}
                  onChange={(e) => setWeeklyLimit(e.target.value)}
                  placeholder={t.aiCapUnlimited}
                />
              </Field>
            </div>
            <p className="text-muted-foreground text-xs">{t.aiTokenLimitHint}</p>
          </section>

          {error ? <p className="text-destructive text-sm">{error}</p> : null}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "…" : isEdit ? t.saveSettings : t.addRestaurant}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      {htmlFor ? (
        <>
          <Label htmlFor={htmlFor}>{label}</Label>
          {children}
        </>
      ) : (
        <Label className="flex-col items-stretch gap-1">
          <span>{label}</span>
          {children}
        </Label>
      )}
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const pickerValue = normalizeHex(value, "#000000");
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          key={pickerValue}
          type="color"
          value={pickerValue}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          className="border-input h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="border-input bg-transparent h-8 min-w-0 flex-1 rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>
    </Field>
  );
}

function CopyLinkField({
  url,
  label,
}: {
  url: string;
  label?: string;
}) {
  const { t } = useAdminLocale();
  const [copied, setCopied] = useState(false);
  const fieldId = useId();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const field = document.createElement("textarea");
      field.value = url;
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-1">
      {label ? <Label htmlFor={fieldId}>{label}</Label> : null}
      <div className="flex min-w-0 gap-2">
        <Input
          id={fieldId}
          readOnly
          value={url}
          className="min-w-0 flex-1 font-mono text-xs"
        />
        <Button
          type="button"
          variant="outline"
          className="shrink-0 whitespace-nowrap"
          onClick={() => void copy()}
        >
          {copied ? `✓ ${t.linkCopied}` : t.copyLink}
        </Button>
      </div>
    </div>
  );
}

function OnboardSuccessDialog({
  tenant,
  onOpenChange,
}: {
  tenant: {
    name: string;
    slug: string;
    manager_email: string | null;
    credentialsEmailed?: boolean;
    userCreated?: boolean;
    provisionError?: string | null;
  } | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useAdminLocale();
  if (!tenant) return null;

  return (
    <Dialog open={Boolean(tenant)} onOpenChange={onOpenChange}>
      <DialogContent className="sa-shell sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t.onboardSuccess}</DialogTitle>
          <DialogDescription>
            {tenant.name}
            {tenant.manager_email ? ` · ${tenant.manager_email}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {tenant.manager_email && tenant.credentialsEmailed ? (
            <p className="text-sm text-emerald-700">
              {tenant.userCreated === false
                ? t.credentialsEmailedExisting
                : t.credentialsEmailed.replace("{email}", tenant.manager_email)}
            </p>
          ) : null}
          {tenant.provisionError ? (
            <p className="text-sm text-rose-700">
              {t.credentialsEmailFailed.replace(
                "{error}",
                tenant.provisionError,
              )}
            </p>
          ) : null}
          <CopyLinkField label={t.menuLink} url={publicMenuUrl(tenant.slug)} />
          <CopyLinkField
            label={t.adminLoginLink}
            url={adminLoginUrl(tenant.slug)}
          />
          <p className="text-muted-foreground text-sm">{t.sendToOwner}</p>
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {t.saved}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
