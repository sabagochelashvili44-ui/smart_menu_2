import * as XLSX from "xlsx";
import {
  extractNumericString,
  looksLatinName,
  looksLikeSectionHeader,
  sanitizeStagedDescription,
  sanitizeStagedField,
} from "@/lib/menu-import/sanitize";
import {
  dishNameKey,
  formatRecipeCell,
  parsePairingNames,
  recipeLineFromParts,
  sanitizeRecipeCell,
} from "@/lib/menu-import/recipe-pairings";
import {
  createStagedItem,
  normalizeLane,
} from "@/lib/menu-import/validate";
import type {
  MenuImportParseResult,
  StagedMenuItem,
} from "@/lib/menu-import/types";

const HEADER_ALIASES: Record<string, string> = {
  category: "category",
  section: "category",
  group: "category",
  კატეგორია: "category",
  категория: "category",
  categoryen: "category_en",
  categoryru: "category_ru",
  კატეგორიაen: "category_en",
  კატეგორიაru: "category_ru",
  name: "name",
  itemname: "name",
  item: "name",
  dish: "name",
  dishname: "name",
  menuitem: "name",
  product: "name",
  productname: "name",
  title: "name",
  დასახელება: "name",
  სახელი: "name",
  блюдо: "name",
  название: "name",
  nameen: "name_en",
  namen: "name_en",
  englishname: "name_en",
  nameru: "name_ru",
  russianname: "name_ru",
  description: "description",
  desc: "description",
  servingnotes: "description",
  notes: "description",
  note: "description",
  details: "description",
  აღწერა: "description",
  описание: "description",
  descriptionen: "description_en",
  descriptionru: "description_ru",
  price: "price",
  cost: "price",
  amount: "price",
  ფასი: "price",
  цена: "price",
  glassprice: "glass_price",
  glass: "glass_price",
  ჭიქა: "glass_price",
  ჭიქისფასი: "glass_price",
  bottleprice: "bottle_price",
  bottle: "bottle_price",
  ბოთლი: "bottle_price",
  ბოთლისფასი: "bottle_price",
  prepminutes: "prep_minutes",
  prep: "prep_minutes",
  preptime: "prep_minutes",
  minutes: "prep_minutes",
  მომზადებისდრო: "prep_minutes",
  ingredients: "ingredients",
  ingredient: "ingredients",
  ინგრედიენტები: "ingredients",
  allergens: "allergens",
  allergen: "allergens",
  ალერგენები: "allergens",
  calories: "calories",
  calorie: "calories",
  kcal: "calories",
  კალორიები: "calories",
  protein: "protein",
  proteins: "protein",
  ცილები: "protein",
  carbs: "carbs",
  carb: "carbs",
  carbohydrates: "carbs",
  ნახშირწყლები: "carbs",
  fat: "fat",
  fats: "fat",
  ცხიმები: "fat",
  available: "available",
  isavailable: "available",
  availability: "available",
  მარაგი: "available",
  lane: "lane",
  type: "lane",
  ტიპი: "lane",
  recipe: "recipe",
  recipes: "recipe",
  recette: "recipe",
  რეცეპტი: "recipe",
  რეცეპტურა: "recipe",
  შიდარეცეპტურა: "recipe",
  pairing: "pairings",
  pairings: "pairings",
  companions: "pairings",
  suggested: "pairings",
  suggestwith: "pairings",
  შესათავაზებელი: "pairings",
  ერთად: "pairings",
};

