import type { AssistantDish } from "@/lib/ai-assistant";
import type { ChefActiveConstraints } from "@/lib/chef-constraints";
import { canonicalDishPrice, resolveMenuServing, type DrinkPour } from "@/lib/menu-lane";
import { dishNameFromFields, type MenuLocale } from "@/lib/menu-copy";
import { requestedPour } from "@/lib/chef-catalog-facts";

export type ChefLastIntent =
  | "fact"
  | "recommend"
  | "pairing"
  | "budget"
  | "category"
  | "off_topic"
  | "other";

/** Last budget meal plan, so a drink follow-up can pair with it and stay in budget. */
export type ChefBudgetPlan = {
  budget: number;
  party: number;
  feePercent: number;
  strict: boolean;
  items: Array<{ id: string; qty: number; unit: number }>;
  /** The chef just offered a drink and is waiting for the guest to pick a type. */
  awaitingDrink: boolean;
};

export type ChefConversationState = {
  budgetPlan?: ChefBudgetPlan | null;
  lastReturnedDishIds: string[];
  lastSubjectDishId: string | null;
  activeAllergens: string[];
  activeDiet: "none" | "vegetarian" | "vegan" | "fasting";
  activeMaxPrice: number | null;
  activePartySize: number | null;
  lastIntent: ChefLastIntent;
};

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export function emptyChefConversationState(): ChefConversationState {
  return {
    lastReturnedDishIds: [],
    lastSubjectDishId: null,
    activeAllergens: [],
    activeDiet: "none",
    activeMaxPrice: null,
    activePartySize: null,
    lastIntent: "other",
  };
}

function parseBudgetPlan(raw: unknown): ChefBudgetPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<ChefBudgetPlan>;
  const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : NaN);
  const budget = num(value.budget);
  const party = num(value.party);
  if (!(budget > 0) || !(party >= 1 && party <= 20)) return null;
  const items = Array.isArray(value.items)
    ? value.items
        .slice(0, 20)
        .map((item) => ({
          id: String(item?.id ?? "").trim().toLowerCase(),
          qty: Math.max(1, Math.min(50, Math.round(num(item?.qty)) || 1)),
          unit: Math.max(0, num(item?.unit) || 0),
        }))
        .filter((item) => /^[0-9a-f-]{36}$/.test(item.id))
    : [];
  if (!items.length) return null;
  return {
    budget,
    party: Math.round(party),
    feePercent: Math.max(0, Math.min(100, num(value.feePercent) || 0)),
    strict: Boolean(value.strict),
    items,
    awaitingDrink: Boolean(value.awaitingDrink),
  };
}

export function parseChefConversationState(raw: unknown): ChefConversationState {
  const empty = emptyChefConversationState();
  if (!raw || typeof raw !== "object") return empty;
  const value = raw as Partial<ChefConversationState>;
  const ids = Array.isArray(value.lastReturnedDishIds)
    ? value.lastReturnedDishIds.map((id) => String(id).trim().toLowerCase()).filter(Boolean)
    : [];
  const diet = value.activeDiet;
  return {
    budgetPlan: parseBudgetPlan(value.budgetPlan),
    lastReturnedDishIds: ids,
    lastSubjectDishId: value.lastSubjectDishId
      ? String(value.lastSubjectDishId).trim().toLowerCase()
      : null,
    activeAllergens: Array.isArray(value.activeAllergens)
      ? value.activeAllergens.map((tag) => String(tag).trim()).filter(Boolean)
      : [],
    activeDiet:
      diet === "vegetarian" || diet === "vegan" || diet === "fasting"
        ? diet
        : "none",
    activeMaxPrice:
      typeof value.activeMaxPrice === "number" && value.activeMaxPrice > 0
        ? value.activeMaxPrice
        : null,
    activePartySize:
      typeof value.activePartySize === "number" && value.activePartySize > 0
        ? value.activePartySize
        : null,
    lastIntent:
      value.lastIntent === "fact" ||
      value.lastIntent === "recommend" ||
      value.lastIntent === "pairing" ||
      value.lastIntent === "budget" ||
      value.lastIntent === "category" ||
      value.lastIntent === "off_topic"
        ? value.lastIntent
        : "other",
  };
}

