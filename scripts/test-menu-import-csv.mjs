import * as XLSX from "xlsx";
import { parseTabularMenuFile } from "../src/lib/menu-import/parse-tabular.ts";

const rows = [
  ["Ujamaa Restaurant Menu"],
  [
    "#",
    "Item Name",
    "Price ($)",
    "Serving Notes",
    "Calories (kcal)",
    "Protein (g)",
    "Carbs (g)",
    "Fats (g)",
  ],
  ["", "Starters"],
  ["1", "Jollof Rice", "12.5", "Spicy tomato rice", "450 kcal", "12", "60", "8"],
  ["2", "Grilled Fish", "$18", "With plantain", "380", "28", "20", "14"],
  ["3", "Chapman", "6", "Cocktail", "120", "0", "18", "0"],
];

const sheet = XLSX.utils.aoa_to_sheet(rows);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, sheet, "Menu");
const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
const result = parseTabularMenuFile(buf, "Ujamaa.csv");
console.log(
  JSON.stringify(
    {
      warnings: result.fileWarnings,
      count: result.items.length,
      items: result.items.map((row) => ({
        category: row.category,
        name: row.name,
        name_en: row.name_en,
        description: row.description,
        price: row.price,
        calories: row.calories,
        protein: row.protein,
        fat: row.fat,
        errors: row.errors,
        needsReview: row.needsReview,
      })),
    },
    null,
    2,
  ),
);
