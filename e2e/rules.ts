import { isBarCategory } from "../src/lib/menu-lane";
import {
  tbilisiDayEnd,
  tbilisiDayStart,
} from "../src/lib/restaurant-day";

export { isBarCategory, tbilisiDayEnd, tbilisiDayStart };

/** Same rounding as src/lib/service-fee.ts cartTotals. */
export function cartTotals(subtotal: number, percent: number) {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safePercent = Math.min(100, Math.max(0, Math.round((Number(percent) || 0) * 100) / 100));
  const serviceFee = Math.round(safeSubtotal * (safePercent / 100) * 100) / 100;
  const grandTotal = Math.round((safeSubtotal + serviceFee) * 100) / 100;
  return { subtotal: safeSubtotal, percent: safePercent, serviceFee, grandTotal };
}

export const SERVICE_FEE_ITEM_ID = "service_fee";

const FEE_NAME_RE = /მომსახურება|service\s*(fee|charge)|обслуживан/i;

export function cents(value: number) {
  return Math.round((Number(value) || 0) * 100);
}

export function isServiceFeeItem(item: { dish_id?: string | null; name?: string | null }) {
  const id = String(item.dish_id ?? "").trim().toLowerCase();
  if (id === SERVICE_FEE_ITEM_ID) return true;
  return FEE_NAME_RE.test(String(item.name ?? ""));
}

export type PricedLine = {
  dish_id?: string | null;
  name?: string | null;
  quantity?: number | null;
  unit_price?: number | null;
};

export function lineAmount(item: PricedLine) {
  return (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
}

/** Dish total and fee total, matching the analytics split. */
export function splitLines(items: PricedLine[]) {
  let dishes = 0;
  let fee = 0;
  for (const item of items) {
    const amount = lineAmount(item);
    if (amount <= 0) continue;
    if (isServiceFeeItem(item)) fee += amount;
    else dishes += amount;
  }
  return {
    dishes: Number(dishes.toFixed(2)),
    fee: Number(fee.toFixed(2)),
    total: Number((dishes + fee).toFixed(2)),
  };
}

/** Fee share used by the food and bar overview lanes. */
export function laneFee(amount: number, allDishes: number, fee: number) {
  if (allDishes <= 0 || fee <= 0) return 0;
  return Math.round(fee * (amount / allDishes) * 100) / 100;
}
