import { parseNutritionInput, parsePrepMinutes } from "@/lib/dish-nutrition";
import { isBarCategory, parseMoney, normalizeDishPrices } from "@/lib/menu-lane";
import { splitCommaOutsideParens } from "@/lib/menu-list-normalize";
import {
  extractNumericString,
  sanitizeStagedDescription,
  sanitizeStagedField,
} from "@/lib/menu-import/sanitize";
import {
  parsePairingNames,
  parseRecipeLines,
  sanitizeRecipeCell,
} from "@/lib/menu-import/recipe-pairings";
import type {
  MenuImportCommitItem,
  MenuImportLane,
  StagedMenuItem,
} from "@/lib/menu-import/types";

function newClientId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function parseAllergenList(value: string) {
  return splitCommaOutsideParens(value).map((item) => item.toLowerCase());
}

export function parseIngredientList(value: string) {
  return splitCommaOutsideParens(value);
}

export function normalizeLane(value: unknown): MenuImportLane {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  if (
    raw === "bar" ||
    raw === "drink" ||
    raw === "drinks" ||
    raw === "სასმელი" ||
    raw === "напиток"
  ) {
    return "bar";
  }
  if (
    raw === "food" ||
    raw === "კერძი" ||
    raw === "dish" ||
    raw === "блюдо"
  ) {
    return "food";
  }
  return "auto";
}

export function resolveLane(
  lane: MenuImportLane,
  category: string,
): "food" | "bar" {
  if (lane === "food" || lane === "bar") return lane;
  return isBarCategory({ name: category, menu_role: null, station: null })
    ? "bar"
    : "food";
}

export function moneyFieldLabel(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true as const, amount: null as number | null };
  const numeric = extractNumericString(trimmed);
  if (!numeric) return { ok: false as const, amount: null };
  const amount = parseMoney(numeric);
  if (amount == null) return { ok: false as const, amount: null };
  return { ok: true as const, amount };
}

function optionalText(value: string) {
  const t = sanitizeStagedField(value);
  return t || null;
}

export function validateStagedItem(item: StagedMenuItem): StagedMenuItem {
  const errors: string[] = [];
  const warnings: string[] = [...item.warnings];

  const category = sanitizeStagedField(item.category);
  const name = sanitizeStagedField(item.name);
  if (!category) errors.push("კატეგორია ცარიელია");
  if (!name) errors.push("დასახელება ცარიელია");

  const price = moneyFieldLabel(item.price);
  const glass = moneyFieldLabel(item.glass_price);
  const bottle = moneyFieldLabel(item.bottle_price);
  if (!price.ok) errors.push("ფასი არასწორია");
  if (!glass.ok) errors.push("ჭიქის ფასი არასწორია");
  if (!bottle.ok) errors.push("ბოთლის ფასი არასწორია");

  const lane = resolveLane(item.lane, category);
  const hasAnyPrice =
    (price.amount != null && price.amount > 0) ||
    (glass.amount != null && glass.amount > 0) ||
    (bottle.amount != null && bottle.amount > 0);

  if (lane === "bar") {
    if (!hasAnyPrice) {
      errors.push("სასმელს სჭირდება ჭიქის, ბოთლის ან საბაზისო ფასი");
      warnings.push("ფასი ფაილში არ ჩანს — შეავსეთ Preview-ში");
    } else if (glass.amount == null && bottle.amount == null) {
      warnings.push("სასმელს ურჩევნია ჭიქის ან ბოთლის ფასი");
    }
  } else if (!hasAnyPrice) {
    warnings.push("ფასი ფაილში არ ჩანს — შეავსეთ ან დარჩება 0 ₾");
  }

  const description = sanitizeStagedDescription(item.description);
  const ingredients = sanitizeStagedField(item.ingredients);

  if (item.confidence != null && item.confidence < 0.7) {
    warnings.push("დაბალი თავდაჯერებულობა — გადაამოწმეთ");
  }

  const calories = extractNumericString(item.calories);
  const protein = extractNumericString(item.protein);
  const carbs = extractNumericString(item.carbs);
  const fat = extractNumericString(item.fat);
  const prep_minutes = extractNumericString(item.prep_minutes);

  for (const [label, raw] of [
    ["კალორიები", calories],
    ["ცილები", protein],
    ["ნახშირწყლები", carbs],
    ["ცხიმები", fat],
  ] as const) {
    if (!raw) continue;
    if (parseNutritionInput(raw) == null) {
      errors.push(`${label} არასწორია`);
    }
  }

  if (prep_minutes && parsePrepMinutes(prep_minutes) == null) {
    errors.push("მომზადების დრო არასწორია");
  }

  const recipeCell = sanitizeRecipeCell(item.recipe);
  const recipeParsed = parseRecipeLines(recipeCell);
  if (recipeCell && recipeParsed.lines.length === 0) {
    errors.push("რეცეპტურა ვერ წაიკითხა (ფორმატი: სახელი | რაოდენობა | g/ml/pcs)");
  } else if (recipeParsed.invalid > 0) {
    warnings.push(
      `რეცეპტურაში ${recipeParsed.invalid} ხაზი გამოტოვებულია — გადაამოწმეთ`,
    );
  }

  const pairings = parsePairingNames(item.pairings).join(", ");

  const uniqueWarnings = [
    ...new Set(warnings.map((w) => sanitizeStagedField(w)).filter(Boolean)),
  ];
  const uniqueErrors = [...new Set(errors)];
  const needsReview =
    uniqueErrors.length > 0 ||
    uniqueWarnings.length > 0 ||
    (item.confidence != null && item.confidence < 0.75);

  return {
    ...item,
    category,
    category_en: sanitizeStagedField(item.category_en),
    category_ru: sanitizeStagedField(item.category_ru),
    name,
    name_en: sanitizeStagedField(item.name_en),
    name_ru: sanitizeStagedField(item.name_ru),
    description,
    description_en: sanitizeStagedDescription(item.description_en),
    description_ru: sanitizeStagedDescription(item.description_ru),
    price: extractNumericString(item.price) || sanitizeStagedField(item.price),
    glass_price:
      extractNumericString(item.glass_price) ||
      sanitizeStagedField(item.glass_price),
    bottle_price:
      extractNumericString(item.bottle_price) ||
      sanitizeStagedField(item.bottle_price),
    prep_minutes,
    ingredients,
    allergens: sanitizeStagedField(item.allergens),
    calories,
    protein,
    carbs,
    fat,
    recipe: recipeCell,
    pairings,
    errors: uniqueErrors,
    warnings: uniqueWarnings,
    needsReview,
  };
}