/** Strip punctuation/units so "Price ($)", "Calories (kcal)", "Item Name" match. */
function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[$€£₾%#]/g, " ")
    .replace(/[_./\\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+/g, ""); // compact key for alias lookup
}

function resolveHeaderField(raw: unknown): string | null {
  const key = normalizeHeader(raw);
  if (!key || key === "#" || key === "no" || key === "nr" || key === "id") {
    return null;
  }
  if (HEADER_ALIASES[key]) return HEADER_ALIASES[key];

  // Fuzzy contains for common English menu export headers.
  if (/(itemname|dishname|menuitem|productname|^name$|itemtitle)/.test(key)) {
    return "name";
  }
  if (/^price|unitprice|saleprice|itemprice/.test(key)) return "price";
  if (/glass/.test(key) && /price|cost/.test(key)) return "glass_price";
  if (/bottle/.test(key) && /price|cost/.test(key)) return "bottle_price";
  if (/serving|note|desc|detail/.test(key)) return "description";
  if (/calor|kcal/.test(key)) return "calories";
  if (/protein/.test(key)) return "protein";
  if (/carb/.test(key)) return "carbs";
  if (/^fat|fats$|fatg/.test(key)) return "fat";
  if (/ingredient/.test(key)) return "ingredients";
  if (/allergen/.test(key)) return "allergens";
  if (/categor|section|group/.test(key)) return "category";
  if (/prep|minute|cooktime/.test(key)) return "prep_minutes";
  if (/recipe|რეცეპტ/.test(key)) return "recipe";
  if (/pair|companion|suggest|შესათავაზ|ერთად/.test(key)) return "pairings";
  return null;
}

function mapHeaders(rawHeaders: unknown[]) {
  const map = new Map<number, string>();
  const unknown: string[] = [];
  rawHeaders.forEach((header, index) => {
    const label = String(header ?? "").trim();
    if (!label) return;
    const mapped = resolveHeaderField(header);
    if (mapped) map.set(index, mapped);
    else if (!/^#+$/.test(label) && normalizeHeader(header) !== "") {
      unknown.push(label);
    }
  });
  return { map, unknown };
}

function headerScore(rawHeaders: unknown[]) {
  const { map } = mapHeaders(rawHeaders);
  const fields = new Set(map.values());
  let score = fields.size;
  if (fields.has("name")) score += 8;
  if (fields.has("price") || fields.has("glass_price") || fields.has("bottle_price")) {
    score += 4;
  }
  if (fields.has("category")) score += 3;
  if (fields.has("calories") || fields.has("description")) score += 1;
  return score;
}

function findHeaderRow(rows: unknown[][]) {
  let bestIndex = 0;
  let bestScore = -1;
  const limit = Math.min(rows.length, 12);
  for (let i = 0; i < limit; i += 1) {
    const score = headerScore(rows[i] ?? []);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  return { headerIndex: bestIndex, score: bestScore };
}

function cell(row: unknown[], index: number | undefined) {
  if (index == null) return "";
  const value = row[index];
  if (value == null) return "";
  return String(value).trim();
}

function parseAvailable(value: string) {
  const raw = value.trim().toLowerCase();
  if (!raw) return true;
  if (
    ["0", "false", "no", "n", "არა", "out", "sold out", "ამოიწურა"].includes(
      raw,
    )
  ) {
    return false;
  }
  return true;
}

function shouldSkipSheet(name: string) {
  return /^(instructions?|ინსტრუქცია|readme|წესები|_lists)$/i.test(
    name.trim(),
  );
}

const RECIPE_HEADER_ALIASES: Record<string, string> = {
  dishname: "dish_name",
  dish: "dish_name",
  name: "dish_name",
  itemname: "dish_name",
  კერძი: "dish_name",
  დასახელება: "dish_name",
  ingredient: "ingredient",
  ingredientname: "ingredient",
  ინგრედიენტი: "ingredient",
  quantity: "quantity",
  qty: "quantity",
  რაოდენობა: "quantity",
  unit: "unit",
  ერთეული: "unit",
  costperunit: "cost_per_unit",
  cost: "cost_per_unit",
  ფასი: "cost_per_unit",
  stockqty: "stock_qty",
  stock: "stock_qty",
  მარაგი: "stock_qty",
};

const PAIRING_HEADER_ALIASES: Record<string, string> = {
  dishname: "dish_name",
  dish: "dish_name",
  name: "dish_name",
  from: "dish_name",
  კერძი: "dish_name",
  დასახელება: "dish_name",
  pairingname: "pairing_name",
  pairing: "pairing_name",
  companion: "pairing_name",
  to: "pairing_name",
  შესათავაზებელი: "pairing_name",
};

function resolveAliasedHeader(
  raw: unknown,
  aliases: Record<string, string>,
): string | null {
  const key = normalizeHeader(raw);
  if (!key) return null;
  return aliases[key] ?? null;
}

function mapAliasedHeaders(
  rawHeaders: unknown[],
  aliases: Record<string, string>,
) {
  const map = new Map<number, string>();
  const used = new Set<string>();
  rawHeaders.forEach((header, index) => {
    const mapped = resolveAliasedHeader(header, aliases);
    if (!mapped || used.has(mapped)) return;
    used.add(mapped);
    map.set(index, mapped);
  });
  return map;
}

function classifySheet(
  sheetName: string,
  rows: unknown[][],
): "menu" | "recipe" | "pairings" | "skip" {
  if (shouldSkipSheet(sheetName)) return "skip";
  const n = sheetName.trim().toLowerCase();
  if (/რეცეპტ|recipe/.test(n)) return "recipe";
  if (/ერთად|pairing|შესათავაზ/.test(n)) return "pairings";
  if (/მენიუ|^menu$/.test(n)) return "menu";

  const { headerIndex } = findHeaderRow(rows);
  const { map } = mapHeaders(rows[headerIndex] ?? []);
  const fields = new Set(map.values());
  const recipeMap = mapAliasedHeaders(
    rows[headerIndex] ?? [],
    RECIPE_HEADER_ALIASES,
  );
  const recipeFields = new Set(recipeMap.values());
  if (
    recipeFields.has("ingredient") &&
    recipeFields.has("quantity") &&
    recipeFields.has("unit") &&
    !fields.has("price") &&
    !fields.has("glass_price")
  ) {
    return "recipe";
  }
  const pairingMap = mapAliasedHeaders(
    rows[headerIndex] ?? [],
    PAIRING_HEADER_ALIASES,
  );
  if (pairingMap.size >= 2 && [...pairingMap.values()].includes("pairing_name")) {
    return "pairings";
  }
  return "menu";
}

function auxHeaderIndex(
  rows: unknown[][],
  aliases: Record<string, string>,
) {
  let best = 0;
  let bestScore = -1;
  const limit = Math.min(rows.length, 12);
  for (let i = 0; i < limit; i += 1) {
    const score = mapAliasedHeaders(rows[i] ?? [], aliases).size;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return { headerIndex: best, score: bestScore };
}

function parseRecipeAuxSheet(rows: unknown[][]) {
  const recipes = new Map<string, ReturnType<typeof recipeLineFromParts>[]>();
  const { headerIndex, score } = auxHeaderIndex(rows, RECIPE_HEADER_ALIASES);
  if (score < 3) return recipes;
  const map = mapAliasedHeaders(rows[headerIndex] ?? [], RECIPE_HEADER_ALIASES);
  const reverse = new Map<string, number>();
  map.forEach((field, index) => {
    if (!reverse.has(field)) reverse.set(field, index);
  });
  if (!reverse.has("dish_name") || !reverse.has("ingredient")) return recipes;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const dish = sanitizeStagedField(cell(row, reverse.get("dish_name")));
    const ingredient = sanitizeStagedField(cell(row, reverse.get("ingredient")));
    if (!dish || !ingredient) continue;
    if (/^(დასახელება|name|კერძი|dish_name)$/i.test(dish)) continue;
    const line = recipeLineFromParts({
      name: ingredient,
      quantity: cell(row, reverse.get("quantity")),
      unit: cell(row, reverse.get("unit")),
      cost_per_unit: cell(row, reverse.get("cost_per_unit")),
      stock_qty: cell(row, reverse.get("stock_qty")),
    });
    if (!line) continue;
    const key = dishNameKey(dish);
    const list = recipes.get(key) ?? [];
    list.push(line);
    recipes.set(key, list);
  }
  return recipes;
}

function parsePairingAuxSheet(rows: unknown[][]) {
  const pairings = new Map<string, string[]>();
  const { headerIndex, score } = auxHeaderIndex(rows, PAIRING_HEADER_ALIASES);
  if (score < 2) return pairings;
  const map = mapAliasedHeaders(rows[headerIndex] ?? [], PAIRING_HEADER_ALIASES);
  const reverse = new Map<string, number>();
  map.forEach((field, index) => {
    if (!reverse.has(field)) reverse.set(field, index);
  });
  if (!reverse.has("dish_name") || !reverse.has("pairing_name")) return pairings;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const dish = sanitizeStagedField(cell(row, reverse.get("dish_name")));
    const companion = sanitizeStagedField(
      cell(row, reverse.get("pairing_name")),
    );
    if (!dish || !companion) continue;
    if (/^(დასახელება|name|კერძი|dish_name)$/i.test(dish)) continue;
    const key = dishNameKey(dish);
    const list = pairings.get(key) ?? [];
    if (!list.includes(companion)) list.push(companion);
    pairings.set(key, list);
  }
  return pairings;
}

function mergeAuxiliaryData(
  items: StagedMenuItem[],
  recipes: Map<string, ReturnType<typeof recipeLineFromParts>[]>,
  pairings: Map<string, string[]>,
) {
  return items.map((item) => {
    const keys = [dishNameKey(item.name), dishNameKey(item.name_en)].filter(
      Boolean,
    );
    const recipeLines = keys.flatMap((key) => recipes.get(key) ?? []).filter(
      (line): line is NonNullable<typeof line> => Boolean(line),
    );
    const companions = keys.flatMap((key) => pairings.get(key) ?? []);
    const recipeCell = [
      item.recipe,
      recipeLines.length ? formatRecipeCell(recipeLines) : "",
    ]
      .filter(Boolean)
      .join("\n");
    const pairingCell = [...parsePairingNames(item.pairings), ...companions]
      .filter((name, index, all) => all.indexOf(name) === index)
      .join(", ");
    if (recipeCell === item.recipe && pairingCell === item.pairings) return item;
    return createStagedItem({
      ...item,
      recipe: recipeCell,
      pairings: pairingCell,
    });
  });
}

function rowsFromSheet(sheet: XLSX.WorkSheet) {
  return XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(
    sheet,
    {
      header: 1,
      defval: "",
      raw: false,
    },
  ) as unknown[][];
}

function parseSheetRows(
  rows: unknown[][],
  sheetLabel: string,
): MenuImportParseResult {
  const fileWarnings: string[] = [];
  if (rows.length < 2) {
    return { items: [], fileWarnings: [] };
  }

  const { headerIndex, score } = findHeaderRow(rows);
  if (score < 8) {
    return {
      items: [],
      fileWarnings: sheetLabel
        ? [`${sheetLabel}: სათაურის სვეტები ვერ ამოვიცანი.`]
        : [],
    };
  }

  const { map, unknown } = mapHeaders(rows[headerIndex] ?? []);
  if (unknown.length) {
    fileWarnings.push(
      `უცნობი სვეტები იგნორირდება: ${unknown.slice(0, 8).join(", ")}`,
    );
  }

  const reverse = new Map<string, number>();
  map.forEach((field, index) => {
    if (!reverse.has(field)) reverse.set(field, index);
  });

  if (!reverse.has("name")) {
    return {
      items: [],
      fileWarnings: [
        ...fileWarnings,
        "სავალდებულო სვეტი „name / დასახელება / Item Name“ ვერ მოიძებნა.",
      ],
    };
  }

  const items: StagedMenuItem[] = [];
  let currentCategory = "";

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const name = sanitizeStagedField(cell(row, reverse.get("name")));
    let category = sanitizeStagedField(cell(row, reverse.get("category")));
    const priceRaw = cell(row, reverse.get("price"));
    const glassRaw = cell(row, reverse.get("glass_price"));
    const bottleRaw = cell(row, reverse.get("bottle_price"));
    const price = extractNumericString(priceRaw);
    const glass_price = extractNumericString(glassRaw);
    const bottle_price = extractNumericString(bottleRaw);
    const description = sanitizeStagedDescription(
      cell(row, reverse.get("description")),
    );
    const ingredients = sanitizeStagedField(
      cell(row, reverse.get("ingredients")),
    );
    const allergens = sanitizeStagedField(cell(row, reverse.get("allergens")));
    const hasPrice = Boolean(price || glass_price || bottle_price);

    const blank =
      !name &&
      !category &&
      !description &&
      !hasPrice &&
      !ingredients &&
      !allergens;
    if (blank) continue;

    if (category && !name && !hasPrice) {
      currentCategory = category;
      continue;
    }

    const calories = extractNumericString(cell(row, reverse.get("calories")));
    const protein = extractNumericString(cell(row, reverse.get("protein")));
    if (/^(დასახელება|name|სახელი|dish_name)$/i.test(name)) continue;

    if (
      name &&
      !category &&
      !hasPrice &&
      !description &&
      !ingredients &&
      !calories &&
      !protein &&
      looksLikeSectionHeader(name, false)
    ) {
      currentCategory = name;
      continue;
    }

    if (!category) category = currentCategory;
    if (category) currentCategory = category;

    let name_en = sanitizeStagedField(cell(row, reverse.get("name_en")));
    if (!name_en && looksLatinName(name)) name_en = name;

    items.push(
      createStagedItem({
        category,
        category_en: sanitizeStagedField(cell(row, reverse.get("category_en"))),
        category_ru: sanitizeStagedField(cell(row, reverse.get("category_ru"))),
        name,
        name_en,
        name_ru: sanitizeStagedField(cell(row, reverse.get("name_ru"))),
        description,
        description_en: sanitizeStagedDescription(
          cell(row, reverse.get("description_en")),
        ),
        description_ru: sanitizeStagedDescription(
          cell(row, reverse.get("description_ru")),
        ),
        price,
        glass_price,
        bottle_price,
        prep_minutes: extractNumericString(
          cell(row, reverse.get("prep_minutes")),
        ),
        ingredients,
        allergens,
        calories,
        protein,
        carbs: extractNumericString(cell(row, reverse.get("carbs"))),
        fat: extractNumericString(cell(row, reverse.get("fat"))),
        recipe: sanitizeRecipeCell(cell(row, reverse.get("recipe"))),
        pairings: sanitizeRecipeCell(cell(row, reverse.get("pairings"))),
        is_available: parseAvailable(cell(row, reverse.get("available"))),
        lane: normalizeLane(cell(row, reverse.get("lane"))),
        sourceRow: i + 1,
      }),
    );
  }

  return { items, fileWarnings };
}

