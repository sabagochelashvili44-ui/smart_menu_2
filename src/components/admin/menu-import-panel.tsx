"use client";

import { commitMenuImport } from "@/app/admin/menu-import-actions";
import { ImportDishPreview } from "@/components/admin/import-dish-preview";
import { useAdminLocale } from "@/components/admin/admin-locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  parsePlainTextMenu,
  parseTabularMenuFile,
} from "@/lib/menu-import/parse-tabular";
import { canonicalDishPrice } from "@/lib/menu-lane";
import type { StagedMenuItem } from "@/lib/menu-import/types";
import {
  resolveLane,
  stagedToCommitItem,
  validateStagedItem,
} from "@/lib/menu-import/validate";
import { formatGel } from "@/lib/menu-copy";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

type ImportMode = "csv" | "pdf";
type ReviewFilter = "all" | "review";

function downloadTemplate() {
  const anchor = document.createElement("a");
  anchor.href = "/templates/altatab-menu-import.xlsx";
  anchor.download = "altatab-menu-import.xlsx";
  anchor.click();
}

function reviewReason(row: StagedMenuItem) {
  const bits = [...row.errors, ...row.warnings];
  if (bits.length) return bits.join(" · ");
  if (row.confidence != null && row.confidence < 0.75) {
    return "დაბალი თავდაჯერებულობა";
  }
  if (row.needsReview) return "საჭიროებს გადამოწმებას";
  return "";
}

