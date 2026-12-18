"use client";

import type { CartLine } from "@/components/menu/cart-drawer";
import { evenShare, pickedShare } from "@/lib/bill-split";
import { formatGel, type MenuLocale, ui } from "@/lib/menu-copy";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

const MAX_PEOPLE = 20;

export function BillSplit({
  lines,
  subtotal,
  feePercent,
  locale,
  titleFor,
}: {
  lines: CartLine[];
  subtotal: number;
  feePercent: number;
  locale: MenuLocale;
  titleFor: (line: CartLine) => string;
}) {
  const copy = ui[locale];
  const [mode, setMode] = useState<"even" | "items">("even");
  const [people, setPeople] = useState(2);
  const [picked, setPicked] = useState<Record<string, number>>({});
  if (!lines.length || subtotal <= 0) return null;

  const mine = pickedShare(lines, picked, feePercent);
  const tab = (value: "even" | "items", label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => setMode(value)}
      className={`h-8 flex-1 rounded-full border px-3 text-sm font-medium transition-colors ${
        mode === value ? "border-primary bg-primary text-primary-foreground" : "border-secondary/40"
      }`}
    >
      {label}
    </button>
  );
  const stepper = (value: number, set: (next: number) => void, min: number, max: number, label: string) => (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        aria-label={`${label}: ${copy.splitLess}`}
        disabled={value <= min}
        onClick={() => set(Math.max(min, value - 1))}
        className="flex size-8 items-center justify-center rounded-full border border-secondary/40 disabled:opacity-40"
      >
        <MinusIcon className="size-4" />
      </button>
      <span className="w-6 text-center tabular-nums" aria-live="polite">{value}</span>
      <button
        type="button"
        aria-label={`${label}: ${copy.splitMore}`}
        disabled={value >= max}
        onClick={() => set(Math.min(max, value + 1))}
        className="flex size-8 items-center justify-center rounded-full border border-secondary/40 disabled:opacity-40"
      >
        <PlusIcon className="size-4" />
      </button>
    </span>
  );

  return (
    <section className="space-y-3 rounded-2xl border border-secondary/30 p-3" aria-label={copy.splitTitle}>
      <h3 className="text-sm font-semibold">{copy.splitTitle}</h3>
      <div className="flex gap-2">
        {tab("even", copy.splitEqual)}
        {tab("items", copy.splitByItems)}
      </div>
      {mode === "even" ? (
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span>{copy.splitPeople}</span>
            {stepper(people, setPeople, 2, MAX_PEOPLE, copy.splitPeople)}
          </div>
          <div className="flex items-center justify-between font-semibold">
            <span>{copy.splitEach}</span>
            <span className="text-brand-price tabular-nums">{formatGel(evenShare(subtotal, feePercent, people))}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground text-xs">{copy.splitPickHint}</p>
          <ul className="space-y-1.5">
            {lines.map((line) => {
              const value = Math.min(line.quantity, picked[line.id] ?? 0);
              return (
                <li key={line.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {titleFor(line)} <span className="text-muted-foreground">· {formatGel(line.price)}</span>
                  </span>
                  {stepper(
                    value,
                    (next) => setPicked((current) => ({ ...current, [line.id]: next })),
                    0,
                    line.quantity,
                    titleFor(line),
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between border-t border-secondary/30 pt-2 font-semibold">
            <span>{copy.splitMine}</span>
            <span className="text-brand-price tabular-nums">{formatGel(mine.grandTotal)}</span>
          </div>
        </div>
      )}
      {feePercent > 0 ? <p className="text-muted-foreground text-xs">{copy.splitFeeNote} ({feePercent}%)</p> : null}
    </section>
  );
}
