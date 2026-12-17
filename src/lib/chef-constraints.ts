import type { AssistantDish, GuestChatConstraints } from "@/lib/ai-assistant";
import { inferDietFromText, dishMatchesDiet, type DietFilter } from "@/lib/guest-diet";
import { canonicalDishPrice, resolveMenuServing } from "@/lib/menu-lane";
import { cartTotals } from "@/lib/service-fee";

export type ChefActiveConstraints = {
  blockedAllergens: string[];
  vegetarian: boolean;
  vegan: boolean;
  maxPrice?: number;
  partySize?: number;
  noAlcohol: boolean;
  serviceFeePercent: number;
};

const NOT_SPECIFIED =
  /^(?:[-—–]|n\/?a|none|unknown|not (?:specified|recorded|listed|provided)|не указан[оы]?|არ (?:არის )?მითითებული|მითითებული არ არის)[.!]?$/iu;

const ALLERGEN_EVIDENCE: Record<string, RegExp> = {
  nuts: /ნიგვზ|walnut|орех|ნიგოზ|hazelnut|pistachio|almond|peanut|თხილ|კაკალ/i,
  gluten:
    /ხაჭაპურ|ხინკალ|პური|შოთი|khachapuri|khinkali|bread|gluten|wheat|flour|dough|мук|тесто|ცომ/i,
  dairy:
    /ყველ|სულგუნ|(?<![ა-ჰ])რძ|ხაჭაპურ|matsoni|nadughi|elarji|dairy|cheese|sulguni|yogurt|cream|butter|масло|сыр|молоч/i,
  eggs: /კვერცხ|egg|яйц|chikhirtma|adjarian|აჭარულ/i,
  fish: /თევზ|კალმახ|ორაგულ|fish|trout|salmon|рыб|форел|лосос/i,
  shellfish: /კრევეტ|მიდი|კალმარ|shrimp|mussel|calamari|shellfish|кревет|миди|кальмар/i,
};

const KA_COUNT: Record<string, number> = {
  ერთ: 1, ორ: 2, სამ: 3, ოთხ: 4, ხუთ: 5, ექვს: 6, შვიდ: 7, რვ: 8, ცხრ: 9, ათ: 10,
};
const EN_COUNT: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const RU_COUNT: Record<string, number> = {
  одн: 1, двух: 2, дво: 2, два: 2, две: 2, тро: 3, тре: 3, три: 3, трёх: 3, трех: 3, четвер: 4, четыр: 4,
  пят: 5, шест: 6, сем: 7, восем: 8, девят: 9, десят: 10,
};

function countWord(raw: string): number | null {
  const word = raw.toLowerCase();
  if (/^\d{1,2}$/.test(word)) return Number(word);
  for (const [stem, n] of Object.entries(KA_COUNT)) {
    if (new RegExp(`^${stem}(?:ი|ნი|ის|ზე|მა|ს|ა)?$`).test(word)) return n;
  }
  if (word in EN_COUNT) return EN_COUNT[word];
  for (const [stem, n] of Object.entries(RU_COUNT)) {
    if (word.startsWith(stem)) return n;
  }
  return null;
}

/**
 * Party size spoken in the message: "3 პერსონაზე", "სამ კაცზე", "ორნი ვართ",
 * "for 3", "party of four", "на троих", "нас трое". Null when not stated.
 */
