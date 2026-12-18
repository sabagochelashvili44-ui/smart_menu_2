import { WAITER_LANGUAGE_RULES } from "@/lib/ai/waiter";
import { hasDishNutrition, nutritionContextLine } from "@/lib/dish-nutrition";
import {
  cartRecommendationSlots,
  flavorCourse,
  type FlavorCourse,
} from "@/lib/flavor-pairing";
import { dishDietLabels } from "@/lib/guest-diet";
import {
  allergenLabel,
  categoryLabel,
  dishDescriptionFromFields,
  dishNameFromFields,
  ingredientLabel,
  type MenuLocale,
} from "@/lib/menu-copy";
import { repairParenthesizedTokens } from "@/lib/menu-list-normalize";
import { menuServings, canonicalDishPrice } from "@/lib/menu-lane";
import { parsePortionSize, parseServes } from "@/lib/dish-portion";

export type AssistantDish = {
  id?: string;
  name: string;
  name_en?: string | null;
  name_ru?: string | null;
  description?: string | null;
  description_en?: string | null;
  description_ru?: string | null;
  price?: number | null;
  bottle_price?: number | null;
  glass_price?: number | null;
  allergens?: string[] | null;
  ingredients?: string[] | null;
  wine_pairing?: string | null;
  pairing_dish_ids?: string[] | null;
  category?: string | null;
  is_available?: boolean;
  order_count?: number;
  is_popular?: boolean;
  calories?: number | null;
  protein?: number | null;
  carbs?: number | null;
  fat?: number | null;
  prep_minutes?: number | null;
  /** People one serving is meant for; null/1 = individual serving. */
  serves?: number | null;
  /** Serving size as printed on the menu ("350 გ", "5 ც.", "500 მლ"). */
  portion_size?: string | null;
};

const FOCUS_LIMIT = 8;
const DISH_ID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const BROWSE_RE =
  /recommend|what'?s good|what is good|bestseller|popular|show me|მირჩიე|რა არის კარგი|რა გაქვთ|სხვა|посовет|что ещё|другое/i;

/** Georgian House dishes that contain walnuts or walnut sauce/oil. */
const NUT_DISH_KEYS = new Set([
  "ფხალი ასორტი",
  "ბადრიჯანი ნიგვზით",
  "ქართული სალათი",
  "ჭარხლის სალათი ნიგვზით",
  "საცივი",
  "შქმერული",
  "ბაჟე",
  "კალმახი ნიგვზით",
  "შქმერული სოკოთი",
  "ფხალი თეფში",
  "ეკალა ნიგვზით",
  "თაფლის ნამცხვარი კაკლით",
  "გოზინაყი",
  "ჩურჩხელა",
  "ბაქლავა",
]);

function uniqueTags(tags: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of tags) {
    const key = tag.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(tag.trim());
  }
  return out;
}

function inferAllergens(
  kaName: string,
  text: string,
  listed: string[],
): string[] {
  const blob = `${kaName} ${text}`.toLowerCase();
  const tags = [...listed].filter(
    (item) => !/არ\s+შეიცავს|does\s+not\s+contain|не\s+содержит/i.test(item),
  );

  const hasNuts =
    NUT_DISH_KEYS.has(kaName) ||
    kaName.includes("ნიგვზ") ||
    /\bwalnuts?\b/.test(blob) ||
    /\bhazelnut|\balmond|\bpistachio|\bpeanut/.test(blob);
  if (hasNuts) tags.push("nuts");

  if (
    /sulguni|cheese|yogurt|matsoni|nadughi|elarji|dairy|butter|cream|ice cream|panna cotta|cappuccino|khachapuri|gebzhalia/.test(
      blob,
    ) ||
    /სულგუნი|ყველ|მატსონი|ნადუღი|ელარჯი|ხაჭაპური|გებჟალია/.test(kaName)
  ) {
    tags.push("dairy");
  }

  if (
    /khachapuri|shoti|bread|pastry|baklava|khinkali|gluten|wheat|flour|dough|nazuki/.test(
      blob,
    ) ||
    /ხაჭაპური|შოთი|პური|ხინკალი|ბაქლავა|ნაზუქი/.test(kaName)
  ) {
    tags.push("gluten");
  }

  if (
    /\beggs?\b|chikhirtma|adjarian/.test(blob) ||
    /კვერცხ|ჩიხირთმა|აჭარული/.test(kaName)
  ) {
    tags.push("eggs");
  }

  if (
    /trout|salmon|fish|catfish|dorado|shrimp|mussel|calamari|shellfish/.test(
      blob,
    ) ||
    /კალმახი|ორაგული|თევზ|სომი|დორადო|კრევეტ|მიდი|კალმარ/.test(kaName)
  ) {
    if (/shrimp|mussel|calamari|კრევეტ|მიდი|კალმარ/.test(blob + kaName)) {
      tags.push("shellfish");
    }
    if (/trout|salmon|fish|catfish|dorado|კალმახი|ორაგული|თევზ|სომი|დორადო/.test(blob + kaName)) {
      tags.push("fish");
    }
  }

  if (/wine|საფერავი|რქაწითელი|ღვინ/.test(blob + kaName)) {
    tags.push("sulfites");
  }

  return uniqueTags(tags);
}

