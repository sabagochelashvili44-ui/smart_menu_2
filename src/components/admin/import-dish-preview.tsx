"use client";

import { useAdminLocale } from "@/components/admin/admin-locale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RECIPE_UNITS, isRecipeUnit, type RecipeUnit } from "@/lib/dish-recipes";
import {
  formatRecipeCell,
  parsePairingNames,
  parseRecipeLines,
} from "@/lib/menu-import/recipe-pairings";
import { canonicalDishPrice } from "@/lib/menu-lane";
import type { StagedMenuItem } from "@/lib/menu-import/types";
import { resolveLane } from "@/lib/menu-import/validate";
import { formatGel } from "@/lib/menu-copy";
import { cn } from "@/lib/utils";
import { AlertTriangle, ImagePlus, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";

type RecipeDraftLine = {
  name: string;
  quantity: string;
  unit: RecipeUnit;
  cost_per_unit: string;
  stock_qty: string;
};

function emptyRecipeLine(): RecipeDraftLine {
  return {
    name: "",
    quantity: "",
    unit: "g",
    cost_per_unit: "",
    stock_qty: "",
  };
}

function linesFromCell(recipe: string): RecipeDraftLine[] {
  const parsed = parseRecipeLines(recipe).lines;
  if (!parsed.length) return [];
  return parsed.map((line) => ({
    name: line.name,
    quantity: String(line.quantity),
    unit: isRecipeUnit(line.unit) ? line.unit : "g",
    cost_per_unit:
      line.cost_per_unit == null ? "" : String(line.cost_per_unit),
    stock_qty: line.stock_qty == null ? "" : String(line.stock_qty),
  }));
}

function cellFromLines(lines: RecipeDraftLine[]) {
  return formatRecipeCell(
    lines.flatMap((line) => {
      const quantity = Number(String(line.quantity).replace(",", "."));
      if (!line.name.trim() || !Number.isFinite(quantity) || quantity <= 0) {
        return [];
      }
      return [
        {
          name: line.name.trim(),
          unit: line.unit,
          quantity,
          cost_per_unit:
            line.cost_per_unit.trim() === ""
              ? null
              : Number(line.cost_per_unit.replace(",", ".")),
          stock_qty:
            line.stock_qty.trim() === ""
              ? null
              : Number(line.stock_qty.replace(",", ".")),
        },
      ];
    }),
  );
}

function companionPrice(row: StagedMenuItem) {
  return canonicalDishPrice(row);
}

function MoneyField({
  id,
  label,
  value,
  required = false,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm">
          ₾
        </span>
        <Input
          id={id}
          type="number"
          min="0"
          step="0.01"
          required={required}
          inputMode="decimal"
          className="pl-7"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="0.00"
        />
      </div>
    </div>
  );
}

export function ImportDishPreview({
  row,
  companions,
  flagged,
  reason,
  onPatch,
  onRemove,
}: {
  row: StagedMenuItem;
  companions: StagedMenuItem[];
  flagged: boolean;
  reason: string;
  onPatch: (patch: Partial<StagedMenuItem>) => void;
  onRemove: () => void;
}) {
  const { t } = useAdminLocale();
  const lane = resolveLane(row.lane, row.category);
  const isBar = lane === "bar";
  const selectedNames = parsePairingNames(row.pairings);
  const selectedSet = new Set(
    selectedNames.map((name) => name.toLocaleLowerCase("ka")),
  );

  const [recipeLines, setRecipeLines] = useState<RecipeDraftLine[]>(() =>
    linesFromCell(row.recipe),
  );
  const [pairingSearch, setPairingSearch] = useState("");
  const [pairingCategory, setPairingCategory] = useState("all");

  // Another import row: reload its recipe draft.
  const [shownRowId, setShownRowId] = useState(row.clientId);
  if (shownRowId !== row.clientId) {
    setShownRowId(row.clientId);
    setRecipeLines(linesFromCell(row.recipe));
  }

  function persistRecipe(next: RecipeDraftLine[]) {
    setRecipeLines(next);
    onPatch({ recipe: cellFromLines(next) });
  }

  const pairingCategories = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    for (const item of companions) {
      const name = item.category.trim() || t.category;
      const key = name.toLocaleLowerCase("ka");
      const current = map.get(key);
      if (current) current.count += 1;
      else map.set(key, { name, count: 1 });
    }
    return [...map.values()];
  }, [companions, t.category]);

  const filteredCompanions = useMemo(() => {
    const needle = pairingSearch.trim().toLocaleLowerCase("ka");
    return companions.filter((item) => {
      if (pairingCategory !== "all") {
        if (
          item.category.trim().toLocaleLowerCase("ka") !==
          pairingCategory.toLocaleLowerCase("ka")
        ) {
          return false;
        }
      }
      if (!needle) return true;
      return `${item.name} ${item.name_en} ${item.category}`
        .toLocaleLowerCase("ka")
        .includes(needle);
    });
  }, [companions, pairingCategory, pairingSearch]);

  function togglePairing(name: string) {
    const key = name.toLocaleLowerCase("ka");
    const next = selectedSet.has(key)
      ? selectedNames.filter((item) => item.toLocaleLowerCase("ka") !== key)
      : [...selectedNames, name];
    onPatch({ pairings: next.join(", ") });
  }

  const id = row.clientId;

  return (
    <article
      className={cn(
        !row.include && "opacity-55",
        flagged && row.errors.length > 0 && "ring-destructive/40 rounded-xl ring-2",
      )}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <Switch
            checked={row.include}
            onCheckedChange={(checked) => onPatch({ include: checked })}
          />
          <span className="text-muted-foreground text-xs">
            {t.menuImportInclude}
          </span>
          {flagged ? (
            <Badge
              variant="outline"
              className="gap-1 border-amber-400 bg-amber-100 text-amber-950"
            >
              <AlertTriangle className="size-3" />
              {t.menuImportNeedsReviewBadge}
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <select
            className="border-input h-8 rounded-lg border bg-transparent px-2 text-sm"
            value={isBar ? "bar" : "food"}
            onChange={(event) =>
              onPatch({
                lane: event.target.value === "bar" ? "bar" : "food",
              })
            }
          >
            <option value="food">{t.overviewFoodTab}</option>
            <option value="bar">{t.overviewBarTab}</option>
          </select>
          <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border p-4 sm:grid-cols-2">
        <h3 className="text-base font-medium sm:col-span-2">
          {isBar ? t.addDrink : t.addDish}
        </h3>
        <div className="space-y-1">
          <Label htmlFor={`${id}-name`}>{t.name}</Label>
          <Input
            id={`${id}-name`}
            required
            value={row.name}
            onChange={(event) => onPatch({ name: event.target.value })}
            placeholder="აჭარული ხაჭაპური"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-name-en`}>{t.nameEn}</Label>
          <Input
            id={`${id}-name-en`}
            value={row.name_en}
            onChange={(event) => onPatch({ name_en: event.target.value })}
            placeholder="Adjarian khachapuri"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`${id}-name-ru`}>{t.nameRu}</Label>
          <Input
            id={`${id}-name-ru`}
            value={row.name_ru}
            onChange={(event) => onPatch({ name_ru: event.target.value })}
            placeholder="Аджарский хачапури"
          />
        </div>
        {isBar ? (
          <>
            <MoneyField
              id={`${id}-bottle`}
              label={t.priceBottle}
              value={row.bottle_price}
              onChange={(value) => onPatch({ bottle_price: value })}
            />
            <MoneyField
              id={`${id}-glass`}
              label={t.priceGlass}
              value={row.glass_price}
              onChange={(value) => onPatch({ glass_price: value })}
            />
          </>
        ) : null}
          <MoneyField
            id={`${id}-price`}
            label={t.price}
            value={row.price}
            required={!isBar}
            onChange={(value) => onPatch({ price: value })}
          />
        <div className="space-y-1">
          <Label htmlFor={`${id}-prep`}>{t.prepTime}</Label>
          <Input
            id={`${id}-prep`}
            type="number"
            min={1}
            max={1440}
            step={1}
            inputMode="numeric"
            value={row.prep_minutes}
            onChange={(event) => onPatch({ prep_minutes: event.target.value })}
            placeholder="15"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`${id}-desc`}>
            {t.description}{" "}
            <span className="text-muted-foreground font-normal">
              ({t.optional})
            </span>
          </Label>
          <Textarea
            id={`${id}-desc`}
            value={row.description}
            rows={3}
            placeholder={t.noDescription}
            onChange={(event) => onPatch({ description: event.target.value })}
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`${id}-desc-en`}>{t.descriptionEn}</Label>
          <Textarea
            id={`${id}-desc-en`}
            value={row.description_en}
            rows={2}
            onChange={(event) =>
              onPatch({ description_en: event.target.value })
            }
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`${id}-desc-ru`}>{t.descriptionRu}</Label>
          <Textarea
            id={`${id}-desc-ru`}
            value={row.description_ru}
            rows={2}
            onChange={(event) =>
              onPatch({ description_ru: event.target.value })
            }
          />
        </div>

        <div className="space-y-2">
          <Label>{t.imageUrl}</Label>
          <div className="border-primary/30 bg-muted/40 relative flex min-h-36 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed px-4 py-6 text-center">
            <ImagePlus className="text-muted-foreground mb-2 size-8" />
            <span className="text-sm font-medium">{t.imageDropzone}</span>
            <span className="text-muted-foreground mt-1 text-xs">
              {t.menuImportImageAfter}
            </span>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-cat`}>{t.category}</Label>
          <Input
            id={`${id}-cat`}
            value={row.category}
            onChange={(event) => onPatch({ category: event.target.value })}
          />
          <Input
            className="mt-2"
            value={row.category_en}
            placeholder={`${t.category} EN`}
            onChange={(event) => onPatch({ category_en: event.target.value })}
          />
          <Input
            className="mt-2"
            value={row.category_ru}
            placeholder={`${t.category} RU`}
            onChange={(event) => onPatch({ category_ru: event.target.value })}
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`${id}-ing`}>{t.ingredients}</Label>
          <Input
            id={`${id}-ing`}
            value={row.ingredients}
            placeholder={t.ingredientsPlaceholder}
            onChange={(event) => onPatch({ ingredients: event.target.value })}
          />
        </div>

        <div className="space-y-3 sm:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium">{t.pairingsSection}</p>
            <p className="text-muted-foreground text-xs">
              {t.pairingsSelected(selectedNames.length)}
            </p>
          </div>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {t.pairingsHint}
          </p>
          {companions.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t.pairingsEmpty}</p>
          ) : (
            <div className="border-border/70 bg-card space-y-3 rounded-2xl border p-3 shadow-sm">
              {selectedNames.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => togglePairing(name)}
                      className="bg-primary/10 text-primary inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
                    >
                      <span className="line-clamp-1">{name}</span>
                      <X className="size-3 shrink-0 opacity-70" />
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="flex gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setPairingCategory("all")}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
                    pairingCategory === "all"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground",
                  )}
                >
                  {t.pairingsAll}
                  <span className="ml-1 opacity-70">{companions.length}</span>
                </button>
                {pairingCategories.map((category) => (
                  <button
                    key={category.name}
                    type="button"
                    onClick={() => setPairingCategory(category.name)}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
                      pairingCategory === category.name
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground",
                    )}
                  >
                    {category.name}
                    <span className="ml-1 opacity-70">{category.count}</span>
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input
                  value={pairingSearch}
                  onChange={(event) => setPairingSearch(event.target.value)}
                  placeholder={t.pairingsSearch}
                  className="h-9 pr-9 pl-9"
                />
              </div>
              <div className="max-h-64 overflow-y-auto rounded-xl border border-border/60">
                {filteredCompanions.length === 0 ? (
                  <p className="text-muted-foreground px-3 py-6 text-center text-sm">
                    {t.pairingsNoMatch}
                  </p>
                ) : (
                  <ul className="divide-border/60 divide-y">
                    {filteredCompanions.map((item) => {
                      const checked = selectedSet.has(
                        item.name.toLocaleLowerCase("ka"),
                      );
                      return (
                        <li key={item.clientId}>
                          <label
                            className={cn(
                              "flex cursor-pointer items-center gap-3 px-3 py-2.5",
                              checked ? "bg-primary/8" : "hover:bg-muted/40",
                            )}
                          >
                            <input
                              type="checkbox"
                              className="accent-primary size-4 shrink-0"
                              checked={checked}
                              onChange={() => togglePairing(item.name)}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="line-clamp-1 text-sm font-medium">
                                {item.name}
                              </span>
                              <span className="text-muted-foreground mt-0.5 flex gap-x-2 text-[11px]">
                                <span>{item.category}</span>
                                <span className="text-brand-price font-semibold tabular-nums">
                                  {formatGel(companionPrice(item))}
                                </span>
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-medium">{t.recipeSection}</p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {t.recipeHint}
          </p>
          {recipeLines.map((line, index) => (
            <div
              key={`${id}-recipe-${index}`}
              className="grid gap-2 rounded-lg border p-2 sm:grid-cols-6"
            >
              <div className="space-y-1 sm:col-span-2">
                <Label>{t.recipeName}</Label>
                <Input
                  value={line.name}
                  onChange={(event) => {
                    const next = recipeLines.map((current, rowIndex) =>
                      rowIndex === index
                        ? { ...current, name: event.target.value }
                        : current,
                    );
                    persistRecipe(next);
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>{t.recipeQuantity}</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.001"
                  inputMode="decimal"
                  value={line.quantity}
                  onChange={(event) => {
                    const next = recipeLines.map((current, rowIndex) =>
                      rowIndex === index
                        ? { ...current, quantity: event.target.value }
                        : current,
                    );
                    persistRecipe(next);
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>{t.recipeUnit}</Label>
                <select
                  className="border-input h-8 w-full rounded-lg border bg-transparent px-2 text-sm"
                  value={line.unit}
                  onChange={(event) => {
                    const unit = isRecipeUnit(event.target.value)
                      ? event.target.value
                      : line.unit;
                    const next = recipeLines.map((current, rowIndex) =>
                      rowIndex === index ? { ...current, unit } : current,
                    );
                    persistRecipe(next);
                  }}
                >
                  {RECIPE_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t.recipeCost}</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  value={line.cost_per_unit}
                  onChange={(event) => {
                    const next = recipeLines.map((current, rowIndex) =>
                      rowIndex === index
                        ? { ...current, cost_per_unit: event.target.value }
                        : current,
                    );
                    persistRecipe(next);
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>{t.recipeStock}</Label>
                <div className="flex gap-1">
                  <Input
                    type="number"
                    step="0.001"
                    inputMode="decimal"
                    value={line.stock_qty}
                    onChange={(event) => {
                      const next = recipeLines.map((current, rowIndex) =>
                        rowIndex === index
                          ? { ...current, stock_qty: event.target.value }
                          : current,
                      );
                      persistRecipe(next);
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="shrink-0"
                    onClick={() =>
                      persistRecipe(
                        recipeLines.filter((_, rowIndex) => rowIndex !== index),
                      )
                    }
                  >
                    {t.recipeRemove}
                  </Button>
                </div>
              </div>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => persistRecipe([...recipeLines, emptyRecipeLine()])}
          >
            {t.recipeAdd}
          </Button>
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`${id}-all`}>{t.allergens}</Label>
          <Input
            id={`${id}-all`}
            value={row.allergens}
            placeholder="gluten, dairy, eggs"
            onChange={(event) => onPatch({ allergens: event.target.value })}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-medium">{t.nutritionSection}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["calories", t.nutritionCalories],
                ["protein", t.nutritionProtein],
                ["carbs", t.nutritionCarbs],
                ["fat", t.nutritionFat],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="space-y-1">
                <Label htmlFor={`${id}-${field}`}>{label}</Label>
                <Input
                  id={`${id}-${field}`}
                  type="number"
                  min={0}
                  step="0.1"
                  inputMode="decimal"
                  value={row[field]}
                  onChange={(event) =>
                    onPatch({ [field]: event.target.value })
                  }
                />
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 sm:col-span-2">
          <Label className="flex items-center gap-2">
            <Switch
              checked={row.is_available}
              onCheckedChange={(checked) =>
                onPatch({ is_available: checked })
              }
            />
            {row.is_available ? t.inStock : t.soldOut}
          </Label>
        </div>
        {reason ? (
          <p className="text-xs leading-snug text-amber-900 sm:col-span-2">
            {reason}
          </p>
        ) : null}
      </div>
    </article>
  );
}
