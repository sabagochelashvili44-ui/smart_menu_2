import { isRecipeUnit, type RecipeInputLine } from "@/lib/dish-recipes";
import { sanitizeStagedField } from "@/lib/menu-import/sanitize";

const UNIT_ALIASES: Record<string, "g" | "ml" | "pcs"> = {
  g: "g",
  gr: "g",
  gram: "g",
  grams: "g",
  გ: "g",
  გრ: "g",
  გრამი: "g",
  ml: "ml",
  mil: "ml",
  л: "ml",
  მლ: "ml",
  მილილიტრი: "ml",
  pcs: "pcs",
  pc: "pcs",
  piece: "pcs",
  pieces: "pcs",
  ც: "pcs",
  ცალი: "pcs",
  шт: "pcs",
};

export function sanitizeRecipeCell(value: unknown): string {
  if (value == null) return "";
  if (Array.isArray(value)) {
    return value
      .map((part) => sanitizeRecipeCell(part))
      .filter(Boolean)
      .join("\n");
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const name = sanitizeStagedField(record.name ?? record.ingredient ?? "");
    const quantity = sanitizeStagedField(record.quantity ?? record.qty ?? "");
    const unit = sanitizeStagedField(record.unit ?? "");
    const cost = sanitizeStagedField(
      record.cost_per_unit ?? record.cost ?? "",
    );
    const stock = sanitizeStagedField(record.stock_qty ?? record.stock ?? "");
    if (name && quantity && unit) {
      return [name, quantity, unit, cost, stock].join(" | ");
    }
    return "";
  }
  return String(value).replace(/\r\n/g, "\n").trim();
}

function normalizeUnit(raw: string) {
  const key = raw.trim().toLowerCase().replace(/\./g, "");
  return UNIT_ALIASES[key] ?? (isRecipeUnit(key) ? key : null);
}

function splitRecipeRows(cell: string) {
  return cell
    .split(/\n|;/)
    .map((row) => row.trim())
    .filter(Boolean);
}

export function parsePairingNames(value: unknown): string[] {
  const raw = sanitizeRecipeCell(value);
  if (!raw) return [];
  const names = raw
    .split(/,|;|\n/)
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

export function parseRecipeLines(value: unknown): {
  lines: RecipeInputLine[];
  invalid: number;
} {
  const cell = sanitizeRecipeCell(value);
  if (!cell) return { lines: [], invalid: 0 };

  const lines: RecipeInputLine[] = [];
  let invalid = 0;

  for (const row of splitRecipeRows(cell)) {
    const pipe = row.split("|").map((part) => part.trim());
    let name = "";
    let quantityRaw = "";
    let unitRaw = "";
    let costRaw = "";
    let stockRaw = "";

    if (pipe.length >= 3) {
      [name, quantityRaw, unitRaw, costRaw = "", stockRaw = ""] = pipe;
    } else {
      const compact = row.match(
        /^(.+?)\s*[:]\s*(-?\d+(?:[.,]\d+)?)\s*([A-Za-zა-ჰ]+)\s*$/u,
      );
      if (compact) {
        name = compact[1].trim();
        quantityRaw = compact[2];
        unitRaw = compact[3];
      }
    }

    const unit = normalizeUnit(unitRaw);
    const quantity = Number(String(quantityRaw).replace(",", "."));
    if (!name || !unit || !Number.isFinite(quantity) || quantity <= 0) {
      invalid += 1;
      continue;
    }

    const cost = costRaw.trim() === "" ? null : Number(costRaw.replace(",", "."));
    const stock =
      stockRaw.trim() === "" ? null : Number(stockRaw.replace(",", "."));

    lines.push({
      name,
      unit,
      quantity,
      cost_per_unit:
        cost != null && Number.isFinite(cost) && cost >= 0 ? cost : null,
      stock_qty:
        stock != null && Number.isFinite(stock) && stock >= 0 ? stock : null,
    });
  }

  return { lines, invalid };
}

export function dishNameKey(value: string) {
  return value.trim().toLocaleLowerCase("ka");
}

export function recipeLineFromParts(input: {
  name: unknown;
  quantity: unknown;
  unit: unknown;
  cost_per_unit?: unknown;
  stock_qty?: unknown;
}): RecipeInputLine | null {
  const name = sanitizeStagedField(input.name);
  const unit = normalizeUnit(sanitizeStagedField(input.unit) || "");
  const quantity = Number(
    String(input.quantity ?? "")
      .trim()
      .replace(",", "."),
  );
  if (!name || !unit || !Number.isFinite(quantity) || quantity <= 0) {
    return null;
  }
  const costRaw = sanitizeStagedField(input.cost_per_unit ?? "");
  const stockRaw = sanitizeStagedField(input.stock_qty ?? "");
  const cost = costRaw === "" ? null : Number(costRaw.replace(",", "."));
  const stock = stockRaw === "" ? null : Number(stockRaw.replace(",", "."));
  return {
    name,
    unit,
    quantity,
    cost_per_unit: cost != null && Number.isFinite(cost) && cost >= 0 ? cost : null,
    stock_qty:
      stock != null && Number.isFinite(stock) && stock >= 0 ? stock : null,
  };
}

export function formatRecipeCell(lines: RecipeInputLine[]): string {
  return lines
    .map((line) =>
      [
        line.name,
        line.quantity,
        line.unit,
        line.cost_per_unit ?? "",
        line.stock_qty ?? "",
      ].join(" | "),
    )
    .join("\n");
}