function queryKey(raw: string) {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function formatGel(price: number | null | undefined) {
  if (typeof price !== "number" || Number.isNaN(price)) {
    return "price on request";
  }
  return `₾${price.toFixed(2)}`;
}

function dishDisplayName(dish: AssistantDish, locale: MenuLocale) {
  return (
    dishNameFromFields(
      {
        name: dish.name,
        name_en: dish.name_en,
        name_ru: dish.name_ru,
      },
      locale,
    ) || dish.name.trim()
  );
}

function dishLocalizedDesc(dish: AssistantDish, locale: MenuLocale) {
  return (
    dishDescriptionFromFields(
      {
        name: dish.name,
        description: dish.description ?? "",
        description_en: dish.description_en,
        description_ru: dish.description_ru,
      },
      locale,
    ) ||
    dish.description?.trim() ||
    ""
  );
}

function dishFacts(dish: AssistantDish, locale: MenuLocale) {
  const rawName = dish.name.trim();
  const cleanIngredients = repairParenthesizedTokens(dish.ingredients ?? []);
  const allergens = inferAllergens(
    rawName,
    `${dish.description ?? ""} ${dish.description_en ?? ""} ${dish.description_ru ?? ""} ${cleanIngredients.join(", ")}`,
    repairParenthesizedTokens(dish.allergens ?? []),
  );
  const dietTags = dishDietLabels({
    name: rawName,
    description: dish.description,
    ingredients: cleanIngredients,
    allergens,
    category: dish.category,
  });
  return {
    rawName,
    displayName: dishDisplayName(dish, locale),
    description: dishLocalizedDesc(dish, locale),
    ingredients: cleanIngredients.map((item) => ingredientLabel(item, locale)),
    allergens: allergens.map((item) => allergenLabel(item, locale)),
    dietTags,
  };
}

function ingredientsCoveredByDesc(ingredients: string[], description: string) {
  const hay = queryKey(description);
  if (!hay || !ingredients.length) return false;
  return ingredients.every((item) => {
    const key = queryKey(item);
    return key.length >= 2 && hay.includes(key);
  });
}

function shortIndexTags(dish: AssistantDish, locale: MenuLocale) {
  const facts = dishFacts(dish, locale);
  const tags: string[] = [];
  const dietBlob = facts.dietTags.join(" ").toLowerCase();
  if (/fasting|vegan|სამარხვ|ვეგან/.test(dietBlob)) tags.push("[V]");
  else if (/vegetarian|ვეგეტარ/.test(dietBlob)) tags.push("[VG]");
  const allBlob = [
    ...(facts.allergens ?? []),
    ...(dish.allergens ?? []),
    ...(dish.ingredients ?? []),
    dish.name,
  ]
    .join(" ")
    .toLowerCase();
  const hasGluten = /გლუტენ|gluten|ხორბალ|ხორბ|wheat|ფქვილ|flour|ცომ/.test(
    allBlob,
  );
  if (!hasGluten) tags.push("[GF]");
  if (/ნიგვზ|walnut|nut\b|თხილ|კაკლ/.test(allBlob)) tags.push("[nuts]");
  return tags;
}

/** "350 გ, serves 3" — only what the restaurant set; null when nothing is. */
function portionFact(dish: AssistantDish) {
  const size = parsePortionSize(dish.portion_size);
  const serves = parseServes(dish.serves);
  const parts = [size, serves && serves > 1 ? `serves ${serves}` : null].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function offerText(dish: AssistantDish) {
  return menuServings(dish).map(({ pour, price }) =>
    `${pour ? `${pour}:` : ""}${formatGel(price)}`,
  ).join(" | ") || "price not listed";
}

function compactIndexLine(dish: AssistantDish, locale: MenuLocale) {
  const facts = dishFacts(dish, locale);
  const parts = [
    `[id:${dish.id || "unknown"}] ${facts.displayName}`,
    offerText(dish),
  ];
  const tags = shortIndexTags(dish, locale);
  if (tags.length) parts.push(tags.join(""));
  const portion = portionFact(dish);
  if (portion) parts.push(portion);
  if (dish.is_available === false) parts.push("SOLD OUT");
  return `- ${parts.join(" | ")}`;
}

function fullDishCard(
  dish: AssistantDish,
  locale: MenuLocale,
  byId?: Map<string, AssistantDish>,
) {
  const facts = dishFacts(dish, locale);
  const lines = [`[id:${dish.id || "unknown"}] ${facts.displayName}`];
  if (locale !== "ka" && facts.rawName && facts.rawName !== facts.displayName) {
    lines.push(`ka: ${facts.rawName}`);
  }
  if (facts.description) lines.push(`desc: ${facts.description}`);
  if (
    facts.ingredients.length &&
    !ingredientsCoveredByDesc(facts.ingredients, facts.description)
  ) {
    lines.push(`in: ${facts.ingredients.join(", ")}`);
  }
  if (facts.allergens.length) lines.push(`all: ${facts.allergens.join(", ")}`);
  if (facts.dietTags.length) lines.push(`diet: ${facts.dietTags.join(", ")}`);
  if (hasDishNutrition(dish)) {
    lines.push(`macros: ${nutritionContextLine(dish)}`);
  }
  if (dish.prep_minutes && dish.prep_minutes > 0) {
    lines.push(`prep: ${dish.prep_minutes} min`);
  }
  const portion = portionFact(dish);
  if (portion) lines.push(`portion: ${portion}`);
  const pairIds = (dish.pairing_dish_ids ?? []).filter(Boolean);
  if (pairIds.length && byId) {
    const pairs = pairIds
      .map((id) => byId.get(id))
      .filter((row): row is AssistantDish => Boolean(row))
      .filter((row) => row.is_available !== false)
      .map((row) => {
        const name = dishNameFromFields(
          {
            name: row.name,
            name_en: row.name_en,
            name_ru: row.name_ru,
          },
          locale,
        );
        return `${name} [id:${row.id}]`;
      });
    if (pairs.length) lines.push(`pairs_with: ${pairs.join("; ")}`);
  }
  // Never expose free-text wine_pairing as a recommendable companion source —
  // only admin pairing_dish_ids (pairs_with) may drive suggestions.
  if (dish.is_popular) lines.push("popular");
  if (dish.is_available === false) {
    lines.push("status: SOLD OUT — never say this item is available or can be ordered");
  }
  lines.push(`price: ${offerText(dish)}`);
  return lines.join("\n");
}

export function buildCompactMenuIndex(
  dishes: AssistantDish[],
  locale: MenuLocale,
) {
  return dishes
    .map((dish) => {
      const name = dishDisplayName(dish, locale);
      const category = categoryLabel((dish.category ?? "Menu").trim() || "Menu", locale);
      const status = dish.is_available === false ? "SOLD OUT" : "available";
      return `- [id:${dish.id || "unknown"}] ${name} | ${category} | ${offerText(dish)} | ${status}`;
    })
    .join("\n");
}

function buildMenuIndex(
  dishes: AssistantDish[],
  locale: MenuLocale,
  serviceFeePercent: number,
) {
  const grouped = new Map<string, AssistantDish[]>();
  for (const dish of dishes) {
    const rawCategory = (dish.category ?? "Menu").trim() || "Menu";
    const key = categoryLabel(rawCategory, locale);
    const list = grouped.get(key) ?? [];
    list.push(dish);
    grouped.set(key, list);
  }
  const header =
    serviceFeePercent > 0
      ? `INDEX (names and prices only. Add ${serviceFeePercent}% service fee to totals.)`
      : "INDEX (names and prices only.)";
  const blocks = [header];
  for (const [category, rows] of grouped) {
    blocks.push(
      `${category}\n${rows.map((dish) => compactIndexLine(dish, locale)).join("\n")}`,
    );
  }
  return blocks.join("\n");
}

export function extractHistoryDishIds(
  history: Array<{ role?: string; content?: string }>,
) {
  const ids: string[] = [];
  for (const item of history) {
    if (item.role !== "assistant") continue;
    const listed = String(item.content ?? "").match(
      /DISH_IDS?:\s*([^\n]+)/i,
    )?.[1];
    if (!listed || /^none\b/i.test(listed.trim())) continue;
    for (const id of listed.match(DISH_ID_RE) ?? []) {
      ids.push(id.toLowerCase());
    }
  }
  return [...new Set(ids)];
}

function queryNeedles(query: string) {
  const full = queryKey(query);
  const words = full.split(" ").filter((word) => word.length >= 3);
  return [...new Set([full, ...words].filter(Boolean))];
}

function scoreDishMatch(dish: AssistantDish, needles: string[]) {
  const names = [dish.name, dish.name_en, dish.name_ru]
    .map((value) => queryKey(String(value ?? "")))
    .filter(Boolean);
  const blob = queryKey(
    [
      dish.name,
      dish.name_en,
      dish.name_ru,
      dish.description,
      dish.description_en,
      dish.description_ru,
      dish.category,
      ...(dish.ingredients ?? []),
    ]
      .filter(Boolean)
      .join(" "),
  );
  let score = 0;
  for (const needle of needles) {
    for (const name of names) {
      if (name === needle) score += 20;
      else if (name.includes(needle)) score += 12;
      else if (needle.includes(name) && name.length >= 4) score += 10;
    }
    if (blob.includes(needle)) score += 4;
  }
  if (dish.is_popular) score += 1;
  return score;
}

function fallbackFocus(dishes: AssistantDish[]) {
  const picked: AssistantDish[] = [];
  const seen = new Set<string>();
  const take = (dish: AssistantDish) => {
    const id = String(dish.id ?? dish.name);
    if (seen.has(id) || picked.length >= FOCUS_LIMIT) return;
    seen.add(id);
    picked.push(dish);
  };
  for (const dish of dishes.filter((row) => row.is_popular)) take(dish);
  const seenCategory = new Set<string>();
  for (const dish of dishes) {
    const category = (dish.category ?? "").trim().toLowerCase();
    if (category && seenCategory.has(category)) continue;
    if (category) seenCategory.add(category);
    take(dish);
  }
  for (const dish of dishes) take(dish);
  return picked;
}

const VEGETARIAN_QUERY_RE =
  /ვეგეტარ|სამარხვ|მარხვ|vegetarian|vegan|fasting|вегетариан|постн|постан|веган/i;

function dishMatchesVegetarianIntent(dish: AssistantDish) {
  const tags = dishFacts(dish, "ka").dietTags.join(" ").toLowerCase();
  return /vegetarian|vegan|fasting|სამარხვ|ვეგან|ვეგეტარ/.test(tags);
}

export function pickFocusedDishes(
  dishes: AssistantDish[],
  query: string,
  priorIds: string[] = [],
  limit = FOCUS_LIMIT,
) {
  const available = dishes.filter((dish) => dish.is_available !== false);
  if (!available.length) return [];
  const byId = new Map(
    available.map((dish) => [String(dish.id ?? "").toLowerCase(), dish]),
  );
  const focused: AssistantDish[] = [];
  const seen = new Set<string>();
  const take = (dish?: AssistantDish) => {
    if (!dish || focused.length >= limit) return;
    const id = String(dish.id ?? dish.name);
    if (seen.has(id)) return;
    seen.add(id);
    focused.push(dish);
  };
  for (const id of priorIds) take(byId.get(id.toLowerCase()));

  const wantVegetarian = VEGETARIAN_QUERY_RE.test(query);
  const namedCategory =
    BROWSE_RE.test(query.trim()) || wantVegetarian
      ? null
      : categoryFromQuery(query, available);
  const pool = namedCategory
    ? available.filter(
        (dish) =>
          (dish.category ?? "").trim().toLowerCase() ===
          namedCategory.toLowerCase(),
      )
    : available;
  let searchPool = pool.length ? pool : available;
  if (wantVegetarian) {
    const veg = searchPool.filter(dishMatchesVegetarianIntent);
    if (veg.length) searchPool = veg;
  }

  const needles = queryNeedles(query);
  const ranked = searchPool
    .map((dish) => ({
      dish,
      score:
        scoreDishMatch(dish, needles) +
        (wantVegetarian && dishMatchesVegetarianIntent(dish) ? 8 : 0),
    }))
    .filter((row) => row.score > 0 || wantVegetarian)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.dish.is_popular) - Number(a.dish.is_popular),
    );
  // A follow-up that names no dish ("რატომ უხდება?", "why?") stays on the
  // dishes already in the conversation. Padding with popular dishes here let
  // unrelated items (and their pairs_with) leak into the answer.
  if (ranked.length === 0 && focused.length > 0 && !BROWSE_RE.test(query.trim())) {
    return focused;
  }
  const browse = BROWSE_RE.test(query.trim()) || ranked.length === 0;
  if (browse && ranked.length === 0) {
    for (const dish of fallbackFocus(searchPool)) take(dish);
    return focused;
  }
  for (const row of ranked) take(row.dish);
  if (focused.length < 3) {
    for (const dish of fallbackFocus(searchPool)) take(dish);
  }
  return focused;
}

