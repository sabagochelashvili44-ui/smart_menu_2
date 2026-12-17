export type MenuLane = "food" | "bar";
export type DrinkPour = "glass" | "bottle";

const BAR_NAME_RE =
  /სასმელ|ღვინ|ლუდ|კოქტეილ|bar|drink|beverage|wine|beer|cocktail|spirit|напит|бар|вино|пиво|коктейл/i;

export function isBarCategory(meta: {
  station?: string | null;
  menu_role?: string | null;
  name?: string | null;
}) {
  const role = String(meta.menu_role ?? "").trim().toLowerCase();
  const station = String(meta.station ?? "").trim().toLowerCase();
  if (role === "drink") return true;
  if (station === "bar") return true;
  return BAR_NAME_RE.test(String(meta.name ?? ""));
}

export function parseMoney(value: unknown): number | null {
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") {
    return null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100) / 100;
}

type PriceFields = { price?: unknown; glass_price?: unknown; bottle_price?: unknown };
export type MenuServing = { pour?: DrinkPour; price: number };

/** Storage and wire representation. Never derive the base column from a pour. */
export function normalizeDishPrices(input: PriceFields) {
  return {
    price: parseMoney(input.price) ?? 0,
    glass_price: parseMoney(input.glass_price) || null,
    bottle_price: parseMoney(input.bottle_price) || null,
  };
}

/** Historical import copied the first listed pour into price. Do not invent
 * another serving for that mirror; retain a distinct positive base price. */
export function menuServings(input: PriceFields): MenuServing[] {
  const { price, glass_price, bottle_price } = normalizeDishPrices(input);
  const offers: MenuServing[] = [];
  if (price > 0 && price !== (glass_price ?? bottle_price)) offers.push({ price });
  if (glass_price) offers.push({ pour: "glass", price: glass_price });
  if (bottle_price) offers.push({ pour: "bottle", price: bottle_price });
  return offers;
}

export function resolveMenuServing(dish: PriceFields, pour?: DrinkPour | null) {
  const offers = menuServings(dish);
  return (pour ? offers.find((offer) => offer.pour === pour) : offers[0]) ?? null;
}

export function canonicalDishPrice(input: PriceFields) {
  return resolveMenuServing(input)?.price ?? 0;
}

export function parseDrinkPour(value: unknown): DrinkPour | undefined {
  return value === "glass" || value === "bottle" ? value : undefined;
}

export function priceForPour(
  dish: {
    price?: number | null;
    glass_price?: number | null;
    bottle_price?: number | null;
  },
  pour?: DrinkPour | null,
) {
  return resolveMenuServing(dish, pour)?.price ?? null;
}

export function availablePours(dish: {
  glass_price?: number | null;
  bottle_price?: number | null;
}): DrinkPour[] {
  return menuServings(dish).flatMap(({ pour }) => pour ? [pour] : []);
}