export function parseDishIdsFromReply(text: string) {
  const listed = String(text ?? "").match(/DISH_IDS?:\s*([^\n]+)/i)?.[1] ?? "";
  if (!listed || /^none\b/i.test(listed.trim())) return [];
  return [...new Set((listed.match(UUID_RE) ?? []).map((id) => id.toLowerCase()))];
}

export function dishLooksLikeDrink(dish: AssistantDish) {
  const blob = `${dish.category ?? ""} ${dish.name} ${dish.name_en ?? ""} ${dish.name_ru ?? ""}`;
  return /სასმელ|ღვინ|ლუდ|ყავა|ჩაი|კოქტეილ|წყალ|ლიმონათ|\b(?:drinks?|beverages?|wines?|beers?|coffee|teas?|cocktails?|water|lemonade)\b|напит|вин[оа]|пив|кофе|чай|коктейл|вод[аы]|лимонад/i.test(
    blob,
  );
}

export function chefFollowUpOrdinal(message: string): number | null {
  const text = message.trim().toLowerCase();
  if (/\b(?:the )?first(?: one)?\b|\b1st\b|პირველ|первый/i.test(text)) return 0;
  if (/\b(?:the )?second(?: one)?\b|\b2nd\b|მეორე|второй/i.test(text)) return 1;
  if (/\b(?:the )?third(?: one)?\b|\b3rd\b|მესამე|третий/i.test(text)) return 2;
  return null;
}

export function isChefPronounFollowUp(message: string) {
  const text = message.trim();
  if (!text || text.length > 80) return false;
  return /^(?:what|which|is|does|do|how|and|რა|არის|აქვს|შეიცავს|что|какой|есть|содержит|а\b)/i.test(
    text,
  )
    ? /(?:\bit\b|\bthat\b|\bthis\b|\bthem\b|the (?:dish|main|plate|second|first)|მას|ამას|ამ კერძ|ის|его|ей|этому|это блюдо)/i.test(
        text,
      ) || chefFollowUpOrdinal(text) != null
    : chefFollowUpOrdinal(text) != null;
}

export function isChefFactFollowUp(message: string) {
  return /spicy|ცხარ|остр|nuts?|ნიგვზ|თხილ|орех|gluten|გლუტენ|dairy|(?<![ა-ჰ])რძ|аллерг|allergen|ingredients?|ინგრედიენტ|price|how much|ღირს|стоит|available|გაქვთ|prep|minutes|წუთ/i.test(
    message,
  );
}

export function pickSubjectIdFromState(input: {
  message: string;
  dishes: AssistantDish[];
  state: ChefConversationState;
  pairing: boolean;
}) {
  const ordinal = chefFollowUpOrdinal(input.message);
  const returned = input.state.lastReturnedDishIds;
  if (ordinal != null && returned[ordinal]) return returned[ordinal]!;
  const byId = new Map(
    input.dishes
      .filter((dish) => dish.id)
      .map((dish) => [String(dish.id).toLowerCase(), dish] as const),
  );
  const returnedDishes = returned
    .map((id) => byId.get(id))
    .filter((dish): dish is AssistantDish => Boolean(dish));
  const foodCards = returnedDishes.filter((dish) => !dishLooksLikeDrink(dish));
  if (input.pairing) {
    const lastSubject = input.state.lastSubjectDishId
      ? byId.get(input.state.lastSubjectDishId)
      : null;
    if (lastSubject && !dishLooksLikeDrink(lastSubject)) {
      return String(lastSubject.id).toLowerCase();
    }
    if (foodCards[0]?.id) return String(foodCards[0].id).toLowerCase();
  }
  if (input.state.lastSubjectDishId && byId.has(input.state.lastSubjectDishId)) {
    return input.state.lastSubjectDishId;
  }
  if (foodCards[0]?.id) return String(foodCards[0].id).toLowerCase();
  return returned[0] ?? null;
}