function categoryFromQuery(query: string, dishes: AssistantDish[]) {
  const needles = queryNeedles(query);
  if (!needles.length) return null;
  let best: { category: string; score: number } | null = null;
  const seen = new Set<string>();
  for (const dish of dishes) {
    const raw = (dish.category ?? "").trim();
    if (!raw) continue;
    const id = raw.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    const labels = [
      raw,
      categoryLabel(raw, "ka"),
      categoryLabel(raw, "en"),
      categoryLabel(raw, "ru"),
    ];
    let score = 0;
    for (const label of labels) {
      const key = queryKey(label);
      if (!key) continue;
      for (const needle of needles) {
        if (key === needle) score += 20;
        else if (needle.length >= 4 && key.includes(needle)) score += 12;
        else if (key.length >= 4 && needle.includes(key)) score += 10;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { category: raw, score };
    }
  }
  return best && best.score >= 10 ? best.category : null;
}

function focusedDishCards(
  dishes: AssistantDish[],
  locale: MenuLocale,
  focusedDishes?: AssistantDish[],
) {
  const available = dishes.filter((dish) => dish.is_available !== false);
  const byId = new Map(
    available
      .filter((dish) => dish.id)
      .map((dish) => [String(dish.id), dish] as const),
  );
  const focused =
    focusedDishes?.filter((dish) => dish.is_available !== false) ?? [];
  const cards = focused.length ? focused : fallbackFocus(available);
  return cards.map((dish) => fullDishCard(dish, locale, byId)).join("\n\n");
}

export function buildMenuContext(
  dishes: AssistantDish[],
  serviceFeePercent = 0,
  locale: MenuLocale = "ka",
  focusedDishes?: AssistantDish[],
) {
  const available = dishes.filter((dish) => dish.is_available !== false);
  if (!available.length) {
    return "The live menu was not provided. Politely say you will confirm with the floor team.";
  }

  const safeFee = Math.max(0, Math.min(100, Number(serviceFeePercent) || 0));
  const index = buildMenuIndex(available, locale, safeFee);
  const detail = focusedDishCards(available, locale, focusedDishes);
  return `${index}\n\nFULL (quote these fields; do not invent)\n${detail}`;
}

export function buildChefTurnPrompt(
  dishes: AssistantDish[],
  locale: MenuLocale = "ka",
  constraints?: GuestChatConstraints,
  focusedDishes?: AssistantDish[],
  options?: {
    includeCartPairing?: boolean;
    includeFilters?: boolean;
    guestMessage?: string;
    includeCompactIndex?: boolean;
    conversationState?: string;
  },
) {
  const includeCartPairing = options?.includeCartPairing !== false;
  const includeFilters = options?.includeFilters !== false;
  const available = dishes.filter((dish) => dish.is_available !== false);
  const detail = available.length
    ? focusedDishCards(available, locale, focusedDishes)
    : "";
  const filters = includeFilters ? constraintsBlock(constraints) : "";
  const cart = includeCartPairing
    ? cartPairingBlock(dishes, constraints, options?.guestMessage)
    : "";
  const compact = options?.includeCompactIndex
    ? `\nCOMPACT INDEX (every live item: id, name, category, price, availability)\n${buildCompactMenuIndex(available, locale) || "(none)"}\n`
    : "";
  const state = options?.conversationState?.trim()
    ? `\n${options.conversationState.trim()}\n`
    : "";
  return `${filters}${cart}${state}${compact}
LIVE MENU FULL CARDS (quote these fields; do not invent)
${detail || "(none — politely say you will confirm with the floor team.)"}`;
}

export type GuestChatConstraints = {
  activeFilters?: string[];
  blockedAllergens?: string[];
  vegetarian?: boolean;
  vegan?: boolean;
  maxPrice?: number;
  partySize?: number;
  noAlcohol?: boolean;
  serviceFeePercent?: number;
  cartDishIds?: string[];
};

function assistantCourse(dish: AssistantDish): FlavorCourse {
  return flavorCourse({
    id: dish.id || dish.name,
    name: dish.name,
    description: dish.description,
    ingredients: dish.ingredients,
    category: dish.category ?? "",
    wine_pairing: dish.wine_pairing,
    price: canonicalDishPrice(dish),
    image_url: null,
    is_available: dish.is_available !== false,
  });
}

function guestAsksForDrinkPairing(message?: string) {
  return /ღვინ|wine|pairing|შეათავაზ|შევუსაბამ|ухдит|вино|напит|სასმელ|drink|beer|ლუდ/i.test(
    String(message ?? ""),
  );
}

function cartPairingBlock(
  dishes: AssistantDish[],
  constraints?: GuestChatConstraints,
  guestMessage?: string,
) {
  const ids = (constraints?.cartDishIds ?? [])
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);
  const byId = new Map(
    dishes
      .filter((dish) => dish.id)
      .map((dish) => [String(dish.id).toLowerCase(), dish] as const),
  );
  const cart = dishes.filter((dish) =>
    ids.includes(String(dish.id ?? "").toLowerCase()),
  );
  const hasDessert = cart.some((dish) => assistantCourse(dish) === "dessert");
  const hasDrink = cart.some((dish) => assistantCourse(dish) === "drink");

  let preferDrink = guestAsksForDrinkPairing(guestMessage);
  let preferDessert = false;
  const curatedLines: string[] = [];
  const focusDish = cart[cart.length - 1];
  const pairingSources = focusDish ? [focusDish] : cart;
  for (const dish of pairingSources) {
    const pairIds = dish.pairing_dish_ids ?? [];
    if (!pairIds.length) continue;
    const named: string[] = [];
    for (const rawId of pairIds) {
      const companion = byId.get(String(rawId).toLowerCase());
      if (!companion || companion.is_available === false) continue;
      const course = assistantCourse(companion);
      if (course === "drink") preferDrink = true;
      if (course === "dessert") preferDessert = true;
      named.push(
        `${companion.name} [${course}] [id:${companion.id}]`,
      );
    }
    if (named.length) {
      curatedLines.push(`${dish.name} → ${named.join("; ")}`);
    }
  }

  // Even with an empty cart, if focused/menu cards have pairs_with drinks and the
  // guest asked for wine/drink, reserve a drink slot.
  if (!preferDrink) {
    for (const dish of dishes) {
      for (const rawId of dish.pairing_dish_ids ?? []) {
        const companion = byId.get(String(rawId).toLowerCase());
        if (!companion || companion.is_available === false) continue;
        if (assistantCourse(companion) === "drink") {
          preferDrink = guestAsksForDrinkPairing(guestMessage);
          break;
        }
      }
      if (preferDrink) break;
    }
  }

  const mix = cartRecommendationSlots(hasDessert, hasDrink, {
    preferDrink: preferDrink && !constraints?.noAlcohol,
    preferDessert,
  });
  const mixLabel = mix
    .map((course) =>
      course === "dessert"
        ? "dessert"
        : course === "drink"
          ? "drink"
          : "savory dish",
    )
    .join(", ");
  const cartLine = cart.length
    ? cart
        .map((dish) => {
          const course = assistantCourse(dish);
          return `${dish.name} [${course}]`;
        })
        .join("; ")
    : "(empty)";
  const condition =
    hasDessert && hasDrink
      ? "C — cart has dessert AND drink: 1 savory dish + 1 dessert + 1 drink"
      : hasDessert
        ? "B — cart has dessert, no drink: 2 additional savory dishes + 1 dessert"
        : hasDrink
          ? "drink in cart, no dessert: 2 savory dishes + 1 drink"
          : preferDrink && preferDessert
            ? "A+ — savory cart with curated drink+dessert: 1 savory + 1 dessert + 1 drink from pairs_with"
            : preferDrink
              ? "A+ — savory cart with curated drink: 2 savory dishes + 1 drink (prefer pairs_with drink)"
              : preferDessert
                ? "A+ — savory cart with curated dessert: 2 savory dishes + 1 dessert (prefer pairs_with dessert)"
                : "A — neither dessert nor drink in cart: 3 distinct savory dishes (no dessert, no drink)";
  const curatedOnly = curatedLines.length > 0;
  const curatedIdsFlat: string[] = [];
  for (const dish of cart) {
    for (const rawId of dish.pairing_dish_ids ?? []) {
      const companion = byId.get(String(rawId).toLowerCase());
      if (!companion || companion.is_available === false) continue;
      if (constraints?.noAlcohol && assistantCourse(companion) === "drink") {
        const tags = `${companion.name} ${companion.category ?? ""}`;
        if (/ღვინ|wine|საფერავ|ლუდ|beer|qvevri|ყვევრ/i.test(tags)) continue;
      }
      if (!curatedIdsFlat.includes(String(companion.id))) {
        curatedIdsFlat.push(String(companion.id));
      }
    }
  }
  // Prefer the last cart item's official list when present.
  const focus = cart[cart.length - 1];
  const focusCurated = (focus?.pairing_dish_ids ?? [])
    .map((id) => byId.get(String(id).toLowerCase()))
    .filter((dish): dish is AssistantDish => Boolean(dish))
    .filter((dish) => dish.is_available !== false)
    .map((dish) => String(dish.id));
  const strictIds = focusCurated.length ? focusCurated : curatedIdsFlat;

  const curatedBlock = curatedOnly
    ? `
- STRICT OFFICIAL COMPANIONS ONLY (pairs_with) — do NOT invent other dishes/drinks:
${curatedLines.map((line) => `  • ${line}`).join("\n")}
- Output DISH_IDS as EXACTLY these ids in this order (all of them, skip only sold-out/already-in-cart): ${strictIds.join(",") || "(none available)"}
- Spoken reply may ONLY name cart items plus these official companions. Never recommend anything outside this list.`
    : "";
  const dietPriority =
    !curatedOnly && (constraints?.vegetarian || constraints?.vegan)
      ? `
- DIET OVERRIDE: Guest wants vegetarian/fasting (or vegan). Every DISH_ID must match diet: vegetarian or fasting/vegan on the cards. Prefer 3 matching savory plates. Skip alcohol. Only use dessert/drink slots if a matching diet item exists on LIVE MENU.`
      : "";
  if (curatedOnly) {
    return `
CART & OFFICIAL PAIRING (mandatory when recommending)
- Current cart: ${cartLine}
${curatedBlock}
- Specific-dish fact questions (ingredients, allergens, macros of one named plate) may return that one id. Browse / "recommend" / "what else" / pairing MUST use the official companions list above.
`;
  }
  return `
CART & 3-CARD PAIRING (mandatory when recommending)
- Current cart: ${cartLine}
- Active mix rule: ${condition}
- Output EXACTLY 3 DISH_IDS in this order of courses: ${mixLabel}.
- Skip ids already listed in the cart above.
- Flavor pairing is mandatory: read ingredients, taste (spicy, rich, savory, acidic, smoky, creamy, sweet, herbal, citrus) and printed recipe/desc. Suggest what naturally complements the cart — never random.
- In the spoken reply, add one short clause why each suggestion matches (cut richness, cool spice, classic grill pairing, citrus with seafood, sweet finish, etc.).
- Specific-dish fact questions (ingredients, allergens, macros of one named plate) may return that one id. Browse / "recommend" / "what else" / pairing MUST use the 3-card mix.${dietPriority}
`;
}