export function parseTabularMenuFile(
  buffer: ArrayBuffer,
  fileName: string,
): MenuImportParseResult {
  // SheetJS otherwise decodes BOM-less UTF-8 CSV bytes as Latin-1.
  let workbook: XLSX.WorkBook;
  if (/\.csv$/i.test(fileName)) {
    let text: string | null = null;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
    catch { /* Leave UTF-16 BOMs and older encodings to SheetJS. */ }
    workbook = text == null ? XLSX.read(buffer, { type: "array" }) : XLSX.read(text, { type: "string" });
  } else {
    workbook = XLSX.read(buffer, { type: "array" });
  }
  if (!workbook.SheetNames.length) {
    return { items: [], fileWarnings: ["ფაილში ცხრილი ვერ მოიძებნა."] };
  }

  let items: StagedMenuItem[] = [];
  const fileWarnings: string[] = [];
  const recipes = new Map<
    string,
    ReturnType<typeof recipeLineFromParts>[]
  >();
  const pairings = new Map<string, string[]>();

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = rowsFromSheet(sheet);
    const kind = classifySheet(sheetName, rows);
    if (kind === "skip") continue;
    if (kind === "recipe") {
      const parsed = parseRecipeAuxSheet(rows);
      parsed.forEach((lines, key) => {
        const current = recipes.get(key) ?? [];
        recipes.set(key, [...current, ...lines]);
      });
      continue;
    }
    if (kind === "pairings") {
      const parsed = parsePairingAuxSheet(rows);
      parsed.forEach((names, key) => {
        const current = pairings.get(key) ?? [];
        for (const name of names) {
          if (!current.includes(name)) current.push(name);
        }
        pairings.set(key, current);
      });
      continue;
    }
    const parsed = parseSheetRows(rows, sheetName);
    items.push(...parsed.items);
    fileWarnings.push(...parsed.fileWarnings);
  }

  items = mergeAuxiliaryData(items, recipes, pairings);

  if (!items.length) {
    fileWarnings.push(
      "მოქმედი სტრიქონი ვერ მოიძებნა. სვეტები უნდა შეიცავდეს დასახელებას (Item Name / name).",
    );
  } else {
    fileWarnings.push(
      `წაკითხულია ${items.length} პოზიცია (${fileName}). ბაზაში ჯერ არაფერი ჩაიწერა.`,
    );
  }

  return { items, fileWarnings };
}

