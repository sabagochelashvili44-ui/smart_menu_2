/**
 * Menu engineering: per-dish cost from recipes, margin, and the classic
 * popularity × profit quadrant. Pure functions; loading lives elsewhere.
 */

export type ProfitClass = "star" | "plowhorse" | "puzzle" | "dog";

export type DishProfitRow = {
  id: string;
  name: string;
  price: number;
  /** Ingredient cost of one serving; null when the dish has no priced recipe. */
  unitCost: number | null;
  /** (price − cost) / price × 100. */
  marginPct: number | null;
  sold: number;
  revenue: number;
  /** Gross profit in the period: (price − cost) × sold. */
  profit: number | null;
  klass: ProfitClass | null;
};

export type DishProfitReport = {
  rows: DishProfitRow[];
  /** Dishes with a priced recipe out of all dishes on the menu. */
  costedDishes: number;
  totalDishes: number;
  totalProfit: number;
  averageMarginPct: number | null;
};

function money(value: number) {
  return Math.round(value * 100) / 100;
}

export function computeDishProfit(input: {
  dishes: Array<{ id: string; name: string; price: number }>;
  recipes: Array<{ dish_id: string; ingredient_id: string; quantity: number }>;
  ingredientCost: Map<string, number>;
  sales: Array<{ items: Array<{ dish_id: string; quantity: number; unit_price: number }> }>;
}): DishProfitReport {
  const cost = new Map<string, number>();
  const hasPricedLine = new Set<string>();
  for (const line of input.recipes) {
    const unit = input.ingredientCost.get(String(line.ingredient_id));
    const qty = Number(line.quantity);
    if (unit === undefined || !(qty > 0)) continue;
    const dishId = String(line.dish_id);
    cost.set(dishId, (cost.get(dishId) ?? 0) + qty * unit);
    if (unit > 0) hasPricedLine.add(dishId);
  }

  const sold = new Map<string, { qty: number; revenue: number }>();
  for (const call of input.sales) {
    for (const item of call.items ?? []) {
      const qty = Number(item.quantity);
      if (!item.dish_id || !(qty > 0) || !(Number(item.unit_price) > 0)) continue;
      const row = sold.get(item.dish_id) ?? { qty: 0, revenue: 0 };
      row.qty += qty;
      row.revenue += qty * Number(item.unit_price);
      sold.set(item.dish_id, row);
    }
  }

  const rows: DishProfitRow[] = input.dishes.map((dish) => {
    const price = Number(dish.price) || 0;
    const sale = sold.get(dish.id) ?? { qty: 0, revenue: 0 };
    const unitCost = hasPricedLine.has(dish.id) ? money(cost.get(dish.id) ?? 0) : null;
    const marginPct = unitCost !== null && price > 0 ? Math.round(((price - unitCost) / price) * 1000) / 10 : null;
    const profit = unitCost !== null ? money(sale.revenue - unitCost * sale.qty) : null;
    return { id: dish.id, name: dish.name, price, unitCost, marginPct, sold: sale.qty, revenue: money(sale.revenue), profit, klass: null };
  });

  // Quadrants only among costed dishes: popularity threshold is 70% of an equal
  // share of units sold; profit threshold is the sales-weighted average margin per unit.
  const costed = rows.filter((row) => row.unitCost !== null);
  const units = costed.reduce((sum, row) => sum + row.sold, 0);
  if (costed.length && units > 0) {
    const popularAt = (units / costed.length) * 0.7;
    const avgUnitMargin =
      costed.reduce((sum, row) => sum + (row.price - (row.unitCost ?? 0)) * row.sold, 0) / units;
    for (const row of costed) {
      const popular = row.sold >= popularAt && row.sold > 0;
      const profitable = row.price - (row.unitCost ?? 0) >= avgUnitMargin;
      row.klass = popular ? (profitable ? "star" : "plowhorse") : profitable ? "puzzle" : "dog";
    }
  }

  const margins = costed.filter((row) => row.marginPct !== null).map((row) => row.marginPct as number);
  rows.sort(
    (a, b) =>
      (b.profit ?? -Infinity) - (a.profit ?? -Infinity) ||
      b.sold - a.sold ||
      (b.marginPct ?? -Infinity) - (a.marginPct ?? -Infinity),
  );
  return {
    rows,
    costedDishes: costed.length,
    totalDishes: rows.length,
    totalProfit: money(costed.reduce((sum, row) => sum + (row.profit ?? 0), 0)),
    averageMarginPct: margins.length ? Math.round((margins.reduce((a, b) => a + b, 0) / margins.length) * 10) / 10 : null,
  };
}