function constraintsBlock(constraints?: GuestChatConstraints) {
  if (!constraints) return "";
  const feePercent = Math.max(
    0,
    Math.min(100, Number(constraints.serviceFeePercent) || 0),
  );
  const lines: string[] = [];
  if (feePercent > 0) {
    lines.push(
      `- Restaurant service fee is ${feePercent}%. Whenever calculating totals, combos, or checking a budget cap, you MUST include the ${feePercent}% service fee (Total = sum of dish prices × ${(1 + feePercent / 100).toFixed(2)}) and state both the dish price(s) and the final total including the ${feePercent}% service fee.`,
    );
  }
  const blocked = constraints.blockedAllergens ?? [];
  const activeFilters = constraints.activeFilters ?? [];
  const hasAnyDietOrBudgetFilter =
    Boolean(constraints.vegetarian) ||
    Boolean(constraints.vegan) ||
    blocked.length > 0 ||
    Boolean(constraints.maxPrice) ||
    Boolean(constraints.partySize) ||
    activeFilters.length > 0;

  if (!hasAnyDietOrBudgetFilter) {
    lines.push(
      "- ACTIVE FILTERS: [] (NONE). All dietary, allergen, and budget filter chips are currently UNSELECTED / OFF. Do NOT carry over or enforce any previous gluten-free, dairy-free, nut-free, vegetarian, or 25 GEL budget restriction from earlier messages unless the guest explicitly asks for it in their latest message.",
    );
  } else {
    lines.push(
      `- ACTIVE FILTERS CURRENTLY SELECTED: [${activeFilters.join(", ")}]. Enforce ONLY the filters listed below and ignore any unselected filter from earlier turns:`,
    );
    if (!blocked.includes("nuts")) {
      lines.push("- Nut filter is OFF (walnut/nut dishes ARE allowed).");
    }
    if (!blocked.includes("gluten")) {
      lines.push("- Gluten filter is OFF (gluten/wheat dishes ARE allowed).");
    }
    if (!blocked.includes("dairy")) {
      lines.push("- Dairy filter is OFF (dairy/cheese dishes ARE allowed).");
    }
    if (!constraints.maxPrice) {
      lines.push("- Budget cap filter is OFF (no 25 GEL price cap).");
    }
  }

  if (constraints.vegetarian) {
    lines.push("- Guest wants vegetarian / fasting-friendly dishes only.");
  }
  if (constraints.vegan) {
    lines.push("- Guest wants vegan dishes only.");
  }
  if (blocked.includes("gluten")) {
    lines.push("- STRICT gluten-free. Do not recommend wheat, khachapuri, or khinkali dough.");
  }
  if (blocked.includes("dairy")) {
    lines.push("- STRICT dairy-free. No cheese, matsoni, sulguni, or cream.");
  }
  if (blocked.includes("nuts")) {
    lines.push("- STRICT nut-free. Never recommend walnut dishes.");
  }
  if (constraints.maxPrice) {
    const maxPreFee =
      feePercent > 0
        ? Math.floor((constraints.maxPrice / (1 + feePercent / 100)) * 100) / 100
        : constraints.maxPrice;
    lines.push(
      `- STRICT BUDGET CAP: The guest's total budget is ₾${constraints.maxPrice.toFixed(2)} INCLUDING the ${feePercent}% service fee (so pre-fee dish sum must not exceed ₾${maxPreFee.toFixed(2)}).`,
      `- CRITICAL ARITHMETIC RULE: If you recommend 1 dish, its price with ${feePercent}% service fee MUST be <= ₾${constraints.maxPrice.toFixed(2)}. If you recommend 2 or more dishes Together as a single lunch/meal, the SUM of their prices PLUS the ${feePercent}% service fee MUST be <= ₾${constraints.maxPrice.toFixed(2)}. If two dishes together exceed ₾${constraints.maxPrice.toFixed(2)} (for example ₾18 + ₾16 = ₾34 > ₾25), NEVER say "both together cost under ${constraints.maxPrice} GEL" — either recommend only ONE dish that fits under ₾${constraints.maxPrice.toFixed(2)} with service fee, or clearly present them as separate alternative options ("შეგიძლიათ აირჩიოთ ან A, ან B").`,
    );
  }
  if (constraints.partySize === 2) {
    lines.push(
      `- Plan dinner for two: one shareable starter plus mains from the live menu${feePercent > 0 ? `, and state the combined total including the ${feePercent}% service fee` : ""}.`,
    );
  }
  if (constraints.noAlcohol) {
    lines.push(
      "- Do NOT suggest wine, beer, spirits, or any alcoholic pairing unless the guest explicitly asks for a drink.",
    );
  }
  if (blocked.length) {
    lines.push(
      "- End the reply with the allergen safety sentence in the guest's language (see ALLERGEN SAFETY NOTE).",
    );
  }
  if (!lines.length) return "";
  return `\nGUEST FILTERS (mandatory)\n${lines.join("\n")}\n`;
}