export function createStagedItem(
  partial: Partial<StagedMenuItem> & {
    category?: string;
    name?: string;
  },
): StagedMenuItem {
  const seedWarnings = [...(partial.warnings ?? [])];
  if (partial.needsReview && seedWarnings.length === 0) {
    seedWarnings.push("ბუნდოვანი ამოღება — გადაამოწმეთ");
  }
  const base: StagedMenuItem = {
    clientId: partial.clientId ?? newClientId(),
    include: partial.include ?? true,
    lane: partial.lane ?? "auto",
    category: sanitizeStagedField(partial.category ?? ""),
    category_en: sanitizeStagedField(partial.category_en ?? ""),
    category_ru: sanitizeStagedField(partial.category_ru ?? ""),
    name: sanitizeStagedField(partial.name ?? ""),
    name_en: sanitizeStagedField(partial.name_en ?? ""),
    name_ru: sanitizeStagedField(partial.name_ru ?? ""),
    description: sanitizeStagedDescription(partial.description ?? ""),
    description_en: sanitizeStagedDescription(partial.description_en ?? ""),
    description_ru: sanitizeStagedDescription(partial.description_ru ?? ""),
    price: sanitizeStagedField(partial.price ?? ""),
    glass_price: sanitizeStagedField(partial.glass_price ?? ""),
    bottle_price: sanitizeStagedField(partial.bottle_price ?? ""),
    prep_minutes: sanitizeStagedField(partial.prep_minutes ?? ""),
    ingredients: sanitizeStagedField(partial.ingredients ?? ""),
    allergens: sanitizeStagedField(partial.allergens ?? ""),
    calories: sanitizeStagedField(partial.calories ?? ""),
    protein: sanitizeStagedField(partial.protein ?? ""),
    carbs: sanitizeStagedField(partial.carbs ?? ""),
    fat: sanitizeStagedField(partial.fat ?? ""),
    recipe: sanitizeRecipeCell(partial.recipe ?? ""),
    pairings: sanitizeRecipeCell(partial.pairings ?? ""),
    is_available: partial.is_available ?? true,
    needsReview: false,
    warnings: seedWarnings,
    errors: partial.errors ?? [],
    confidence: partial.confidence ?? null,
    sourceRow: partial.sourceRow ?? null,
  };
  return validateStagedItem(base);
}

export function revalidateStagedItems(items: StagedMenuItem[]) {
  return items.map((item) => validateStagedItem(item));
}

export function stagedToCommitItem(row: StagedMenuItem): MenuImportCommitItem {
  const lane = resolveLane(row.lane, row.category);
  return {
    lane,
    category: row.category.trim(),
    category_en: optionalText(row.category_en),
    category_ru: optionalText(row.category_ru),
    name: row.name.trim(),
    name_en: optionalText(row.name_en),
    name_ru: optionalText(row.name_ru),
    description: row.description.trim(),
    description_en: optionalText(row.description_en),
    description_ru: optionalText(row.description_ru),
    ...normalizeDishPrices({
      price: moneyFieldLabel(row.price).amount,
      glass_price: moneyFieldLabel(row.glass_price).amount,
      bottle_price: moneyFieldLabel(row.bottle_price).amount,
    }),
    prep_minutes: parsePrepMinutes(extractNumericString(row.prep_minutes) || null),
    ingredients: parseIngredientList(row.ingredients),
    allergens: parseAllergenList(row.allergens),
    calories: parseNutritionInput(extractNumericString(row.calories) || null),
    protein: parseNutritionInput(extractNumericString(row.protein) || null),
    carbs: parseNutritionInput(extractNumericString(row.carbs) || null),
    fat: parseNutritionInput(extractNumericString(row.fat) || null),
    is_available: row.is_available,
    recipe: parseRecipeLines(row.recipe).lines,
    pairing_names: parsePairingNames(row.pairings).filter(
      (name) => name.toLocaleLowerCase("ka") !== row.name.trim().toLocaleLowerCase("ka"),
    ),
  };
}
