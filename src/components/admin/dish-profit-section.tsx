"use client";

import { useAdminLocale } from "@/components/admin/admin-locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DishProfitReport, ProfitClass } from "@/lib/dish-profit";
import { formatGel } from "@/lib/menu-copy";
import { useState } from "react";

const PREVIEW = 12;

export function DishProfitSection({ report }: { report: DishProfitReport }) {
  const { t } = useAdminLocale();
  const [all, setAll] = useState(false);
  const classLabel: Record<ProfitClass, string> = {
    star: t.profitStar,
    plowhorse: t.profitPlowhorse,
    puzzle: t.profitPuzzle,
    dog: t.profitDog,
  };
  const costed = report.rows.filter((row) => row.unitCost !== null);
  const visible = all ? costed : costed.slice(0, PREVIEW);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.analyticsProfit}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-muted-foreground text-xs leading-relaxed">{t.profitHint}</p>
        {!costed.length ? (
          <p className="text-muted-foreground text-sm">{t.profitEmpty}</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-secondary/30 p-3">
                <p className="text-muted-foreground text-xs">{t.profitTotal}</p>
                <p className="text-lg font-semibold tabular-nums">{formatGel(report.totalProfit)}</p>
              </div>
              <div className="rounded-xl border border-secondary/30 p-3">
                <p className="text-muted-foreground text-xs">{t.profitAvgMargin}</p>
                <p className="text-lg font-semibold tabular-nums">
                  {report.averageMarginPct === null ? "—" : `${report.averageMarginPct}%`}
                </p>
              </div>
            </div>
            {report.costedDishes < report.totalDishes ? (
              <p className="text-muted-foreground text-xs">
                {t.profitCoverage
                  .replace("{n}", String(report.costedDishes))
                  .replace("{total}", String(report.totalDishes))}
                . {t.profitCoverageHint}
              </p>
            ) : null}
            <ul className="space-y-2">
              {visible.map((row) => (
                <li key={row.id} className="space-y-0.5 border-b border-secondary/20 pb-2 text-sm last:border-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-medium">{row.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {row.profit === null ? "—" : formatGel(row.profit)}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-xs tabular-nums">
                    {formatGel(row.price)} · {t.profitCost} {formatGel(row.unitCost ?? 0)} · {t.profitMargin}{" "}
                    {row.marginPct ?? "—"}% · {t.profitSold} {row.sold}
                  </p>
                  {row.klass ? <p className="text-xs">{classLabel[row.klass]}</p> : null}
                </li>
              ))}
            </ul>
            {costed.length > PREVIEW ? (
              <button
                type="button"
                onClick={() => setAll((value) => !value)}
                className="text-sm font-medium underline underline-offset-2"
              >
                {all ? t.profitShowLess : t.profitShowAll.replace("{n}", String(costed.length))}
              </button>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