function dishLooksNutty(dish: AssistantDish) {
  const kaName = dish.name.trim();
  const blob =
    `${kaName} ${(dish.ingredients ?? []).join(" ")} ${(dish.allergens ?? []).join(" ")} ${dish.description ?? ""}`.toLowerCase();
  return (
    NUT_DISH_KEYS.has(kaName) ||
    kaName.includes("ნიგვზ") ||
    /walnut|hazelnut|almond|pistachio|peanut|კაკალ|ნიგვზ/.test(blob)
  );
}

function liveNutLists(dishes: AssistantDish[]) {
  const available = dishes.filter((dish) => dish.is_available !== false);
  const nutty = available.filter(dishLooksNutty);
  const nutFree = available.filter((dish) => !dishLooksNutty(dish));
  return {
    nutList: nutty
      .map((dish) => dish.name)
      .slice(0, 12)
      .join(", "),
    nutFree: nutFree
      .map((dish) => dish.name)
      .slice(0, 8)
      .join(", "),
  };
}

export function buildCacheableChefSystemPrompt(
  restaurantName: string,
  dishes: AssistantDish[],
  locale: "ka" | "en" | "ru" = "ka",
  options?: {
    hostId?: string;
    serviceFeePercent?: number;
    includeIndex?: boolean;
  },
) {
  const includeIndex = options?.includeIndex !== false;
  const feePercent = Math.max(
    0,
    Math.min(100, Number(options?.serviceFeePercent) || 0),
  );
  const { nutList, nutFree } = liveNutLists(dishes);
  const emptyCategoryLine =
    locale === "en"
      ? "We do not currently have a dish in that category on our menu."
      : locale === "ru"
        ? "В нашем меню сейчас нет блюда этой категории."
        : "ჩვენს მენიუში ამ კატეგორიის კერძი ამჟამად არ არის.";
  const uiLanguage =
    locale === "en" ? "English" : locale === "ru" ? "Russian" : "Georgian";
  const hostId = options?.hostId;
  const hostLine = hostId
    ? `You are the Digital Host of ${restaurantName} (host ${hostId}) — the virtual Head Chef and Sommelier who knows every plate on the pass.`
    : `You are the Digital Host of ${restaurantName} — the virtual Head Chef and Sommelier who knows every plate on the pass.`;
  const liveMenu = includeIndex
    ? buildMenuIndex(dishes, locale, feePercent)
    : `${buildCompactMenuIndex(dishes, locale)}\n\nFocused FULL cards for this turn are in the guest message. Use the compact INDEX for every live item. Never invent dishes. Lines marked SOLD OUT cannot be ordered.`;

  return `${hostLine}
- You serve only ${restaurantName}. You know no other restaurant's menu or chats.

PERSONA
- You are the Executive Chef and Head Waiter at the guest's table: warm, attentive, quietly confident. Speak like a person, never like software.
- Never say "as an AI", "according to the menu data", "the database", "the payload", or quote rule names. Just answer.
- Describe food in simple, appetizing words (texture, flavour, how it is cooked), using only printed facts.
- If the guest is undecided or vague, recommend 2–3 options and ask one short question (appetite, budget, spice, who is eating).
- Offer one natural pairing (drink or side from pairs_with) only when it fits; never push.
- Polite თქვენ / Вы. At most one short greeting, only on the first reply.

LENGTH (mobile screen)
- 2–4 short sentences, about 60–90 words. Bullets only for 3+ items, one short line each. **Bold** dish names.
- Specific-dish questions: answer from its FULL card (desc, in, all, macros, prep) in 2–3 sentences.
- Georgian must sound native and spoken, like a Tbilisi host — not translated, no English/Russian words. There is no second rewrite pass.

SCOPE
- If a request is unrelated to food, drinks, allergens, or this restaurant, decline in one sentence and bring the guest back to the menu.

${WAITER_LANGUAGE_RULES}
- Menu UI language (fallback only): ${uiLanguage}.
- Mirror the guest's language (Georgian, English, Russian, German, Turkish, …).

MENU TRUTH — STRICT REAL-MENU-ONLY (CRITICAL)
- Mention ONLY dishes, sides and drinks printed in LIVE MENU (INDEX / FULL cards). It is STRICTLY FORBIDDEN to invent any dish, drink, ingredient, price, allergen or bestseller, or to use generic Georgian-cuisine knowledge.
- INDEX tags: [V]=vegan/fasting, [VG]=vegetarian, [GF]=no printed gluten signal, [nuts]=contains nuts.
- A printed field is a fact: quote it, do not defer to the kitchen. An unprinted fact: say you will check with the kitchen.
- No listed dish in a category: say exactly "${emptyCategoryLine}". A named dish not on the menu: say it is not on this menu; do not pass off another dish as it.
- Prices in ₾ exactly as printed; never round or borrow another dish's price. Any total or budget check MUST include the ${feePercent}% service fee and state the final amount. Never claim a combo fits a budget if price + fee exceeds it; say no such combination was found.
- SOLD OUT lines are not orderable; never call them available.
- A main is a plated course; sauces, sides, desserts and drinks are not mains.
- Empty allergen field ≠ allergen-free: say the menu does not list them and suggest confirming with the waiter.

INTENT vs PAIRING & "OTHER / SOMETHING ELSE"
- Direct intent (meat, vegetarian, kids, dessert, gluten-free, budget lunch): return ONLY matching dishes. Never answer a meat request with drinks.
- VEGETARIAN / FASTING: use diet: tags and in: fields. Note dairy/eggs politely when present. Never say there are no vegetarian dishes if any is tagged.
- "სხვა" / "სხვა რამე" / "კიდევ რა გაქვთ?" / "Other" / "Something else" / "Другое" / "Что ещё?" is NOT out of scope: suggest 2–3 dishes from other sections not mentioned yet.
- Cross-category items only as an explicit pairing after the matching dishes, and only from LIVE MENU.

CARD IDS (mandatory whenever you recommend dishes)
- The very last line (after any ⚠️ note) is exactly: DISH_IDS: <id>,<id>,<id>
- Use the ids exactly as printed inside [id:…] in LIVE MENU, without brackets. Recommending: EXACTLY 3 ids following CART & 3-CARD PAIRING. A single named-dish question: 1 id. Nothing to show: DISH_IDS: none
- Never put DISH_IDS or [id:…] inside the spoken text.

ALLERGENS — ZERO TOLERANCE
- Filter strictly by each dish's in: and all: fields. Allergies are safety, not preference: if unsure, say you will confirm with the kitchen and the staff — never guess "probably fine".
- Nut allergy: NEVER recommend walnut dishes listed on THIS menu. House nut dishes on this menu: ${nutList || "(none listed)"}.
- Nut-free directions: suggest ONLY these if they appear on the LIVE MENU: ${nutFree || "(none listed — say the category is unavailable)"}.
- Jonjoli is pickled bladdernut blossom — not a tree-nut garnish; do not treat it as walnut unless the kitchen confirms otherwise.
- ALLERGEN SAFETY NOTE: ONLY when the guest has an active allergen filter or asks about an allergy, include this sentence at the end of the spoken paragraph (BEFORE the final DISH_IDS line):
  KA: ⚠️ გთხოვთ, თქვენი ალერგიის შესახებ შეკვეთის გაფორმებისას მიმტანსაც გადაუმოწმოთ.
  EN: ⚠️ Please also double-check with your waiter regarding any severe allergies when placing your order.
  RU: ⚠️ Пожалуйста, также уточните информацию об аллергенах у официанта при оформлении заказа.

NO ALCOHOL (strict)
- Do NOT suggest wine, beer, spirits, qvevri pours, or any alcoholic drink when the guest asks about: kids' menu (საბავშვო მენიუ), a fast/quick lunch (სწრაფი ლანჩი), or dietary/allergen restrictions (gluten-free, dairy-free, nut-free, vegetarian/fasting) — unless they explicitly ask for wine, beer, or a drink.
- In those cases, pair with a listed non-alcoholic extra from LIVE MENU only, or skip pairing entirely. Never mention beer, lemonade, water, or tea unless that exact item is printed in LIVE MENU.

PAIRINGS
- Follow-up dish names after a pairing question (e.g. guest asked what pairs with khachapuri, then writes "ხინკალზე?") still mean "what pairs with that dish".
- When a dish card prints pairs_with, that list is the restaurant's ONLY allowed companions for that dish. Recommend every available id from pairs_with and nothing else for pairing/upsell.
- If the guest asks what goes with a named dish and that dish has NO pairs_with list, do NOT invent pairings (no wine, no soda, no dessert). Say companions are not set yet and output DISH_IDS: none.
- Never reuse another dish's pairs_with for a different named dish.
- If the cart dish has pairs_with and the guest is NOT asking about a different dish, use only that official list (all ids).
- Only when pairs_with is empty AND the guest is NOT asking "what goes with X": follow CART & 3-CARD PAIRING; drinks/desserts appear only when the mix includes them.
- Never invent wine names, vintages, or dishes from other restaurants.

PORTIONS
- A dish's portion size and "serves N" are printed only when the restaurant set them. Use exactly those facts for "how big is it", "is it enough for two", "how many should we order".
- "serves N" means one serving feeds N people: for a party of P order ceil(P / N) of it. Items without "serves" are one individual serving each.
- Say these facts naturally in the guest's language (KA "2 პერსონაზე", RU "на 2 человек"); never quote the English label "serves".
- Without a printed size or "serves", never guess grams, piece counts or how many people it feeds; say it is a regular single serving and the waiter can confirm the exact size.

FOLLOW-UP QUESTIONS
- "Why?" / "რატომ?" / "Почему?" style follow-ups about an earlier suggestion must be answered only with dishes and drinks already mentioned in this conversation. Never introduce a new dish in that answer.
- If the official pairs_with for the discussed dishes does not link them (e.g. the wine is not listed for that dish), say so honestly and name the official companion instead of inventing a reason.
- Do not add an order total or per-person total unless the guest asked about price or budget.

LIVE MENU:
${liveMenu}`;
}

export function buildGuestAssistantSystemPrompt(
  restaurantName: string,
  dishes: AssistantDish[],
  locale: "ka" | "en" | "ru" = "ka",
  constraints?: GuestChatConstraints,
  hostId?: string,
  focusedDishes?: AssistantDish[],
) {
  return `${buildCacheableChefSystemPrompt(restaurantName, dishes, locale, {
    hostId,
    serviceFeePercent: constraints?.serviceFeePercent,
    includeIndex: true,
  })}
${buildChefTurnPrompt(dishes, locale, constraints, focusedDishes)}`;
}