export function partySizeFromText(message: string): number | null {
  const text = message.toLowerCase();
  const patterns: RegExp[] = [
    /(?<![\p{L}\d])(\d{1,2}|\p{L}+)\s+(?:პერსონ|კაც|ადამიან|სტუმ|მეგობ|სულ)\p{L}*/u,
    /(?<![\p{L}\d])(\p{L}+ნი)\s+ვართ/u,
    /(?<![\p{L}\d])(\d{1,2}|\p{L}+)\s+(?:people|persons?|guests?|pax|adults?|of us)\b/u,
    /\b(?:for|party of|table for|we are|we're)\s+(\d{1,2}|\p{L}+)(?![\p{L}\d])/u,
    /(?:^|\s)на\s+(\d{1,2}|\p{L}+?)(?:их|ых|ое|ого)?(?:\s+(?:человек|персон|гост)\p{L}*)?(?![\p{L}\d])/u,
    /(?<![\p{L}\d])(\d{1,2}|\p{L}+)\s+(?:человек|персон|гост)\p{L}*/u,
    /нас\s+(\d{1,2}|\p{L}+)/u,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const n = countWord(match[1]);
    if (n != null && n >= 1 && n <= 20) return n;
  }
  return null;
}

export function emptyChefConstraints(): ChefActiveConstraints {
  return {
    blockedAllergens: [],
    vegetarian: false,
    vegan: false,
    noAlcohol: false,
    serviceFeePercent: 0,
  };
}

export function printedAllergenList(dish: AssistantDish): string[] | null {
  const raw = dish.allergens;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const listed = raw
    .map((item) => String(item ?? "").trim())
    .filter((item) => item && !NOT_SPECIFIED.test(item));
  return listed.length ? listed : null;
}

function dishEvidenceBlob(dish: AssistantDish) {
  return [
    dish.name,
    dish.name_en,
    dish.name_ru,
    dish.description,
    dish.description_en,
    dish.description_ru,
    dish.category,
    ...(dish.ingredients ?? []),
    ...(dish.allergens ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function allergenPresence(
  dish: AssistantDish,
  allergen: string,
): "contains" | "clear" | "unknown" {
  const tag = allergen.trim().toLowerCase();
  const listed = printedAllergenList(dish);
  const blob = dishEvidenceBlob(dish);
  const evidence = ALLERGEN_EVIDENCE[tag];
  if (listed?.some((item) => item.toLowerCase().includes(tag))) return "contains";
  if (evidence?.test(blob)) return "contains";
  if (!listed) return "unknown";
  return "clear";
}

export function dishFeeInclusivePrice(
  dish: AssistantDish,
  serviceFeePercent = 0,
  pour?: "glass" | "bottle" | null,
) {
  const price =
    resolveMenuServing(dish, pour ?? undefined)?.price ?? canonicalDishPrice(dish);
  return cartTotals(price, serviceFeePercent).grandTotal;
}

function dietFromConstraints(constraints: ChefActiveConstraints): DietFilter {
  return {
    blockedAllergens: [...constraints.blockedAllergens],
    vegetarian: constraints.vegetarian,
    vegan: constraints.vegan,
  };
}

export function dishViolatesChefConstraints(
  dish: AssistantDish,
  constraints: ChefActiveConstraints,
  options?: { allowUnknownAllergens?: boolean; pour?: "glass" | "bottle" | null },
) {
  if (dish.is_available === false) return true;
  if (constraints.vegetarian || constraints.vegan || constraints.blockedAllergens.length) {
    if (!dishMatchesDiet(dish, dietFromConstraints(constraints))) return true;
  }
  for (const allergen of constraints.blockedAllergens) {
    const presence = allergenPresence(dish, allergen);
    if (presence === "contains") return true;
    if (presence === "unknown" && !options?.allowUnknownAllergens) return true;
  }
  if (constraints.maxPrice != null && constraints.maxPrice > 0) {
    const total = dishFeeInclusivePrice(
      dish,
      constraints.serviceFeePercent,
      options?.pour,
    );
    if (!(total > 0) || total > constraints.maxPrice) return true;
  }
  if (constraints.noAlcohol) {
    const tags = `${dish.name} ${dish.name_en ?? ""} ${dish.category ?? ""}`;
    if (/ღვინ|wine|საფერავ|ლუდ|beer|qvevri|ყვევრ|spirit|ვისკ|არაყ|vodka|вино|пиво/i.test(tags)) {
      return true;
    }
  }
  return false;
}

export function filterDishesForChefConstraints(
  dishes: AssistantDish[],
  constraints: ChefActiveConstraints,
  options?: { allowUnknownAllergens?: boolean; includeUnavailable?: boolean },
) {
  return dishes.filter((dish) => {
    if (!options?.includeUnavailable && dish.is_available === false) return false;
    return !dishViolatesChefConstraints(dish, constraints, {
      allowUnknownAllergens: options?.allowUnknownAllergens,
    });
  });
}

export function mergeChefConstraints(input: {
  message: string;
  previous?: Partial<ChefActiveConstraints> | GuestChatConstraints | null;
  blockedAllergens?: string[];
  vegetarian?: boolean;
  vegan?: boolean;
  maxPrice?: number;
  partySize?: number;
  noAlcohol?: boolean;
  serviceFeePercent?: number;
}): ChefActiveConstraints {
  const spoken = inferDietFromText(input.message);
  const previous = input.previous ?? {};
  const blocked = new Set<string>([
    ...(previous.blockedAllergens ?? []),
    ...(input.blockedAllergens ?? []),
    ...spoken.blockedAllergens,
  ]);
  const maxPrice = input.maxPrice ?? previous.maxPrice;
  const vegetarian =
    Boolean(input.vegetarian) ||
    Boolean(previous.vegetarian) ||
    spoken.vegetarian;
  const vegan =
    Boolean(input.vegan) || Boolean(previous.vegan) || spoken.vegan;
  return {
    blockedAllergens: [...blocked],
    vegetarian,
    vegan,
    maxPrice,
    partySize: input.partySize ?? partySizeFromText(input.message) ?? previous.partySize,
    noAlcohol: Boolean(input.noAlcohol ?? previous.noAlcohol),
    serviceFeePercent: Math.max(
      0,
      Number(input.serviceFeePercent ?? previous.serviceFeePercent) || 0,
    ),
  };
}

export function unknownAllergenWarning(
  dishes: AssistantDish[],
  constraints: ChefActiveConstraints,
  locale: "ka" | "en" | "ru",
) {
  if (!constraints.blockedAllergens.length) return "";
  const unknown = dishes.filter((dish) =>
    constraints.blockedAllergens.some(
      (allergen) => allergenPresence(dish, allergen) === "unknown",
    ),
  );
  if (!unknown.length) return "";
  if (locale === "en") {
    return "Some listed items do not print this allergen, so I cannot treat them as confirmed safe.";
  }
  if (locale === "ru") {
    return "Для части позиций этот аллерген в меню не указан, поэтому я не считаю их подтверждённо безопасными.";
  }
  return "ზოგიერთ პოზიციაზე ეს ალერგენი მენიუში მითითებული არ არის, ამიტომ მათ უსაფრთხოდ ვერ ვთვლი.";
}
