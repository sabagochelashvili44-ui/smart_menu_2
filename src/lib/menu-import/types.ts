/**
 * Staging shape mirrors the manual admin DishDraft template (food + drink).
 * Image upload stays admin-only; recipe + pairings come from Excel cells.
 */
export type MenuImportLane = "food" | "bar" | "auto";

export type StagedMenuItem = {
  clientId: string;
  include: boolean;
  /** food | bar — auto resolves from category name when "auto" */
  lane: MenuImportLane;
  category: string;
  category_en: string;
  category_ru: string;
  name: string;
  name_en: string;
  name_ru: string;
  description: string;
  description_en: string;
  description_ru: string;
  /** Food base price */
  price: string;
  glass_price: string;
  bottle_price: string;
  prep_minutes: string;
  ingredients: string;
  allergens: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  /** Kitchen recipe lines: `name | qty | unit | cost | stock` separated by ; or newline */
  recipe: string;
  /** Suggested companions by dish name (comma-separated). Resolved to IDs on confirm. */
  pairings: string;
  is_available: boolean;
  needsReview: boolean;
  warnings: string[];
  errors: string[];
  confidence?: number | null;
  sourceRow?: number | null;
};

export type MenuImportParseResult = {
  items: StagedMenuItem[];
  fileWarnings: string[];
};

/** Payload sent to commit — maps 1:1 into saveAdminDish after category resolve. */
export type MenuImportCommitItem = {
  lane: "food" | "bar";
  category: string;
  category_en: string | null;
  category_ru: string | null;
  name: string;
  name_en: string | null;
  name_ru: string | null;
  description: string;
  description_en: string | null;
  description_ru: string | null;
  price: number | null;
  glass_price: number | null;
  bottle_price: number | null;
  prep_minutes: number | null;
  ingredients: string[];
  allergens: string[];
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  is_available: boolean;
  recipe: Array<{
    name: string;
    unit: string;
    quantity: number;
    cost_per_unit?: number | null;
    stock_qty?: number | null;
  }>;
  pairing_names: string[];
};

export const MENU_IMPORT_COLUMNS = [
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
] as const;

export type MenuImportColumn = (typeof MENU_IMPORT_COLUMNS)[number];