export function parsePlainTextMenu(text: string): MenuImportParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) {
    return { items: [], fileWarnings: ["ტექსტი ცარიელია."] };
  }

  // Heuristic line: Category | Name | Price  OR  Name - Price
  const items: StagedMenuItem[] = [];
  let currentCategory = "";
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // Likely section header: short, no digits price pattern, all caps or ends without price
    const priceMatch = line.match(
      /(.+?)\s+[-–—]?\s*(\d+[.,]?\d*)\s*(?:₾|gel|lari)?$/i,
    );
    if (!priceMatch && line.length <= 40 && !/\d/.test(line)) {
      currentCategory = line;
      continue;
    }
    if (priceMatch) {
      items.push(
        createStagedItem({
          category: currentCategory,
          name: sanitizeStagedField(priceMatch[1]),
          price: sanitizeStagedField(priceMatch[2].replace(",", ".")),
          sourceRow: i + 1,
          needsReview: !currentCategory,
        }),
      );
      continue;
    }
    items.push(
      createStagedItem({
        category: currentCategory,
        name: sanitizeStagedField(line),
        sourceRow: i + 1,
        needsReview: true,
        warnings: ["ტექსტური სტრიქონი ბუნდოვანია — გადაამოწმეთ"],
      }),
    );
  }

  return {
    items,
    fileWarnings: [
      `ტექსტიდან ამოღებულია ${items.length} სტრიქონი. ბაზაში ჯერ არაფერი ჩაიწერა.`,
    ],
  };
}

