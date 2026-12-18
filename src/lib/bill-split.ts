import { cartTotals } from "@/lib/service-fee";

/** Each of `people` pays this (service included), rounded up to the tetri so the table never comes up short. */
export function evenShare(subtotal: number, feePercent: number, people: number) {
  const n = Math.max(1, Math.floor(people) || 1);
  const { grandTotal } = cartTotals(subtotal, feePercent);
  return Math.ceil((grandTotal / n) * 100 - 1e-9) / 100;
}

/** One guest's share for the units they picked: their dishes plus the same service %. */
export function pickedShare(
  lines: Array<{ id: string; price: number; quantity: number }>,
  picked: Record<string, number>,
  feePercent: number,
) {
  let subtotal = 0;
  for (const line of lines) {
    const units = Math.min(line.quantity, Math.max(0, Math.floor(picked[line.id] ?? 0)));
    subtotal += units * line.price;
  }
  return cartTotals(Math.round(subtotal * 100) / 100, feePercent);
}
