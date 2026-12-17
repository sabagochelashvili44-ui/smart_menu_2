import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "templates");

const MENU_HEADER = [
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
];

const MENU_COMMENTS = {
  A1: "სავალდებულო. კატეგორიის სახელი KA. ერთი და იგივე ტექსტი ყველა კერძზე ამ ჯგუფში.",
  B1: "კატეგორია EN.",
  C1: "კატეგორია RU.",
  D1: "სავალდებულო. კერძის/სასმელის დასახელება KA.",
  E1: "დასახელება EN.",
  F1: "დასახელება RU.",
  G1: "მოკლე აღწერა KA.",
  H1: "აღწერა EN.",
  I1: "აღწერა RU.",
  J1: "კერძზე (lane=food) სავალდებულო. მხოლოდ რიცხვი, მაგ. 12.5. სასმელზე ცარიელი.",
  K1: "სასმელის ჭიქის ფასი. food-ზე ცარიელი.",
  L1: "სასმელის ბოთლის ფასი. food-ზე ცარიელი.",
  M1: "მომზადება წუთებში. მხოლოდ რიცხვი.",
  N1: "სტუმრის ინგრედიენტები მძიმით.",
  O1: "ალერგენები მძიმით.",
  P1: "კკალ, მხოლოდ რიცხვი.",
  Q1: "ცილა გ.",
  R1: "ნახშირწყლები გ.",
  S1: "ცხიმი გ.",
  T1: "მხოლოდ yes ან no.",
  U1: "მხოლოდ food ან bar. auto არ ჩაწერო.",
};

const FOOD = [
  "ცხელი კერძები",
  "Hot dishes",
  "Горячие блюда",
  "ხინკალი",
  "Khinkali",
  "Хинкали",
  "ხორცით, 5 ცალი",
  "With meat, 5 pieces",
  "С мясом, 5 шт.",
  12,
  "",
  "",
  20,
  "ცომი, ხორცი, სანელებლები",
  "გლუტენი",
  450,
  28,
  42,
  14,
  "yes",
  "food",
];

const WINE = [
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
  8,
  45,
  "",
  "ყურძენი",
  "სულფიტები",
  85,
  0,
  3,
  0,
  "yes",
  "bar",
];

const COCKTAIL = [
  "კოქტეილები",
  "Cocktails",
  "Коктейли",
  "ჩაპმანი",
  "Chapman",
  "Чапман",
  "ციტრუსის კოქტეილი",
  "Citrus cocktail",
  "Цитрусовый коктейль",
  "",
  6,
  "",
  "",
  "ფორთოხალი, ანანასი",
  "",
  120,
  0,
  18,
  0,
  "yes",
  "bar",
];

const RECIPE_HEADER = [
  "dish_name",
  "ingredient",
  "quantity",
  "unit",
  "cost_per_unit",
  "stock_qty",
];

const RECIPE_ROWS = [
  RECIPE_HEADER,
  ["ხინკალი", "ცომი", 80, "g", 0.01, 5000],
  ["ხინკალი", "ხორცი", 50, "g", 0.08, 3000],
  ["საფერავი", "ყურძნის ღვინო", 150, "ml", 0.04, 20000],
  ["ჩაპმანი", "ფორთოხლის წვენი", 80, "ml", 0.02, 5000],
  ["ჩაპმანი", "ანანასის წვენი", 40, "ml", 0.03, 4000],
];

const PAIRING_HEADER = ["dish_name", "pairing_name"];
const PAIRING_ROWS = [
  PAIRING_HEADER,
  ["ხინკალი", "საფერავი"],
  ["საფერავი", "ხინკალი"],
  ["ჩაპმანი", "ხინკალი"],
  ["ჩაპმანი", "საფერავი"],
];

