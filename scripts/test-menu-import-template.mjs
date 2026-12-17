import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTabularMenuFile } from "../src/lib/menu-import/parse-tabular.ts";

const xlsxPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "templates",
  "altatab-menu-import.xlsx",
);
const buf = readFileSync(xlsxPath);
const result = parseTabularMenuFile(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "altatab-menu-import.xlsx");

const problems = result.items.filter(
  (row) => row.errors.length || row.needsReview,
);
const missingRecipe = result.items.filter((row) => !row.recipe.trim());
const missingPairings = result.items.filter((row) => !row.pairings.trim());

console.log(
  JSON.stringify(
    {
      count: result.items.length,
      warnings: result.fileWarnings,
      problems: problems.map((row) => ({
        name: row.name,
        errors: row.errors,
        warnings: row.warnings,
        needsReview: row.needsReview,
      })),
      items: result.items.map((row) => ({
        name: row.name,
        category: row.category,
        lane: row.lane,
        price: row.price,
        glass_price: row.glass_price,
        recipe: row.recipe,
        pairings: row.pairings,
        errors: row.errors,
        needsReview: row.needsReview,
      })),
      missingRecipe: missingRecipe.map((row) => row.name),
      missingPairings: missingPairings.map((row) => row.name),
    },
    null,
    2,
  ),
);

if (result.items.length !== 3) throw new Error(`expected 3 items, got ${result.items.length}`);
if (problems.length) throw new Error("template rows have review/errors");
if (missingRecipe.length) throw new Error("recipe not attached");
if (missingPairings.length) throw new Error("pairings not attached");
console.log("template parse OK");
