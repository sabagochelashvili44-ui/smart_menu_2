"use client";

import {
  createTelegramLink,
  disconnectTelegram,
  saveRestaurantFeatures,
  sendTelegramTest,
  type FeatureSettingsData,
} from "@/app/admin/features-actions";
import { useAdminLocale } from "@/components/admin/admin-locale";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { RestaurantFeatureKey, RestaurantFeatures } from "@/lib/restaurant-features";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type Copy = ReturnType<typeof useAdminLocale>["t"];

const ROWS: Array<{ key: RestaurantFeatureKey; title: (t: Copy) => string; hint: (t: Copy) => string }> = [
  { key: "telegram_alerts", title: (t) => t.featTelegram, hint: (t) => t.featTelegramHint },
  { key: "review_alerts", title: (t) => t.featReviewAlerts, hint: (t) => t.featReviewAlertsHint },
  { key: "split_bill", title: (t) => t.featSplitBill, hint: (t) => t.featSplitBillHint },
  { key: "profit_analytics", title: (t) => t.featProfit, hint: (t) => t.featProfitHint },
  { key: "auto_sold_out", title: (t) => t.featAutoSoldOut, hint: (t) => t.featAutoSoldOutHint },
];

export function FeaturesSettings({ data }: { data: FeatureSettingsData }) {
  const { t } = useAdminLocale();
  const router = useRouter();
  const [features, setFeatures] = useState<RestaurantFeatures>(data.features);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [links, setLinks] = useState<{ groupUrl: string; directUrl: string } | null>(null);
  const editable = data.ready && data.canEdit;
  const needsTelegram = features.telegram_alerts || features.review_alerts;
  /** The Telegram block sits under the first switch that needs it. */
  const telegramAnchor: RestaurantFeatureKey = features.telegram_alerts ? "telegram_alerts" : "review_alerts";
  const status = data.telegram.status;
  const waiting = Boolean(links) && !data.telegram.connected;

  // After the owner adds the bot in Telegram, pick up the new connection.
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => router.refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [waiting, router]);

  async function toggle(key: RestaurantFeatureKey, value: boolean) {
    setBusy(key);
    setError(null);
    setNotice(null);
    const previous = features;
    setFeatures({ ...features, [key]: value });
    const result = await saveRestaurantFeatures({ [key]: value });
    setBusy(null);
    if (result.error || !("features" in result) || !result.features) {
      setFeatures(previous);
      setError(result.error ?? "Error");
      return;
    }
    setFeatures(result.features);
    const disabled = result.soldOut?.disabled ?? [];
    setNotice(disabled.length ? t.autoSoldOutDone.replace("{names}", disabled.slice(0, 8).join(", ")) : t.featuresSaved);
    router.refresh();
  }

  async function run(label: string, action: () => Promise<{ error: string | null }>, done?: string) {
    setBusy(label);
    setError(null);
    setNotice(null);
    const result = await action();
    setBusy(null);
    if (result.error) setError(result.error);
    else if (done) setNotice(done);
    router.refresh();
  }

  const preview = data.autoSoldOutPreview;
  const telegramBlock: ReactNode = needsTelegram ? (
    <div className="space-y-2 rounded-xl border border-secondary/30 p-3 text-sm sm:ml-12">
      {data.telegram.botUsername ? (
        <p className="text-muted-foreground text-xs">
          {t.tgBot}:{" "}
          <a
            href={`https://t.me/${data.telegram.botUsername}`}
            target="_blank"
            rel="noreferrer"
            className="font-medium underline underline-offset-2"
          >
            @{data.telegram.botUsername}
          </a>
        </p>
      ) : null}
      {status && !status.tokenValid ? <p className="text-destructive">{t.tgTokenInvalid}</p> : null}
      {status?.tokenValid && status.botUsername && !status.envUsernameMatches ? (
        <p className="text-xs text-amber-700">{t.tgUsernameMismatch.replace("{bot}", status.botUsername)}</p>
      ) : null}
      {status?.lastError ? (
        <p className="text-destructive text-xs">{t.tgWebhookError.replace("{error}", status.lastError)}</p>
      ) : null}
      {!data.telegram.configured ? (
        <p className="text-muted-foreground">{t.tgNotConfigured}</p>
      ) : data.telegram.connected ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-emerald-700">✓ {t.tgConnected}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!editable || busy !== null}
            onClick={() => void run("test", sendTelegramTest, t.tgTestSent)}
          >
            {t.tgTest}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!editable || busy !== null}
            onClick={() => void run("disconnect", disconnectTelegram)}
          >
            {t.tgDisconnect}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="font-medium">{t.tgConnectTitle}</p>
          <p className="text-muted-foreground">{t.tgConnectHint}</p>
          {links ? (
            <>
            <p className="text-xs">{t.tgSteps}</p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={links.groupUrl}
                target="_blank"
                rel="noreferrer"
                className="bg-primary text-primary-foreground inline-flex h-9 items-center rounded-lg px-3 font-medium"
              >
                {t.tgOpenGroup}
              </a>
              <a href={links.directUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {t.tgOpenDirect}
              </a>
              <button
                type="button"
                className="text-muted-foreground text-xs underline underline-offset-2"
                onClick={() => setLinks(null)}
              >
                {t.tgNewLink}
              </button>
            </div>
            <p className="text-muted-foreground text-xs" role="status">{t.tgWaiting}</p>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={!editable || busy !== null}
              onClick={async () => {
                setBusy("link");
                setError(null);
                const result = await createTelegramLink();
                setBusy(null);
                if (result.error || !result.groupUrl || !result.directUrl) {
                  setError(result.error ?? "Error");
                  return;
                }
                setLinks({ groupUrl: result.groupUrl, directUrl: result.directUrl });
              }}
            >
              {t.tgCreateLink}
            </Button>
          )}
          {!links ? <p className="text-muted-foreground text-xs">{t.tgNotConnected}</p> : null}
        </div>
      )}
    </div>
  ) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.featuresTitle}</CardTitle>
        <p className="text-muted-foreground text-sm leading-relaxed">{t.featuresHint}</p>
        {!data.ready ? <p className="text-destructive text-sm">{t.featuresNotReady}</p> : null}
        {data.ready && !data.canEdit ? <p className="text-muted-foreground text-sm">{t.featuresOwnerOnly}</p> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {ROWS.map((row) => (
          <div key={row.key} className="space-y-2">
            <div className="flex items-start gap-3">
              <Switch
                id={`feature-${row.key}`}
                checked={features[row.key]}
                disabled={!editable || busy !== null}
                onCheckedChange={(value) => void toggle(row.key, value)}
                className="mt-0.5"
              />
              <div className="min-w-0 space-y-0.5">
                <Label htmlFor={`feature-${row.key}`} className="font-medium">
                  {row.title(t)}
                </Label>
                <p className="text-muted-foreground text-sm leading-relaxed">{row.hint(t)}</p>
                {row.key === "auto_sold_out" && !features.auto_sold_out && preview ? (
                  <p className={preview.count ? "text-sm font-medium text-amber-700" : "text-muted-foreground text-sm"}>
                    {preview.count
                      ? t.autoSoldOutPreview
                          .replace("{n}", String(preview.count))
                          .replace("{names}", preview.names.join(", ") + (preview.count > preview.names.length ? "…" : ""))
                      : t.autoSoldOutPreviewNone}
                  </p>
                ) : null}
              </div>
            </div>
            {row.key === telegramAnchor ? telegramBlock : null}
          </div>
        ))}
        {error ? <p className="text-destructive text-sm" role="alert">{error}</p> : null}
        {notice ? <p className="text-sm text-emerald-700" role="status">{notice}</p> : null}
      </CardContent>
    </Card>
  );
}