export function buildMenuImportTemplateCsv() {
  const header = [
    "category",
    "category_en",
    "category_ru",
    "name",
    "name_en",
    "name_ru",
    "description",
    "description_en",
    "description_ru",
    "price",
    "glass_price",
    "bottle_price",
    "prep_minutes",
    "ingredients",
    "allergens",
    "calories",
    "protein",
    "carbs",
    "fat",
    "available",
    "lane",
    "recipe",
    "pairings",
  ];
  const samples = [
    [
      "ცხელი კერძები",
      "Hot dishes",
      "Горячие блюда",
      "ხინკალი",
      "Khinkali",
      "Хинкали",
      "ხორცით, 5 ცალი",
      "With meat, 5 pieces",
      "С мясом, 5 шт.",
      "12",
      "",
      "",
      "20",
      "ცომი, ხორცი, სანელებლები",
      "გლუტენი",
      "450",
      "28",
      "42",
      "14",
      "yes",
      "food",
      "ცომი | 80 | g | 0.01 | 5000; ხორცი | 50 | g | 0.08 | 3000",
      "საფერავი",
    ],
    [
      "ღვინო",
      "Wine",
      "Вино",
      "საფერავი",
      "Saperavi",
      "Саперави",
      "მშრალი წითელი",
      "Dry red wine",
      "Сухое красное",
      "",
      "8",
      "45",
      "",
      "ყურძენი",
      "სულფიტები",
      "85",
      "0",
      "3",
      "0",
      "yes",
      "bar",
      "ყურძნის ღვინო | 150 | ml | 0.04 | 20000",
      "ხინკალი",
    ],
  ];
  const lines = [header, ...samples].map((row) =>
    row
      .map((cell) => {
        const value = String(cell);
        if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
        return value;
      })
      .join(","),
  );
  return `\uFEFF${lines.join("\n")}\n`;
}