const instructions = [
  ["როგორ შეავსო, რომ Preview-ში ხარვეზი არ იყოს"],
  [],
  ["1", "სათაურის სტრიქონი (ინგლისური სვეტები) არ წაშალო და არ გადაარქვა."],
  ["2", "მაგალითები (ხინკალი, საფერავი, ჩაპმანი) წაშალე ან გადააკეთე შენს მენიუზე."],
  ["3", "ფურცელი „მენიუ“ — ყოველი სტრიქონი = ერთი კერძი ან სასმელი. სურათი აქ არ არის."],
  ["4", "lane მხოლოდ food ან bar. available მხოლოდ yes ან no."],
  ["5", "კერძს შეავსე price; სასმელს glass_price და/ან bottle_price. $ და ₾ ნიშანი არ ჩაწერო."],
  ["6", "ფურცელი „რეცეპტურა“ — ერთი ინგრედიენტი = ერთი სტრიქონი. dish_name ზუსტად ემთხვევა მენიუს name-ს."],
  ["7", "unit მხოლოდ g, ml ან pcs."],
  ["8", "ფურცელი „ერთად“ — ვისთან ერთად შემოვთავაზოთ სტუმარს და AI-ს. pairing_name = სხვა პოზიციის name."],
  ["9", "შეინახე .xlsx და ადმინში CSV/Excel იმპორტით ატვირთე. ბაზაში ჩაიწერება მხოლოდ დადასტურების შემდეგ."],
  [],
  ["მენიუ — სვეტები"],
  ["category", "კატეგორია KA", "სავალდებულო"],
  ["category_en / category_ru", "კატეგორია EN/RU", "სასურველი"],
  ["name", "დასახელება KA", "სავალდებულო"],
  ["name_en / name_ru", "დასახელება EN/RU", "სასურველი"],
  ["description*", "აღწერა 3 ენაზე", "სასურველი"],
  ["price", "კერძის ფასი", "სავალდებულო food-ზე"],
  ["glass_price / bottle_price", "ჭიქა / ბოთლი", "სავალდებულო bar-ზე ერთი მაინც"],
  ["prep_minutes", "წუთები", "სასურველი"],
  ["ingredients / allergens", "მძიმით", "სასურველი"],
  ["calories protein carbs fat", "მხოლოდ რიცხვი", "სასურველი"],
  ["available", "yes / no", "სავალდებულო"],
  ["lane", "food / bar", "სავალდებულო"],
  [],
  ["არ შედის Excel-ში"],
  ["image", "კერძის სურათი — ადმინის ფორმიდან Confirm-ის შემდეგ"],
];

function sheetFromRows(rows, colWidth = 18) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const width = Array.isArray(rows[0]) ? rows[0].length : 1;
  ws["!cols"] = Array.from({ length: width }, () => ({ wch: colWidth }));
  return ws;
}

function addComments(ws, comments) {
  for (const [cell, text] of Object.entries(comments)) {
    if (!ws[cell]) continue;
    ws[cell].c = [{ a: "AltaTab", t: text }];
  }
}

const menu = sheetFromRows([MENU_HEADER, FOOD, WINE, COCKTAIL], 16);
addComments(menu, MENU_COMMENTS);
const recipe = sheetFromRows(RECIPE_ROWS, 20);
addComments(recipe, {
  A1: "ზუსტად იგივე ტექსტი, რაც მენიუში name.",
  B1: "შიდა რეცეპტის ინგრედიენტი. სტუმარს არ ეჩვენება.",
  C1: "რაოდენობა რიცხვით.",
  D1: "მხოლოდ g, ml ან pcs.",
  E1: "თვითღირებულება ერთეულზე.",
  F1: "საწყობი ამ ინგრედიენტის.",
});
const pairings = sheetFromRows(PAIRING_ROWS, 22);
addComments(pairings, {
  A1: "ვისზე იწერება შეთავაზება (მენიუს name).",
  B1: "რომელი სხვა პოზიცია შემოვთავაზოთ ერთად.",
});
const guide = sheetFromRows(instructions, 70);

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, menu, "მენიუ");
XLSX.utils.book_append_sheet(wb, recipe, "რეცეპტურა");
XLSX.utils.book_append_sheet(wb, pairings, "ერთად");
XLSX.utils.book_append_sheet(wb, guide, "ინსტრუქცია");

mkdirSync(outDir, { recursive: true });
const xlsxPath = join(outDir, "altatab-menu-import.xlsx");
XLSX.writeFile(wb, xlsxPath);

const csvHeader = [...MENU_HEADER, "recipe", "pairings"];
const csvFood = [
  ...FOOD,
  "ცომი | 80 | g | 0.01 | 5000; ხორცი | 50 | g | 0.08 | 3000",
  "საფერავი",
];
const csvWine = [...WINE, "ყურძნის ღვინო | 150 | ml | 0.04 | 20000", "ხინკალი"];
const csvLines = [csvHeader, csvFood, csvWine].map((row) =>
  row
    .map((cell) => {
      const value = String(cell ?? "");
      if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
      return value;
    })
    .join(","),
);
try {
  writeFileSync(
    join(outDir, "altatab-menu-import-template.csv"),
    `\uFEFF${csvLines.join("\n")}\n`,
    "utf8",
  );
} catch (error) {
  console.warn("csv template skipped:", error instanceof Error ? error.message : error);
}

console.log(`wrote ${xlsxPath}`);