const FOOD_SCOPE_RE =
  /menu|dish|food|drink|wine|allergen|price|recommend|pair|budget|table|order|waiter|restaurant|khinkali|khachapuri|მენიუ|კერძ|სასმელ|ღვინ|ალერგ|ღირს|მირჩი|შევუსაბამ|ბიუჯეტ|რესტორან|меню|блюд|напит|вино|аллерг|стоит|посовет|сочета|бюджет|ресторан/i;

const OFF_TOPIC_RE =
  /weather|forecast|bitcoin|crypto|stock market|football score|nba|election|homework|write (?:me )?(?:code|python|javascript)|who won|lottery|horoscope|ამინდ|ბიტკოინ|კრიპტო|საფეხბურთ|არჩევნ|საშინაო დავალებ|პითონ|погода|биткоин|крипт|футбол|выбор|домашн|питон/i;

export function isClearlyOffTopicQuestion(message: string) {
  const text = message.trim();
  if (!text) return false;
  if (FOOD_SCOPE_RE.test(text)) return false;
  return OFF_TOPIC_RE.test(text);
}

export function offTopicRefusal(locale: MenuLocale) {
  if (locale === "en") {
    return "I can help with this restaurant's menu, dishes, drinks, prices, allergens, and pairings. Please ask about the menu.\nDISH_IDS: none";
  }
  if (locale === "ru") {
    return "Я помогаю с меню этого ресторана: блюда, напитки, цены, аллергены и сочетания. Пожалуйста, спросите о меню.\nDISH_IDS: none";
  }
  return "მე ვეხმარები ამ რესტორნის მენიუში: კერძები, სასმელები, ფასები, ალერგენები და შეხამება. გთხოვთ, მენიუს შესახებ მკითხოთ.\nDISH_IDS: none";
}

export function inferChefSelectedTag(input: {
  message: string;
  selectedTag?: string | null;
  vegetarian?: boolean;
  vegan?: boolean;
}) {
  if (input.vegetarian || input.vegan) return "";
  const message = input.message.trim();
  if (/არ\s+მინდა\s+ხორც|უხორც|no\s+meat|without\s+meat|без\s+мяс/i.test(message)) {
    return "";
  }
  const requested = input.selectedTag?.trim() ?? "";
  const factualMeat =
    /(?:does|do|is|has|have|contains?).{0,24}(?:meat|meat dish)|(?:meat|ხორც).{0,24}(?:have|contain|in|აქვს|შეიცავს)|how much is the meat|რა ღირს.{0,20}ხორც|есть ли мясо/i.test(
      message,
    );
  if (factualMeat) return requested && requested.toLowerCase() !== "meat" ? requested : "";
  if (/how much|price|ingredients?|allergens?|available|prep|რა ღირს|ინგრედიენტ|ალერგენ|сколько стоит/i.test(message)) {
    return requested && requested.toLowerCase() !== "meat" ? requested : "";
  }
  if (requested && requested.toLowerCase() !== "meat") return requested;
  if (
    requested.toLowerCase() === "meat" &&
    /recommend|suggest|show|მირჩი|რა გაქვთ|посовет|мясн/i.test(message)
  ) {
    return "meat";
  }
  if (
    /recommend|suggest|show me|მირჩიე|მირჩიეთ|რა გაქვთ|посовет/i.test(message) &&
    /ხორც|მწვად|steak|meat|мяс|говяд|kebab|ქაბაბ/i.test(message)
  ) {
    return "meat";
  }
  return "";
}