export function MenuImportPanel() {
  const { t } = useAdminLocale();
  const router = useRouter();
  const csvInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<ImportMode>("csv");
  const [items, setItems] = useState<StagedMenuItem[]>([]);
  const [fileWarnings, setFileWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const included = useMemo(() => items.filter((row) => row.include), [items]);
  const ready = useMemo(
    () => included.filter((row) => row.errors.length === 0),
    [included],
  );
  const blocked = useMemo(
    () => included.filter((row) => row.errors.length > 0),
    [included],
  );
  const needsReviewCount = useMemo(
    () => items.filter((row) => row.needsReview || row.errors.length > 0).length,
    [items],
  );
  const categoryCount = useMemo(() => {
    const set = new Set(
      ready.map((row) => row.category.trim().toLocaleLowerCase("ka")),
    );
    return set.size;
  }, [ready]);

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of items) {
      const name = row.category.trim();
      if (!name) continue;
      const key = name.toLocaleLowerCase("ka");
      if (!map.has(key)) map.set(key, name);
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b, "ka"));
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("ka");
    return items.filter((row) => {
      if (reviewFilter === "review") {
        if (!(row.needsReview || row.errors.length > 0)) return false;
      }
      if (categoryFilter !== "all") {
        if (
          row.category.trim().toLocaleLowerCase("ka") !==
          categoryFilter.toLocaleLowerCase("ka")
        ) {
          return false;
        }
      }
      if (!q) return true;
      const blob = [
        row.category,
        row.name,
        row.name_en,
        row.name_ru,
        row.description,
        row.ingredients,
        row.allergens,
      ]
        .join(" ")
        .toLocaleLowerCase("ka");
      return blob.includes(q);
    });
  }, [items, reviewFilter, categoryFilter, search]);

  function clearStaging() {
    setItems([]);
    setFileWarnings([]);
    setError(null);
    setSuccess(null);
    setSearch("");
    setCategoryFilter("all");
    setReviewFilter("all");
    setOpenId(null);
    if (csvInputRef.current) csvInputRef.current.value = "";
    if (pdfInputRef.current) pdfInputRef.current.value = "";
  }

  function patchItem(clientId: string, patch: Partial<StagedMenuItem>) {
    setItems((prev) =>
      prev.map((row) =>
        row.clientId === clientId
          ? validateStagedItem({ ...row, ...patch })
          : row,
      ),
    );
  }

  function removeItem(clientId: string) {
    setItems((prev) => prev.filter((row) => row.clientId !== clientId));
  }

  async function onCsvFile(file: File | null) {
    if (!file) return;
    setParsing(true);
    setError(null);
    setSuccess(null);
    try {
      const name = file.name.toLowerCase();
      if (name.endsWith(".txt") || name.endsWith(".md")) {
        const text = await file.text();
        await new Promise((resolve) => setTimeout(resolve, 30));
        const parsed = parsePlainTextMenu(text);
        setItems(parsed.items);
        setFileWarnings(parsed.fileWarnings);
      } else {
        await new Promise((resolve) => setTimeout(resolve, 30));
        const buffer = await file.arrayBuffer();
        const parsed = parseTabularMenuFile(buffer, file.name);
        setItems(parsed.items);
        setFileWarnings(parsed.fileWarnings);
      }
      setOpenId(null);
      setReviewFilter("all");
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : t.menuImportParseFailed);
    } finally {
      setParsing(false);
    }
  }

  async function onPdfFile(file: File | null) {
    if (!file) return;
    setParsing(true);
    setError(null);
    setSuccess(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/menu-import/extract", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as {
        error?: string;
        items?: StagedMenuItem[];
        fileWarnings?: string[];
      };
      if (!res.ok) {
        setItems([]);
        setError(json.error ?? t.menuImportParseFailed);
        return;
      }
      const next = json.items ?? [];
      setItems(next);
      setOpenId(null);
      setFileWarnings(json.fileWarnings ?? []);
      setReviewFilter(next.some((row) => row.needsReview) ? "review" : "all");
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : t.menuImportParseFailed);
    } finally {
      setParsing(false);
    }
  }

  async function onConfirm() {
    setError(null);
    setSuccess(null);
    if (!ready.length) {
      setError(t.menuImportNothingReady);
      return;
    }
    if (blocked.length) {
      setError(t.menuImportFixErrors);
      return;
    }
    setCommitting(true);
    try {
      const result = await commitMenuImport(
        ready.map((row) => stagedToCommitItem(row)),
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      let message = t.menuImportSuccess
        .replace("{dishes}", String(result.dishesCreated))
        .replace("{categories}", String(result.categoriesCreated));
      if (result.pairingsLinked) {
        message += ` · ერთად შესათავაზებელი: ${result.pairingsLinked}`;
      }
      if (result.pairingsSkipped) {
        message += ` · ვერ მოიძებნა: ${result.pairingsSkipped}`;
      }
      setItems([]);
      setFileWarnings([]);
      setSearch("");
      setCategoryFilter("all");
      setReviewFilter("all");
      setOpenId(null);
      if (csvInputRef.current) csvInputRef.current.value = "";
      if (pdfInputRef.current) pdfInputRef.current.value = "";
      setSuccess(message);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.menuImportCommitFailed);
    } finally {
      setCommitting(false);
    }
  }

  const confirmBar =
    items.length > 0 ? (
      <div className="bg-background/95 sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-3 shadow-sm backdrop-blur">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">
            {t.menuImportSummary
              .replace("{items}", String(ready.length))
              .replace("{categories}", String(categoryCount))}
            {blocked.length
              ? ` · ${t.menuImportBlocked.replace("{count}", String(blocked.length))}`
              : ""}
          </p>
          <p className="text-muted-foreground text-xs">
            {t.menuImportNoAutoWriteShort}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={committing}
            onClick={clearStaging}
          >
            {t.menuImportClear}
          </Button>
          <Button
            type="button"
            className="bg-[#6d0808] text-[#f3ebe0] hover:bg-[#5a0606]"
            disabled={committing || ready.length === 0 || blocked.length > 0}
            onClick={() => void onConfirm()}
          >
            {committing ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                {t.menuImportCommitting}
              </>
            ) : (
              t.menuImportConfirm
            )}
          </Button>
        </div>
      </div>
    ) : null;

  return (
    <section className="space-y-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t.menuImportTitle}</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {t.menuImportSubtitle}
          </p>
        </div>
        <div className="bg-muted inline-flex rounded-lg p-1">
          <button
            type="button"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
              mode === "csv" && "bg-background shadow-sm",
            )}
            aria-pressed={mode === "csv"}
            onClick={() => setMode("csv")}
          >
            <FileSpreadsheet className="size-3.5" />
            {t.menuImportModeCsv}
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
              mode === "pdf" && "bg-background shadow-sm",
            )}
            aria-pressed={mode === "pdf"}
            onClick={() => setMode("pdf")}
          >
            <FileText className="size-3.5" />
            {t.menuImportModePdf}
          </button>
        </div>
      </div>

      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        {t.menuImportNoAutoWrite}
      </p>

      {mode === "csv" ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1 space-y-1">
            <Label htmlFor="menu-import-csv">{t.menuImportCsvLabel}</Label>
            <Input
              id="menu-import-csv"
              ref={csvInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,.txt,.md,text/csv,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={parsing || committing}
              onChange={(event) => {
                void onCsvFile(event.target.files?.[0] ?? null);
              }}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={parsing || committing}
            onClick={downloadTemplate}
          >
            {t.menuImportDownloadTemplate}
          </Button>
        </div>
      ) : (
        <div className="space-y-1">
          <Label htmlFor="menu-import-pdf">{t.menuImportPdfLabel}</Label>
          <Input
            id="menu-import-pdf"
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp,text/plain,.pdf,.txt,.md"
            disabled={parsing || committing}
            onChange={(event) => {
              void onPdfFile(event.target.files?.[0] ?? null);
            }}
          />
          <p className="text-muted-foreground text-xs">{t.menuImportPdfHint}</p>
        </div>
      )}

      {parsing ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" />
          {t.menuImportParsing}
        </p>
      ) : null}

      {fileWarnings.map((warning) => (
        <p
          key={warning}
          className="text-muted-foreground rounded-lg border px-3 py-2 text-sm"
        >
          {warning}
        </p>
      ))}
      {error ? <p className="text-destructive text-sm">{error}</p> : null}
      {success ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {success}
        </p>
      ) : null}

      {items.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              {t.menuImportPreviewTitle} · {items.length}
              {needsReviewCount
                ? ` · ${t.menuImportNeedsReviewCount.replace("{count}", String(needsReviewCount))}`
                : ""}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={committing}
              onClick={clearStaging}
            >
              {t.menuImportClear}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-muted inline-flex rounded-lg p-1">
              <button
                type="button"
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm",
                  reviewFilter === "all" && "bg-background shadow-sm",
                )}
                onClick={() => setReviewFilter("all")}
              >
                {t.menuImportFilterAll}
              </button>
              <button
                type="button"
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm",
                  reviewFilter === "review" && "bg-background shadow-sm",
                )}
                onClick={() => setReviewFilter("review")}
              >
                {t.menuImportFilterReview.replace(
                  "{count}",
                  String(needsReviewCount),
                )}
              </button>
            </div>
            <div className="relative min-w-48 flex-1">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t.menuImportSearch}
                className="pl-8"
              />
            </div>
            <select
              className="border-input h-9 min-w-40 rounded-lg border bg-transparent px-2 text-sm"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">{t.menuImportAllCategories}</option>
              {categoryOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <p className="text-muted-foreground text-xs">
            {t.menuImportShowing
              .replace("{shown}", String(visibleItems.length))
              .replace("{total}", String(items.length))}
          </p>
          <p className="text-muted-foreground text-xs">
            {t.menuImportHiddenFieldsHint}
          </p>

          <div className="space-y-2">
            {visibleItems.length === 0 ? (
              <p className="text-muted-foreground rounded-xl border px-3 py-6 text-center text-sm">
                {t.menuImportNoFilterMatch}
              </p>
            ) : (
              visibleItems.map((row) => {
                const flagged =
                  row.needsReview ||
                  row.errors.length > 0 ||
                  row.warnings.length > 0;
                const open = openId === row.clientId;
                const lane = resolveLane(row.lane, row.category);
                const amount = canonicalDishPrice(row);
                return (
                  <div key={row.clientId} className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenId((current) =>
                          current === row.clientId ? null : row.clientId,
                        )
                      }
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border bg-background px-3 py-2.5 text-left",
                        flagged && "border-amber-300",
                        row.errors.length > 0 && "border-rose-300",
                        !row.include && "opacity-55",
                      )}
                    >
                      <ChevronDown
                        className={cn(
                          "text-muted-foreground size-4 shrink-0 transition-transform",
                          open && "rotate-180",
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1 text-sm font-medium">
                          {row.name}
                        </span>
                        <span className="text-muted-foreground line-clamp-1 text-xs">
                          {row.category}
                          {Number.isFinite(amount) && amount > 0
                            ? ` · ${formatGel(amount)}`
                            : ""}
                        </span>
                      </span>
                      <span className="text-muted-foreground shrink-0 text-xs">
                        {lane === "bar" ? t.addDrink : t.addDish}
                      </span>
                    </button>
                    {open ? (
                      <ImportDishPreview
                        row={row}
                        companions={items.filter(
                          (item) =>
                            item.clientId !== row.clientId && item.include,
                        )}
                        flagged={flagged}
                        reason={reviewReason(row)}
                        onPatch={(patch) => patchItem(row.clientId, patch)}
                        onRemove={() => {
                          removeItem(row.clientId);
                          setOpenId(null);
                        }}
                      />
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          {confirmBar}
        </div>
      ) : null}
    </section>
  );
}
