"use client";

import { saveServiceFee } from "@/app/admin/actions";
import { useAdminLocale } from "@/components/admin/admin-locale";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatGel } from "@/lib/menu-copy";
import { cartTotals, parseServiceFeePercent } from "@/lib/service-fee";
import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const PRESETS = [5, 10, 12, 15, 18];
const DEFAULT_PERCENT = 10;
const EXAMPLE_SUBTOTAL = 100;

function formatPercent(value: number) {
  return `${Number.isInteger(value) ? value : value.toFixed(2).replace(/0$/, "")}%`;
}

export function ServiceFeeSettings({ initialPercent }: { initialPercent: number }) {
  const { t } = useAdminLocale();
  const router = useRouter();
  const savedPercent = parseServiceFeePercent(initialPercent);
  const [current, setCurrent] = useState(savedPercent);
  const [enabled, setEnabled] = useState(savedPercent > 0);
  const [draft, setDraft] = useState(String(savedPercent > 0 ? savedPercent : DEFAULT_PERCENT));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const draftNumber = Number(draft.replace(",", "."));
  const draftValid = draft.trim() !== "" && Number.isFinite(draftNumber) && draftNumber >= 0 && draftNumber <= 100;
  const nextPercent = enabled ? (draftValid ? parseServiceFeePercent(draftNumber) : null) : 0;
  const example = cartTotals(EXAMPLE_SUBTOTAL, nextPercent ?? 0);
  const dirty = nextPercent !== null && nextPercent !== current;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nextPercent === null) {
      setError(t.serviceFeeInvalid);
      return;
    }
    setPending(true);
    setError(null);
    setSaved(false);
    const result = await saveServiceFee(nextPercent);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setCurrent("percent" in result && typeof result.percent === "number" ? result.percent : nextPercent);
    setSaved(true);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader className="grid-cols-[1fr_auto] items-start">
        <div className="space-y-1">
          <CardTitle>{t.serviceFeeTitle}</CardTitle>
          <p className="text-muted-foreground text-sm leading-relaxed">{t.serviceFeeHint}</p>
        </div>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
            current > 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {formatPercent(current)}
        </span>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="flex items-center gap-3">
            <Switch
              id="service-fee-enabled"
              checked={enabled}
              onCheckedChange={(next) => {
                setEnabled(next);
                setSaved(false);
                setError(null);
              }}
            />
            <Label htmlFor="service-fee-enabled">{t.serviceFeeEnabled}</Label>
          </div>

          {enabled ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-2">
                  <Label htmlFor="service-fee-percent">{t.serviceFeePercent}</Label>
                  <div className="relative w-32">
                    <Input
                      id="service-fee-percent"
                      name="service_fee_percent"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      step="0.5"
                      value={draft}
                      aria-invalid={!draftValid}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        setSaved(false);
                        setError(null);
                      }}
                      className="pr-8 tabular-nums"
                    />
                    <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm">
                      %
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pb-0.5">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={draftValid && draftNumber === preset}
                      onClick={() => {
                        setDraft(String(preset));
                        setSaved(false);
                        setError(null);
                      }}
                      className={cn(
                        "h-8 rounded-full border px-3 text-sm tabular-nums transition-colors",
                        draftValid && draftNumber === preset
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-secondary/40 hover:bg-muted",
                      )}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
              {draftValid ? (
                <p className="bg-muted/60 rounded-lg px-3 py-2 text-sm tabular-nums">
                  {t.serviceFeeExample
                    .replace("{subtotal}", formatGel(example.subtotal))
                    .replace("{fee}", formatGel(example.serviceFee))
                    .replace("{total}", formatGel(example.grandTotal))}
                </p>
              ) : (
                <p className="text-destructive text-sm">{t.serviceFeeInvalid}</p>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">{t.serviceFeeOff}</p>
          )}

          <p className="text-muted-foreground text-xs">{t.serviceFeeNewOrders}</p>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pending || !dirty}>
              {pending ? "…" : t.serviceFeeSave}
            </Button>
            {saved ? (
              <p className="text-secondary text-sm" role="status">
                {t.saved} · {t.serviceFeeCurrent.replace("{percent}", formatPercent(current))}
              </p>
            ) : null}
            {error ? <p className="text-destructive text-sm">{error}</p> : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