export function inferLastIntent(message: string): ChefLastIntent {
  if (isClearlyOffTopicQuestion(message)) return "off_topic";
  if (/pair|goes with|შევუსაბამ|შეეხამ|сочета|с чем/i.test(message)) return "pairing";
  if (/₾|gel|lari|budget|ბიუჯეტ|ლარ/i.test(message)) return "budget";
  if (/how much|price|ingredients?|allergens?|available|prep|ღირს|ინგრედიენტ|ალერგ/i.test(message)) {
    return "fact";
  }
  if (/recommend|suggest|მირჩი|посовет|what else|სხვა/i.test(message)) return "recommend";
  if (/dessert|salad|soup|drink|wine|main|დესერტ|სალათ|სუპ|სასმელ|ღვინ|ძირითად/i.test(message)) {
    return "category";
  }
  return "other";
}

export function nextChefConversationState(input: {
  previous: ChefConversationState;
  constraints: ChefActiveConstraints;
  reply: string;
  message: string;
  subjectDishId?: string | null;
  /** Set by a budget plan / drink follow-up; any other turn clears it. */
  budgetPlan?: ChefBudgetPlan | null;
}): ChefConversationState {
  const ids = parseDishIdsFromReply(input.reply);
  const diet: ChefConversationState["activeDiet"] = input.constraints.vegan
    ? "vegan"
    : input.constraints.vegetarian
      ? "vegetarian"
      : "none";
  return {
    budgetPlan: input.budgetPlan ?? null,
    lastReturnedDishIds: ids.length ? ids : input.previous.lastReturnedDishIds,
    lastSubjectDishId:
      input.subjectDishId ??
      ids[0] ??
      input.previous.lastSubjectDishId,
    activeAllergens: [...input.constraints.blockedAllergens],
    activeDiet: diet,
    activeMaxPrice: input.constraints.maxPrice ?? null,
    activePartySize: input.constraints.partySize ?? null,
    lastIntent: inferLastIntent(input.message),
  };
}

export function chefStatePromptSummary(
  state: ChefConversationState,
  constraints: ChefActiveConstraints,
) {
  return [
    "CONVERSATION STATE (authoritative; do not forget earlier constraints)",
    `- lastReturnedDishIds: ${state.lastReturnedDishIds.join(",") || "(none)"}`,
    `- lastSubjectDishId: ${state.lastSubjectDishId ?? "(none)"}`,
    `- lastIntent: ${state.lastIntent}`,
    `- activeAllergens: ${constraints.blockedAllergens.join(",") || "(none)"}`,
    `- activeDiet: ${state.activeDiet === "none" && constraints.vegetarian ? "vegetarian" : constraints.vegan ? "vegan" : state.activeDiet}`,
    `- activeMaxPrice: ${constraints.maxPrice ?? "(none)"}`,
    `- activePartySize: ${constraints.partySize ?? "(none)"}`,
    "- Follow-ups such as it / that / the second one refer to lastReturnedDishIds in order.",
    "- Pairing follow-ups after a main + drink card set refer to the food/main card, never the drink.",
  ].join("\n");
}

export function quotedChatCardPrice(
  dish: {
    price?: number | null;
    glass_price?: number | null;
    bottle_price?: number | null;
  },
  message: string,
) {
  const pour: DrinkPour | null = requestedPour(message);
  const serving = resolveMenuServing(dish, pour);
  return serving?.price ?? canonicalDishPrice(dish);
}

export function disambiguateChatCardTitle(
  dish: { name: string; name_en?: string | null; name_ru?: string | null; category?: string | null },
  locale: MenuLocale,
  siblings: Array<{ id?: string; name: string; name_en?: string | null; name_ru?: string | null }>,
  _id?: string,
) {
  const title = dishNameFromFields(dish, locale) || dish.name;
  const duplicates = siblings.filter((row) => {
    const other = dishNameFromFields(row, locale) || row.name;
    return other === title;
  });
  if (duplicates.length < 2) return title;
  const category = dish.category?.trim();
  return category ? `${title} (${category})` : title;
}
