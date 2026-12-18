import {
  pickFocusedDishes,
  type AssistantDish,
} from "@/lib/ai-assistant";
import { isChefFactTurn, isChefRecommendTurn } from "@/lib/chat-suggestions";
import {
  dishDietLabels,
  dishMatchesDiet,
  inferDietFromText,
} from "@/lib/guest-diet";
import {
  formatMacro,
  hasDishNutrition,
  parseNutritionInput,
  parsePrepMinutes,
} from "@/lib/dish-nutrition";
import {
  allergenLabel,
  dishNameFromFields,
  formatGel,
  ingredientLabel,
  ui,
  type MenuLocale,
} from "@/lib/menu-copy";
import { canonicalDishPrice, resolveMenuServing, type DrinkPour } from "@/lib/menu-lane";
import { cartTotals } from "@/lib/service-fee";
import {
  budgetAmount, buildLocalChefGlobalReply, countBeforeUnit, feeInclusive, fitsLimit, hasBudget,
  hasServing, isExactMenuName, isSideCategory, localText, matchesCatalogType, mentionedMenuDishes, servingQuote,
  requestedPour, strictlyUnder, validBudgetPrompt, type CatalogType,
} from "@/lib/chef-catalog-facts";
export { buildLocalChefGlobalReply } from "@/lib/chef-catalog-facts";
import { repairParenthesizedTokens } from "@/lib/menu-list-normalize";
import { polishGeorgianGrammar } from "@/lib/ai/waiter";
import {
  filterDishesForChefConstraints,
  partySizeFromText,
  unknownAllergenWarning,
  type ChefActiveConstraints,
} from "@/lib/chef-constraints";
import {
  chefFollowUpOrdinal,
  isChefFactFollowUp,
  isChefPronounFollowUp,
  pickSubjectIdFromState,
  type ChefBudgetPlan,
  type ChefConversationState,
} from "@/lib/chef-chat-state";
import { localizePortionSize, parseServes, servesLabel, servesOf, servingsFor } from "@/lib/dish-portion";

/** Bottles for a party: the restaurant-set "serves", else ~4 glasses a bottle. */
function bottlesFor(dish: AssistantDish, party: number) {
  return parseServes(dish.serves) ? servingsFor(dish, party) : Math.ceil(Math.max(1, party) / 4);
}

export type ChefFactKind =
  | "price"
  | "ingredients"
  | "allergens"
  | "macros"
  | "prep"
  | "portion"
  | "availability";

function stripKaEnding(word: string) {
  if (word.length < 4 || !/[\u10A0-\u10FF]/.test(word)) return word;
  const stripped = word.replace(
    /(?:ებისა|ების|ებს|ებით|ებში|ებზე|ისა|ის|ითა|ით|ში|ზე|თან|სა|ს|მა|ად|ი)$/u,
    "",
  );
  return stripped.length >= 3 ? stripped : word;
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

function queryTokens(raw: string) {
  return queryKey(raw)
    .split(" ")
    .filter((word) => word.length >= 3)
    .flatMap((word) => {
      const stem = stripKaEnding(word);
      return stem === word ? [word] : [word, stem];
    });
}

/** Category words alone must not resolve a dish (e.g. "მარსის სუპი" ≠ cream soup). */
const GENERIC_DISH_NEEDLES = new Set([
  "სუპ",
  "soup",
  "суп",
  "სალათ",
  "salad",
  "салат",
  "ღვინ",
  "wine",
  "вино",
  "კერძ",
  "dish",
  "მენიუ",
  "menu",
  "წვნიან",
]);

function scoreDishMatch(dish: AssistantDish, needles: string[]) {
  const names = [dish.name, dish.name_en, dish.name_ru]
    .map((value) => queryKey(String(value ?? "")))
    .filter(Boolean);
  const nameTokens = names.flatMap((name) => queryTokens(name));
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
  const blobTokens = new Set(queryTokens(blob));
  let score = 0;
  let specificHits = 0;
  for (const needle of needles) {
    const generic = GENERIC_DISH_NEEDLES.has(needle);
    let hit = 0;
    for (const name of names) {
      if (name === needle) hit = Math.max(hit, 20);
      else if (name.includes(needle)) hit = Math.max(hit, 12);
      else if (needle.includes(name) && name.length >= 4) hit = Math.max(hit, 10);
    }
    for (const token of nameTokens) {
      if (token === needle) hit = Math.max(hit, 14);
    }
    if (blob.includes(needle) || blobTokens.has(needle)) {
      hit = Math.max(hit, generic ? 0 : 4);
    }
    if (!hit) continue;
    if (generic) {
      // Generic tokens only reinforce an already-specific match.
      continue;
    }
    specificHits += 1;
    score += hit;
  }
  if (!specificHits) return 0;
  return score;
}

export function detectChefFactKind(message: string): ChefFactKind | null {
  const text = message.trim();
  if (/^(?:do you (?:have|serve)|у вас есть|есть(?: ли)?(?: у вас)?|გაქვთ(?: თუ არა)?)\s+/iu.test(text) || /\sგაქვთ[?!.\s]*$|^is .+ on (?:your|the) menu[?!.\s]*$/iu.test(text)) return "availability";
  if (/how (?:much time|long)|сколько (?:времени|минут)|რამდენ ხან/iu.test(text)) return "prep";
  // Size / "is it enough for two" — never a budget question ("100 ლარი გვეყოფა?").
  if (PORTION_ASK_RE.test(text) && !hasBudget(text)) return "portion";
  if (/(?:how much|cost|сколько сто|რა ღირს|რამდენი ღირს)/iu.test(text)) return "price";
  if (/ინგრედიენტ|შემადგენლ|ingredients?|ингредиент|из чего|состав/i.test(text) && !isChefRecommendTurn(text, [])) return "ingredients";
  if (!text || isChefRecommendTurn(text, []) || !isChefFactTurn(text)) {
    return null;
  }
  if (
    /რა ღირს|რა ფასი|ფასი|how much|price of|what(?:'s| is) the price|сколько стоит|цена/i.test(
      text,
    )
  ) {
    return "price";
  }
  if (
    /ingredients?|ინგრედიენტ|შემადგენლ|what(?:'s| is) in|из чего|состав/i.test(
      text,
    )
  ) {
    return "ingredients";
  }
  if (/allergen|ალერგენ|ალერგი|аллерг/i.test(text)) {
    return "allergens";
  }
  if (
    /calories?|კალორ|macros?|protein|ცილ|carb|ნახშირწყ|fat\b|ცხიმ/i.test(text)
  ) {
    return "macros";
  }
  if (/prep(?: time)?|რამდენ ხან|მზადდება|готов/i.test(text)) {
    return "prep";
  }
  if (/available|არის თუ არა|გაქვთ თუ|есть ли|в наличии/i.test(text)) {
    return "availability";
  }
  return "price";
}

function rankNamedDishesForFact(
  dishes: AssistantDish[],
  message: string,
  options?: { includeUnavailable?: boolean },
) {
  const pool = options?.includeUnavailable
    ? dishes
    : dishes.filter((dish) => dish.is_available !== false);
  if (!pool.length) return [];
  const full = queryKey(message);
  const words = queryTokens(message);
  const needles = [...new Set([full, ...words].filter(Boolean))];
  if (!needles.length) return [];
  return pool
    .map((dish) => ({ dish, score: scoreDishMatch(dish, needles) }))
    .filter((row) => row.score >= 10)
    .sort((a, b) => b.score - a.score);
}

export function matchNamedDishForFact(
  dishes: AssistantDish[],
  message: string,
  options?: { includeUnavailable?: boolean },
): AssistantDish | null {
  const ranked = rankNamedDishesForFact(dishes, message, options);
  const top = ranked[0];
  if (!top) return null;
  const second = ranked[1];
  if (second && second.score >= top.score - 2 && second.score >= 12) {
    return null;
  }
  return top.dish;
}

const FACT_QUESTION_FILLER =
  /^(?:how much(?: is| are| does| do)?|what(?:'s| is)(?: the)?(?: price(?: of)?)?|price of|сколько стоит|цена|რა ღირს|რამდენი ღირს|რა ფასი(?: აქვს)?|ინგრედიენტ(?:ები)?|შემადგენლობა|ingredients?(?: in| of)?|allergens?(?: in| of)?|ალერგენ(?:ები)?|calories?(?: in| of)?|prep(?: time)?|please|the|a|an|of|for|in|on|your|menu)$/iu;

const GENERIC_FACT_SUBJECT =
  /^(?:lunch|dinner|breakfast|menu|food|mains?|drinks?|wine|this|that|it|something|anything|options?|ლანჩი|ვახშამი|საუზმე|მენიუ|კერძი|საჭმელი|სადილი|ეს|ის|вино|меню|обед|ужин)$/iu;

function namedFactSubject(message: string) {
  const stripped = message
    .replace(/[?!.]+$/g, "")
    .replace(
      /^(?:how much(?: is| are| does| do)?|what(?:'s| is)(?: the)? price(?: of)?|price of|сколько стоит|какая цена(?: у)?|რა ღირს|რამდენი ღირს|რა ფასი აქვს)\s+/iu,
      "",
    )
    .replace(
      /\s+(?:რა ღირს|რამდენი ღირს|how much(?: is it)?|сколько стоит)$/iu,
      "",
    )
    .replace(/^(?:ingredients?(?: in| of)?|allergens?(?: in| of)?|ინგრედიენტები|ალერგენები)\s+/iu, "")
    .trim();
  if (!stripped || FACT_QUESTION_FILLER.test(stripped) || GENERIC_FACT_SUBJECT.test(stripped)) {
    return "";
  }
  return stripped;
}

/**
 * "I'm allergic to nuts, what can I eat?" mentions allergens but names no dish:
 * it is a recommendation request for the chef, not a "dish not found" lookup.
 */
const PERSONAL_DIET_ASK_RE =
  /(?:ალერგი[აე]?\S*\s+(?:მაქვს|მაქ)|მაქვს\s+ალერგი|i(?:'m| am) allergic|i have (?:an? )?\S*\s*allerg|у меня\s+\S*\s*аллерги|аллергия на|შემიძლია|ვჭამო|can i (?:eat|have|order)|what (?:can|should) i|что (?:мне )?можно|что посоветуете)/iu;

/** "რა ძირითადი კერძი გაქვთ?" asks about a category, not a dish by name. */
const CATEGORY_ASK_RE =
  /^(?:რა|რომელი|რანაირი|what|which|any|do you have|что|какие|какое|какой|есть ли)\s[\s\S]*(?:კერძ|სასმელ|დესერტ|სალათ|სუპ|ღვინ|ლიმონათ|ცხელ|ცივ|dish|drink|dessert|salad|soup|wine|main|starter|блюд|напит|десерт|салат|суп|вин|горяч|закуск)/iu;

/**
 * "ცხარე რამე გაქვთ?", "ბავშვისთვის რა გაქვთ?", "რა ღირს ჯამში?",
 * "сколько ждать?": vague asks, totals and waiting time are not dish names,
 * so they must never get "no item by that name".
 */
const VAGUE_SUBJECT_RE =
  /რამე|რაიმე|ბავშვ|საბავშვ|ჯამ|სულ\s|მთლიან|ცხარე|მსუბუქ|ნოყიერ|something|anything|kids?|child|spicy|light|filling|total|altogether|in all|wait|что-нибудь|что-то|детск|ребен|ребён|остр|лёгк|легк|сытн|итого|в сумме|всего|ждать|ожидан/iu;

function missingNamedFactReply(
  input: { message: string; dishes: AssistantDish[]; locale: MenuLocale },
  kind: ChefFactKind,
) {
  if (PERSONAL_DIET_ASK_RE.test(input.message)) return null;
  if (VAGUE_SUBJECT_RE.test(input.message)) return null;
  if (CATEGORY_ASK_RE.test(input.message.trim())) return null;
  const subject = namedFactSubject(input.message);
  if (!subject) return null;
  const ranked = rankNamedDishesForFact(input.dishes, input.message, {
    includeUnavailable: kind === "availability",
  });
  const subjectTokens = queryTokens(subject).filter((token) => token.length >= 4);
  const covering = ranked.filter((row) => {
    const blob = queryKey(
      [row.dish.name, row.dish.name_en, row.dish.name_ru].filter(Boolean).join(" "),
    );
    return subjectTokens.every((token) => blob.includes(token) || blob.includes(stripKaEnding(token)));
  });
  if (covering.length > 1) {
    ranked.splice(0, ranked.length, ...covering);
  } else if (!covering.length) {
    ranked.length = 0;
  }
  if (ranked.length > 1) {
    const names = ranked
      .slice(0, 4)
      .map((row) => displayName(row.dish, input.locale));
    const list = joinNames(names, input.locale);
    return `${localText(
      input.locale,
      `Several menu items match that name: ${list}. Which one should I check?`,
      `По этому названию нашлось несколько позиций: ${list}. Какую проверить?`,
      `ამ სახელს რამდენიმე პოზიცია ემთხვევა: ${list}. რომელი შევამოწმო?`,
    )}\nDISH_IDS: ${ranked.slice(0, 4).map((row) => row.dish.id).filter(Boolean).join(",") || "none"}`;
  }
  return `${localText(
    input.locale,
    `I can't find “${subject}” by that name on this menu.`,
    `В меню нет позиции с таким названием: «${subject}».`,
    `ამ სახელით მენიუში პოზიცია ვერ მოიძებნა: „${subject}“.`,
  )}\nDISH_IDS: none`;
}

function displayName(dish: AssistantDish, locale: MenuLocale, siblings: AssistantDish[] = []) {
  const title =
    dishNameFromFields(
      {
        name: dish.name,
        name_en: dish.name_en,
        name_ru: dish.name_ru,
      },
      locale,
    ) || dish.name.trim();
  const same = siblings.filter((row) => {
    const other =
      dishNameFromFields(
        { name: row.name, name_en: row.name_en, name_ru: row.name_ru },
        locale,
      ) || row.name.trim();
    return other === title;
  });
  if (same.length <= 1) return title;
  // Categories are stored in Georgian; EN/RU guests get the price instead.
  const category = dish.category?.trim();
  if (locale === "ka" && category) return `${title} (${category})`;
  const price = resolveMenuServing(dish)?.price;
  return price ? `${title} (${formatGel(price)})` : title;
}

function constrainedPool(
  dishes: AssistantDish[],
  constraints?: ChefActiveConstraints,
) {
  if (!constraints) return dishes;
  return filterDishesForChefConstraints(dishes, constraints);
}

function dishFromState(
  dishes: AssistantDish[],
  message: string,
  state?: ChefConversationState,
  pairing = false,
) {
  if (!state) return null;
  if (!isChefPronounFollowUp(message) && chefFollowUpOrdinal(message) == null && !isChefFactFollowUp(message)) {
    return null;
  }
  const id = pickSubjectIdFromState({ message, dishes, state, pairing });
  if (!id) return null;
  return dishes.find((dish) => String(dish.id ?? "").toLowerCase() === id) ?? null;
}

function withDishIds(spoken: string, dish: AssistantDish) {
  const id = String(dish.id ?? "").trim();
  return `${spoken.trim()}\nDISH_IDS: ${id || "none"}`;
}

function confirmKitchen(locale: MenuLocale) {
  if (locale === "en") {
    return "I will confirm the details with the kitchen for you.";
  }
  if (locale === "ru") {
    return "Уточню детали на кухне для Вас.";
  }
  return "დეტალებს სამზარეულოსთან გადავამოწმებ.";
}

function buildPriceReply(
  dish: AssistantDish,
  locale: MenuLocale,
  serviceFeePercent: number,
) {
  const name = displayName(dish, locale);
  const price = canonicalDishPrice(dish);
  if (!(Number.isFinite(price) && price > 0)) {
    return confirmKitchen(locale);
  }
  const {percent: fee, grandTotal: withFee} = cartTotals(price, serviceFeePercent);
  if (locale === "en") {
    return fee > 0
      ? `${name} is ${formatGel(price)}, or ${formatGel(withFee)} including the ${fee}% service fee.`
      : `${name} is ${formatGel(price)}.`;
  }
  if (locale === "ru") {
    return fee > 0
      ? `${name} стоит ${formatGel(price)}, а с учётом сервисного сбора ${fee}% — ${formatGel(withFee)}.`
      : `${name} стоит ${formatGel(price)}.`;
  }
  return fee > 0
    ? `${name} ${formatGel(price)} ღირს, მომსახურების ${fee}%-იანი საკომისიოს ჩათვლით — ${formatGel(withFee)}.`
    : `${name} ${formatGel(price)} ღირს.`;
}

const notSpecified = /^(?:[-—–]|n\/?a|none|unknown|not (?:specified|recorded|listed|provided)|не указан[оы]?|არ (?:არის )?მითითებული|მითითებული არ არის)[.!]?$/iu;
function recordedFields(values?: string[] | null) {
  return repairParenthesizedTokens(values ?? []).filter(v => v.trim() && !notSpecified.test(v.trim()));
}
function buildIngredientsReply(dish: AssistantDish, locale: MenuLocale) {
  const name = displayName(dish, locale);
  const items = recordedFields(dish.ingredients).map((item) =>
    ingredientLabel(item, locale),
  );
  if (!items.length) return localText(locale,
    `Ingredients are not listed for ${name}. Please ask your waiter.`,
    `Ингредиенты для ${name} не указаны. Уточните у официанта.`,
    `${name}: ინგრედიენტები მითითებული არ არის. გთხოვთ, მიმტანთან გადაამოწმოთ.`);
  if (locale === "en") {
    return `${name} is prepared with: ${items.join(", ")}.`;
  }
  if (locale === "ru") {
    return `${name} готовится из: ${items.join(", ")}.`;
  }
  return `${name} მზადდება შემდეგი ინგრედიენტებით: ${items.join(", ")}.`;
}

function buildAllergensReply(dish: AssistantDish, locale: MenuLocale) {
  const name = displayName(dish, locale);
  const items = recordedFields(dish.allergens).map((item) =>
    allergenLabel(item, locale),
  );
  if (!items.length) {
    if (locale === "en") {
      return `No allergens are printed for ${name} on our menu. Please also confirm with your waiter.`;
    }
    if (locale === "ru") {
      return `В меню для ${name} аллергены не указаны. Пожалуйста, также уточните у официанта.`;
    }
    return `${name}-ისთვის მენიუში ალერგენები მითითებული არ არის. გთხოვთ, მიმტანსაც გადაუმოწმოთ.`;
  }
  if (locale === "en") {
    return `Allergens listed for ${name}: ${items.join(", ")}. Please also confirm with your waiter.`;
  }
  if (locale === "ru") {
    return `Аллергены, указанные для ${name}: ${items.join(", ")}. Пожалуйста, также уточните у официанта.`;
  }
  return `${name}: მითითებული ალერგენებია ${items.join(", ")}. გთხოვთ, მიმტანსაც გადაუმოწმოთ.`;
}

function buildMacrosReply(dish: AssistantDish, locale: MenuLocale) {
  const name = displayName(dish, locale);
  if (!hasDishNutrition(dish)) return confirmKitchen(locale);
  const parts: string[] = [];
  const calories = parseNutritionInput(dish.calories);
  const protein = parseNutritionInput(dish.protein);
  const carbs = parseNutritionInput(dish.carbs);
  const fat = parseNutritionInput(dish.fat);
  if (calories != null) {
    parts.push(
      locale === "ru"
        ? `${formatMacro(calories)} ккал`
        : locale === "en"
          ? `${formatMacro(calories)} kcal`
          : `${formatMacro(calories)} კკალ`,
    );
  }
  if (protein != null) {
    parts.push(
      locale === "ru"
        ? `белки ${formatMacro(protein)} г`
        : locale === "en"
          ? `protein ${formatMacro(protein)}g`
          : `ცილა ${formatMacro(protein)}გ`,
    );
  }
  if (carbs != null) {
    parts.push(
      locale === "ru"
        ? `углеводы ${formatMacro(carbs)} г`
        : locale === "en"
          ? `carbs ${formatMacro(carbs)}g`
          : `ნახშირწყლები ${formatMacro(carbs)}გ`,
    );
  }
  if (fat != null) {
    parts.push(
      locale === "ru"
        ? `жиры ${formatMacro(fat)} г`
        : locale === "en"
          ? `fat ${formatMacro(fat)}g`
          : `ცხიმი ${formatMacro(fat)}გ`,
    );
  }
  if (locale === "en") return `For ${name}: ${parts.join(", ")}.`;
  if (locale === "ru") return `Для ${name}: ${parts.join(", ")}.`;
  return `${name}-ისთვის: ${parts.join(", ")}.`;
}

function buildPrepReply(dish: AssistantDish, locale: MenuLocale) {
  const name = displayName(dish, locale);
  const minutes = parsePrepMinutes(dish.prep_minutes);
  if (minutes == null) return confirmKitchen(locale);
  if (locale === "en") {
    return `${name} usually takes about ${minutes} minutes to prepare.`;
  }
  if (locale === "ru") {
    return `${name} обычно готовится около ${minutes} минут.`;
  }
  return `${name} დაახლოებით ${minutes} წუთში მზადდება.`;
}


const PORTION_ASK_RE =
  /how (?:big|large)|portion size|size of (?:the |a |one )?(?:portion|serving)|how many (?:people|persons|guests)|is (?:it|one|that) enough|enough for|(?:serves?|feeds?) how many|how many (?:grams|pieces)|რამხელა|რა ზომ|ზომა|ულუფა რამდენ|რამდენ(?:ი)? (?:კაც|ადამიან|პერსონ|გრამ|ცალ)|ეყოფა|ეყოფათ|გვეყოფა|ჰყოფნის|какого размера|размер порци|на сколько (?:человек|персон|гостей)|хватит|сколько грамм|сколько штук|большая (?:ли )?порци/iu;

/** "ორზე" / "სამზე" — Georgian "for two/three" that partySizeFromText leaves alone. */
function portionPartySize(message: string) {
  const fromText = partySizeFromText(message);
  if (fromText) return fromText;
  const ka = message.match(/(?<![\p{L}\d])(ერთ|ორ|სამ|ოთხ|ხუთ|ექვს|შვიდ|რვა|ცხრა|ათ|\d{1,2})(?:-?ზე)(?![\p{L}])/iu);
  if (!ka) return null;
  const words: Record<string, number> = { ერთ: 1, ორ: 2, სამ: 3, ოთხ: 4, ხუთ: 5, ექვს: 6, შვიდ: 7, რვა: 8, ცხრა: 9, ათ: 10 };
  const n = /^\d+$/.test(ka[1]) ? Number(ka[1]) : words[ka[1]];
  return n && n >= 1 && n <= 20 ? n : null;
}

function buildPortionReply(dish: AssistantDish, message: string, locale: MenuLocale) {
  const name = displayName(dish, locale);
  const size = localizePortionSize(dish.portion_size, locale);
  const serves = parseServes(dish.serves);
  const party = portionPartySize(message);
  const t = (en: string, ru: string, ka: string) => localText(locale, en, ru, ka);
  const facts = [
    size,
    serves && serves > 1 ? servesLabel(serves, locale)?.toLowerCase() : serves === 1 ? t("for one", "на одного", "ერთ პერსონაზე") : null,
  ].filter(Boolean).join(", ");
  const lead = facts
    ? t(`${name}: one serving is ${facts}.`, `${name}: одна порция — ${facts}.`, `${name}: ერთი ულუფა — ${facts}.`)
    : t(
        `${name} is a regular single serving; your waiter can confirm the exact size.`,
        `${name} — обычная порция на одного; точный размер уточнит официант.`,
        `${name} ჩვეულებრივი, ერთპერსონიანი ულუფაა; ზუსტ ზომას მიმტანი დაგიზუსტებთ.`,
      );
  if (!party) return lead;
  const need = servingsFor(dish, party);
  const ruPortions = need % 10 >= 2 && need % 10 <= 4 && (need % 100 < 12 || need % 100 > 14) ? "порции" : "порций";
  const advice = need === 1
    ? t(`One serving is enough for ${party}.`, `На ${party} хватит одной порции.`, `${party} პერსონას ერთი ულუფა ეყოფა.`)
    : t(`For ${party} people order ${need} servings.`, `На ${party} человек понадобится ${need} ${ruPortions}.`, `${party} პერსონაზე ${need} ულუფა დაგჭირდებათ.`);
  return `${lead} ${advice}`;
}
function buildAvailabilityReply(dish: AssistantDish, locale: MenuLocale) {
  const name = displayName(dish, locale);
  const available = dish.is_available !== false;
  const price = formatGel(canonicalDishPrice(dish));
  if (locale === "en") {
    return available
      ? `Yes — ${name} is currently available.`
      : `${name} is sold out and is not available to order right now. The menu price is ${price}.`;
  }
  if (locale === "ru") {
    return available
      ? `Да — ${name} сейчас есть в меню.`
      : `${name} нет в наличии, заказать его сейчас нельзя. Цена в меню: ${price}.`;
  }
  return available
    ? `დიახ — ${name} ამჟამად ხელმისაწვდომია.`
    : `${name} ამოიწურა და ამჟამად ხელმისაწვდომი არ არის. მენიუს ფასია ${price}.`;
}

export function buildLocalChefFactReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  serviceFeePercent?: number;
  constraints?: ChefActiveConstraints;
  state?: ChefConversationState;
}): string | null {
  const rankingDishes = constrainedPool(input.dishes, input.constraints);
  const global = buildLocalChefGlobalReply({
    ...input,
    dishes: rankingDishes,
  });
  if (global) {
    const warn = input.constraints
      ? unknownAllergenWarning(rankingDishes, input.constraints, input.locale)
      : "";
    return warn && !global.includes(warn) ? global.replace(/\nDISH_IDS:/, `\n${warn}\nDISH_IDS:`) : global;
  }
  if (hasBudget(input.message) && budgetPairQuestion(input.message)) return null;
  const namedExact = mentionedMenuDishes(input.dishes, input.message);
  const namedMatch = namedExact.length
    ? null
    : matchNamedDishForFact(input.dishes, input.message);
  const followUpDish =
    namedExact.length || namedMatch
      ? null
      : dishFromState(input.dishes, input.message, input.state);
  const exact = followUpDish ? [followUpDish] : namedExact;
  if (!exact.length && /^(?:what(?:'s| is) (?:your|the) service (?:fee|charge)|how much is (?:the |your )?service (?:fee|charge)|какой (?:у вас )?сервисный сбор|რამდენია მომსახურების (?:საკომისიო|საფასური))[?!.\s]*$/iu.test(input.message.trim())) {
    const fee = cartTotals(0,input.serviceFeePercent ?? 0).percent;
    return `${localText(input.locale, `The service fee is ${fee}%.`, `Сервисный сбор — ${fee}%.`, `მომსახურების საფასურია ${fee}%.`)}\nDISH_IDS: none`;
  }
  const kind = detectChefFactKind(input.message) ??
    (exact.length === 1 && hasServing(input.message) ? "price" : null) ??
    (followUpDish && /spicy|ცხარ|остр/i.test(input.message) ? "ingredients" : null) ??
    (followUpDish && /nuts?|ნიგვზ|თხილ|орех|allergen|ალერგ|аллерг/i.test(input.message)
      ? "allergens"
      : null) ??
    (followUpDish && isChefFactFollowUp(input.message) ? "price" : null) ??
    (followUpDish && chefFollowUpOrdinal(input.message) != null ? "price" : null);
  if (!kind) return null;
  const namedLookup = input.message.trim().match(/^(?:do you (?:have|serve)|у вас есть|есть(?: ли)?(?: у вас)?|გაქვთ(?: თუ არა)?)\s+(.+?)\s*[?!.]*$|^(.+?)\s+გაქვთ[?!.\s]*$|^is\s+(.+?)\s+(?:available|on (?:your|the) menu)[?!.\s]*$/iu);
  const sought = (namedLookup?.[1] || namedLookup?.[2] || namedLookup?.[3])?.replace(/^(?:a|an|any|the)\s+/i,"").trim();
  if (sought && !exact.some(d=>isExactMenuName(d,sought))) {
    // Generic category and dietary questions belong to browse, not absence lookup.
    if (CATEGORY_ASK_RE.test(input.message.trim()) || PERSONAL_DIET_ASK_RE.test(input.message) || VAGUE_SUBJECT_RE.test(sought)) return null;
    // "ხინკალი გაქვთ?" must not be "not found" when "ქალაქური ხინკალი" is listed.
    const soughtKey = stripKaEnding(queryKey(sought));
    if (
      soughtKey.length >= 3 &&
      input.dishes.some((d) =>
        queryKey([d.name, d.name_en, d.name_ru].filter(Boolean).join(" ")).includes(soughtKey),
      )
    ) {
      return null;
    }
    if (/^(?:any\s+)?(?:drinks?|wine|salads?|soups?|desserts?|mains?|სალათ\p{L}*|სასმელ\p{L}*|ღვინ\p{L}*|დესერტ\p{L}*|напитки|вино|салаты|десерты)$|vegan|vegetarian|gluten|dairy.free|something|anything|options|вегетариан|სამარხვ|ვეგეტარ/iu.test(sought)) return null;
    return `${localText(input.locale, `I can't find “${sought}” by that name on this menu.`, `В меню нет позиции с таким названием: «${sought}».`, `ამ სახელით მენიუში პოზიცია ვერ მოიძებნა: „${sought}“.`)}\nDISH_IDS: none`;
  }
  if (exact.length > 1) return null;
  const dish = exact[0] ?? followUpDish ?? matchNamedDishForFact(input.dishes, input.message, {
    includeUnavailable: kind === "availability",
  });
  if (!dish) return missingNamedFactReply(input, kind);
  if (dish.is_available === false && kind !== "availability") {
    return `${buildAvailabilityReply(dish, input.locale)}\nDISH_IDS: none`;
  }

  let spoken = "";
  switch (kind) {
    case "price": {
      const quote = servingQuote(dish, input.message, input.locale, input.serviceFeePercent ?? 0);
      if (quote) return quote.offer ? withDishIds(quote.text, dish) : `${quote.text}\nDISH_IDS: none`;
      spoken = buildPriceReply(
        dish,
        input.locale,
        input.serviceFeePercent ?? 0,
      );
      break;
    }
    case "ingredients":
      spoken = buildIngredientsReply(dish, input.locale);
      break;
    case "allergens":
      spoken = buildAllergensReply(dish, input.locale);
      break;
    case "macros":
      spoken = buildMacrosReply(dish, input.locale);
      break;
    case "prep":
      spoken = buildPrepReply(dish, input.locale);
      break;
    case "portion":
      spoken = buildPortionReply(dish, input.message, input.locale);
      break;
    case "availability":
      spoken = buildAvailabilityReply(dish, input.locale);
      break;
  }

  return withDishIds(polishGeorgianGrammar(spoken), dish);
}

const VEGETARIAN_RECOMMEND_RE =
  /ვეგეტარ|სამარხვ|მარხვ|vegetarian|vegan|fasting|вегетариан|постн|постан|веган/i;

/** Strict fasting/vegan only — not the broader "vegetarian OR fasting" chip. */
const FASTING_ONLY_RE =
  /სამარხვ|მარხვ|vegan|fasting|постн|постан|веган/i;
const VEGETARIAN_WORD_RE =
  /ვეგეტარ|vegetarian|вегетариан/i;

function isClearVegetarianRecommend(message: string) {
  const text = message.trim();
  if (!VEGETARIAN_RECOMMEND_RE.test(text)) return false;
  if (
    !isChefRecommendTurn(text, []) &&
    !/მირჩი|შეათავაზ|recommend|suggest|посовет|please|მინდა|хочу|want|options|კერძ|блюд|dishes|plates|მენიუ|меню|menu/i.test(
      text,
    )
  ) {
    return false;
  }
  // Leave mixed requests (wine + veg, kids + veg) to Gemini.
  if (
    /ღვინ|wine|beer|ლუდ|საბავშვ|kids|spicy|ცხარ|ბესტსელ|bestseller|დესერტ|dessert/i.test(
      text,
    )
  ) {
    return false;
  }
  return true;
}

function dietTagsFor(dish: AssistantDish) {
  return dishDietLabels({
    name: dish.name,
    description: dish.description,
    ingredients: dish.ingredients,
    allergens: dish.allergens,
    category: dish.category,
  });
}

function wantsFastingOnly(message: string) {
  const text = message.trim();
  // Chip "სამარხვო ან ვეგეტარიანული" explicitly allows dairy vegetarian.
  if (VEGETARIAN_WORD_RE.test(text)) return false;
  return FASTING_ONLY_RE.test(text);
}

function matchesPlantIntent(dish: AssistantDish, message: string) {
  const tags = dietTagsFor(dish).join(" ");
  if (wantsFastingOnly(message)) {
    return /fasting|vegan|სამარხვ|ვეგან/i.test(tags);
  }
  return /vegetarian|fasting|vegan|სამარხვ|ვეგეტარ|ვეგან/i.test(tags);
}

function withManyDishIds(spoken: string, dishes: AssistantDish[]) {
  const ids = dishes
    .map((dish) => String(dish.id ?? "").trim())
    .filter(Boolean)
    .slice(0, 3);
  return `${spoken.trim()}\nDISH_IDS: ${ids.length ? ids.join(",") : "none"}`;
}

function buildVegetarianRecommendSpoken(
  dishes: AssistantDish[],
  locale: MenuLocale,
) {
  const names = dishes.map((dish) => displayName(dish, locale));
  if (locale === "en") {
    return `From tonight's vegetarian and fasting plates I recommend ${names.join(", ")}. All are printed on our live menu — tell me if you want dairy-free only.`;
  }
  if (locale === "ru") {
    return `Из постных и вегетарианских блюд меню рекомендую: ${names.join(", ")}. Если нужен полностью без молочных продуктов — скажите.`;
  }
  return `სამარხვო და ვეგეტარიანული კერძებიდან გირჩევთ: ${names.join(", ")}. თუ მხოლოდ რძის პროდუქტების გარეშე გსურთ, მითხარით.`;
}

/** True when this message itself asks what goes with a dish/drink. */
export function isOfficialPairingQuestion(message: string) {
  const text = message.trim();
  if (!text) return false;
  return /რა\s*შევუკვეთ|რა\s*შევუ?ს?ა?ბ?ამ|რა\s*შევუხამ|რა\s*შეუხამ|რა\s*უხდ|რასთან|შევუსაბამ|შევუხამ|შეუხამ|შეხამ|უხამო|pairing|pairs?\s+with|goes\s+with|what\s+(should|to)?\s*(i\s+)?(order|pair|drink)|с\s*чем|что\s*(заказать|сочета|подоб)|сочета|подобь|подобрать|напит.*к\b|ღვინ.*კერძ|wine.*with/i.test(
    text,
  );
}

/** Browse / category / recommend — never treat as pairing follow-up. */
export function isMenuBrowseQuestion(message: string) {
  const text = message.trim();
  if (!text || isOfficialPairingQuestion(text)) return false;
  return /რა\s*გაქვთ|რა\s*არის|მენიუში|მირჩიე|მირჩიეთ|recommend|suggest|show\s+me|დესერტ|dessert|десерт|სალათ|წვნიან|soup|salad|სასმელ|drink|напит|kids|საბავშვ|ვეგეტარ|სამარხვ|ვეგან|გლუტენ|რძის|dairy|bestseller|ბესტსელ|რა\s*ღირს|ინგრედიენტ|ალერგ|calories?|კალორ|what\s+do\s+you\s+have|что\s+есть|какие/i.test(
    text,
  );
}

/**
 * Short follow-up that only names a dish after a pairing ask
 * (e.g. "ხინკალზე?", "ხინკალს?", "and khinkali?").
 */
export function isPairingDishFollowUp(message: string) {
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 40) return false;
  if (isOfficialPairingQuestion(trimmed) || isMenuBrowseQuestion(trimmed)) {
    return false;
  }
  const bare = trimmed.replace(/[?!।.…]+$/g, "").trim();
  const words = bare.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 4) return false;
  // Interrogatives that aren't a bare dish name.
  if (/^(რა|რომელ|როგორ|what|which|how|что|какие|какой)\b/i.test(bare)) {
    return false;
  }
  return /[\u10A0-\u10FF]{3,}|\b[a-zA-Zа-яА-ЯёЁ]{3,}/.test(bare);
}

/** Recent chat already established a "what pairs with …" thread. */
export function historyHasPairingIntent(
  history: Array<{ role?: string; content?: string }>,
) {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const item = history[i];
    if (!item || item.role !== "user") continue;
    const text = String(item.content ?? "").trim();
    if (isOfficialPairingQuestion(text)) return true;
    // A browse/recommend turn ends the pairing thread.
    if (isMenuBrowseQuestion(text)) break;
    // Stop at the previous distinct topic after a few user turns.
    if (text.length > 40) break;
  }
  return false;
}

/**
 * Pairing intent from this message OR follow-up dish name after a pairing ask
 * (e.g. "რა შევუსაბამო ხაჭაპურს?" → "ხინკალზე?").
 */
export function hasPairingIntent(
  message: string,
  history: Array<{ role?: string; content?: string }> = [],
) {
  if (isOfficialPairingQuestion(message)) return true;
  if (isMenuBrowseQuestion(message)) return false;
  if (!historyHasPairingIntent(history)) return false;
  return isPairingDishFollowUp(message);
}

const PRONOUN_SUBJECT_RE =
  /^(?:what|which)?\s*(?:wine|drink|dessert|side|pairing|companion)?\s*(?:goes|pairs?|work|would go)?\s*(?:well\s+)?(?:with\s+)?(?:it|that|this|them|the\s+(?:dish|main|plate)|с\s+(?:ним|ней|этим|этим блюдом)|ему|ей|этому)|(?:რა\s+)?(?:ღვინო|სასმელი)?\s*(?:შევუ?საბამო|შეეხამება)?\s*(?:მას|ამას|ამ\s+კერძს)?[?!.\s]*$/iu;

/** Last unambiguous dish named in recent chat (spoken text or DISH_IDS). */
export function lastResolvedDishFromHistory(
  dishes: AssistantDish[],
  history: Array<{ role?: string; content?: string }> = [],
): AssistantDish | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const item = history[i];
    const text = String(item?.content ?? "").trim();
    if (!text) continue;
    if (item?.role === "assistant") {
      const listed = text.match(/DISH_IDS?:\s*([^\n]+)/i)?.[1];
      if (listed && !/^none\b/i.test(listed.trim())) {
        const id = listed.match(
          /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
        )?.[0];
        if (id) {
          const hit = dishes.find(
            (dish) => String(dish.id ?? "").toLowerCase() === id.toLowerCase(),
          );
          if (hit) return hit;
        }
      }
      const mentioned = mentionedMenuDishes(dishes, text);
      if (mentioned.length === 1) return mentioned[0]!;
    }
    if (item?.role === "user") {
      const named = matchNamedDishForFact(dishes, text, {
        includeUnavailable: true,
      });
      if (named) return named;
      const mentioned = mentionedMenuDishes(dishes, text);
      if (mentioned.length === 1) return mentioned[0]!;
    }
  }
  return null;
}

/** Resolve which menu dish the guest wants companions for. */
export function resolvePairingSubject(
  dishes: AssistantDish[],
  message: string,
  history: Array<{ role?: string; content?: string }> = [],
  state?: ChefConversationState,
): AssistantDish | null {
  // "რა ღვინო შევუხამო…?": the guest's drink word must not pick a dish whose
  // name contains it ("მიდიები თეთრ ღვინოში").
  const subjectText = message.replace(DRINK_WORD_RE, " ");
  const named = matchNamedDishForFact(dishes, subjectText, {
    includeUnavailable: true,
  });
  if (named) return named;
  const mentioned = mentionedMenuDishes(dishes, message);
  if (mentioned.length === 1) return mentioned[0]!;
  if (mentioned.length > 1) return null;
  const fromState = dishFromState(dishes, message, state, true);
  if (fromState) return fromState;
  if (
    state?.lastSubjectDishId &&
    (isOfficialPairingQuestion(message) || isChefPronounFollowUp(message))
  ) {
    const subject = dishes.find(
      (dish) => String(dish.id ?? "").toLowerCase() === state.lastSubjectDishId,
    );
    if (subject) return subject;
  }
  if (
    history.length &&
    (PRONOUN_SUBJECT_RE.test(message.trim()) ||
      isOfficialPairingQuestion(message))
  ) {
    return lastResolvedDishFromHistory(dishes, history);
  }
  return null;
}

const DRINK_WORD_RE =
  /\S*(?:ღვინ|სასმელ|ლუდ|ლიმონათ|კოქტეილ)\S*|(?<![a-z])(?:wines?|drinks?|beers?|lemonades?|cocktails?|beverages?)(?![a-z])|\S*(?:вин[оауе]|напит|пив[оау]|лимонад|коктейл)\S*/giu;

const DRINK_ASK_RE =
  /ღვინ|სასმელ|ლუდ|ლიმონათ|კოქტეილ|(?<![a-z])(?:wines?|drinks?|beers?|lemonades?|cocktails?|beverages?)(?![a-z])|вин[оауе]|напит|пив[оау]|лимонад|коктейл/i;

/** Words that name a dish family rather than this dish ("caesar salad"). */
const GENERIC_DISH_TOKENS = new Set([
  "სალათი", "სალათა", "სუპი", "კერძი", "salad", "soup", "dish", "with", "and", "the",
  "салат", "суп", "блюдо", "с", "и", "со",
]);

function wordTokens(text: string) {
  return text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !GENERIC_DISH_TOKENS.has(token));
}

/** Protein words name many dishes; alone they never identify one. */
const WEAK_DISH_STEMS = [
  "ქათმ", "ღორ", "ხბო", "საქონ", "ცხვრ", "თევზ", "ხორც",
  "chic", "pork", "beef", "veal", "lamb", "fish", "meat",
  "кури", "цыпл", "свин", "говя", "теля", "бара", "рыб", "мяс",
];
// "მიდიები თეთრ ღვინოში": the drink word in a dish name is the guest's ask, not the dish.
const isWeakDishToken = (token: string) =>
  WEAK_DISH_STEMS.some((stem) => token.startsWith(stem)) || DRINK_ASK_RE.test(token);

/** Inflection-tolerant stem: "ცეზარი"→"ცეზარ", "цезарь"→"цеза", "caesar"→"caes". */
function tokenStem(token: string) {
  return token.length <= 4 ? token : token.slice(0, Math.max(4, token.length - 2));
}

/** Food dishes that best match the guest's words in a drink ask (ties included). */
export function drinkSubjectCandidates(
  dishes: AssistantDish[],
  message: string,
): AssistantDish[] {
  const text = message.trim();
  if (!text || text.length > 140 || !DRINK_ASK_RE.test(text)) return [];
  if (hasBudget(text) || detectChefFactKind(text)) return [];
  const guestTokens = wordTokens(text);
  if (!guestTokens.length) return [];
  const best = new Map<AssistantDish, number>();
  for (const dish of dishes) {
    if (matchesCatalogType(dish, "drink") || matchesCatalogType(dish, "wine")) continue;
    for (const name of [dish.name, dish.name_en, dish.name_ru]) {
      const tokens = wordTokens(String(name ?? ""));
      if (!tokens.length) continue;
      const matched = tokens.filter((token) =>
        guestTokens.some((guest) => guest.startsWith(tokenStem(token))),
      );
      const hits = matched.length;
      if (!hits || matched.every(isWeakDishToken)) continue;
      // Prefer the dish whose name is covered best, then the most words matched.
      const score = hits / tokens.length + hits * 0.01;
      if (score > (best.get(dish) ?? 0)) best.set(dish, score);
    }
  }
  // Sauces and sides only when nothing else matched ("მწვანე ტყემალი" must
  // not join "მწვადი" on the short stem "მწვა").
  const isSide = (dish: AssistantDish) =>
    isSideCategory(dish.category) ||
    /სოუს|ტყემალ|საწებელ|sauce|tkemali|соус|ткемали/i.test(
      [dish.name, dish.name_en, dish.name_ru].filter(Boolean).join(" "),
    );
  const mains = [...best].filter(([dish]) => !isSide(dish));
  const rows = mains.length ? mains : [...best];
  const top = Math.max(0, ...rows.map(([, score]) => score));
  if (!top) return [];
  return rows.filter(([, score]) => Math.abs(score - top) <= 1e-9).map(([dish]) => dish);
}

/**
 * "ღვინო მირჩიე ცეზარს" / "wine for the caesar salad" / "вино к цезарю":
 * a drink ask about one specific food dish. Returns that dish only when it is
 * the single best match, so ambiguous asks fall through to other handlers.
 */
export function drinkForDishSubject(
  dishes: AssistantDish[],
  message: string,
): AssistantDish | null {
  const candidates = drinkSubjectCandidates(dishes, message);
  return candidates.length === 1 ? candidates[0]! : null;
}

const MEAT_ASK_RE = /ხორც|meat|мяс/i;
const MAINS_ASK_RE = /ძირითად|კერძებ|mains?\b|main (?:dish|course)|dishes|основн|блюд/i;
const MEAT_DISH_RE =
  /ხორც|ქათამ|ქათმ|ღორ|ხბო|საქონ|ცხვრ|მწვად|ქაბაბ|ოჯახურ|ჩაქაფ|ჩაშუშ|chicken|pork|beef|veal|lamb|steak|kebab|mtsvadi|курин|цыпл|свин|говя|теля|баран|стейк|шашлык|кебаб/i;

/**
 * "რა ღვინო შევუხამო ძირითად კერძებს?" / "Какое вино к мясу?": no single
 * dish is named, so rank the drinks the admin paired with the most mains
 * (meat mains when the guest says meat).
 */
function generalDrinkPairingReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  constraints?: ChefActiveConstraints;
}): string | null {
  const text = input.message;
  if (!DRINK_ASK_RE.test(text)) return null;
  const meat = MEAT_ASK_RE.test(text);
  if (!meat && !MAINS_ASK_RE.test(text)) return null;
  const wantsWine = /wine|ღვინ|вин[оауе]/i.test(text) && !/სასმელ|drink|напит/i.test(text);
  const byId = new Map(
    input.dishes
      .filter((dish) => dish.id)
      .map((dish) => [String(dish.id).toLowerCase(), dish] as const),
  );
  const mains = input.dishes.filter(
    (dish) =>
      dish.is_available !== false &&
      matchesCatalogType(dish, "main") &&
      (!meat ||
        MEAT_DISH_RE.test(
          [dish.name, dish.name_en, dish.name_ru, dish.category].filter(Boolean).join(" "),
        )),
  );
  const tally = new Map<string, { drink: AssistantDish; mains: AssistantDish[] }>();
  for (const main of mains) {
    for (const raw of main.pairing_dish_ids ?? []) {
      const drink = byId.get(String(raw).trim().toLowerCase());
      if (!drink || drink.is_available === false) continue;
      const isWine = matchesCatalogType(drink, "wine");
      if (wantsWine ? !isWine : !(isWine || matchesCatalogType(drink, "drink"))) continue;
      const key = String(drink.id).toLowerCase();
      const row = tally.get(key) ?? { drink, mains: [] };
      if (!row.mains.includes(main)) row.mains.push(main);
      tally.set(key, row);
    }
  }
  const allowed = new Set(
    constrainedPool([...tally.values()].map((row) => row.drink), input.constraints),
  );
  const ranked = [...tally.values()]
    .filter((row) => allowed.has(row.drink))
    .sort((a, b) => b.mains.length - a.mains.length)
    .slice(0, 3);
  if (!ranked.length) return null;
  const lines = ranked.map((row) => {
    const dishesList = joinNames(
      row.mains.slice(0, 3).map((main) => displayName(main, input.locale)),
      input.locale,
    );
    return `- **${displayName(row.drink, input.locale)}** — ${localText(
      input.locale,
      `with ${dishesList}`,
      `для блюд: ${dishesList}`,
      polishGeorgianGrammar(`უხდება: ${dishesList}`),
    )}`;
  });
  const intro = localText(
    input.locale,
    meat ? "For our meat dishes, the house pairings are:" : "For our main dishes, the house pairings are:",
    meat ? "К мясным блюдам у нас рекомендуют:" : "К основным блюдам у нас рекомендуют:",
    meat ? "ხორციან კერძებს ჩვენთან ასე ვუხამებთ:" : "ძირითად კერძებს ჩვენთან ასე ვუხამებთ:",
  );
  return `${intro}\n${lines.join("\n")}\nDISH_IDS: ${ranked.map((row) => row.drink.id).join(",")}`;
}

/**
 * Admin-curated companions only. Understands follow-ups in a pairing thread.
 * If the named dish has no pairs_with list, refuse to invent a pairing answer.
 */
export function buildLocalChefPairingReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  history?: Array<{ role?: string; content?: string }>;
  constraints?: ChefActiveConstraints;
  state?: ChefConversationState;
}): string | null {
  const history = input.history ?? [];
  // "ღვინო მირჩიე ცეზარს": a drink ask about a named dish is a pairing ask,
  // even without pairing words, and must beat the generic wine list.
  const drinkSubject = drinkForDishSubject(input.dishes, input.message);
  // "Какое вино к мясу?" names a food group, not a dish: answer from the
  // admin's pairings before the plain wine list can take it.
  if (!drinkSubject && MEAT_ASK_RE.test(input.message)) {
    const meatPairing = generalDrinkPairingReply(input);
    if (meatPairing) return meatPairing;
  }
  // "მწვადს რა ღვინო უხდება?": several dishes tie on the guest's words, so
  // ask which one, listing them, instead of a generic "name a dish".
  const tied = drinkSubjectCandidates(input.dishes, input.message);
  if (!drinkSubject && tied.length > 1) {
    const list = joinNames(
      tied.slice(0, 4).map((dish) => displayName(dish, input.locale)),
      input.locale,
    );
    return `${localText(
      input.locale,
      `Which one do you mean: ${list}? I'll tell you its house pairing.`,
      `Какое именно блюдо: ${list}? Подскажу, что к нему подходит.`,
      `რომელს გულისხმობთ: ${list}? გეტყვით, რა უხდება.`,
    )}\nDISH_IDS: ${tied.slice(0, 4).map((dish) => dish.id).filter(Boolean).join(",") || "none"}`;
  }
  if (
    !drinkSubject &&
    !hasPairingIntent(input.message, history) &&
    input.state?.lastIntent !== "pairing"
  ) {
    return null;
  }
  if (
    !drinkSubject &&
    !hasPairingIntent(input.message, history) &&
    input.state?.lastIntent === "pairing" &&
    !isPairingDishFollowUp(input.message) &&
    !isChefPronounFollowUp(input.message)
  ) {
    return null;
  }

  const copy = ui[input.locale];
  const subject =
    drinkSubject ??
    resolvePairingSubject(input.dishes, input.message, history, input.state);
  if (!subject) {
    const general = generalDrinkPairingReply(input);
    if (general) return general;
    // Explicit pairing ask without a dish → ask for a name.
    // Ambiguous follow-ups fall through to Gemini (e.g. category browse).
    if (!isOfficialPairingQuestion(input.message)) return null;
    const ask =
      input.locale === "en"
        ? "Which dish or drink should I check companions for? Name one item from this menu."
        : input.locale === "ru"
          ? "Для какого блюда или напитка проверить сочетания? Назовите позицию из этого меню."
          : "რომელ კერძს ან სასმელს შევუსაბამო? მითხარით მენიუდან ერთი პოზიციის სახელი.";
    return `${polishGeorgianGrammar(ask)}\nDISH_IDS: none`;
  }

  const subjectName = displayName(subject, input.locale);
  const byId = new Map(
    input.dishes
      .filter((dish) => dish.id)
      .map((dish) => [String(dish.id).toLowerCase(), dish] as const),
  );
  const companionIds = (subject.pairing_dish_ids ?? [])
    .map((id) => String(id).trim())
    .filter(Boolean);
  const wantsWine = /wine|ღვინ|вин[оауе]/i.test(input.message);
  // "სასმელი"/"drink" asks get drinks only, not sides from the pairing list.
  const wantsDrink = !wantsWine && Boolean(drinkSubject);
  const companions = constrainedPool(
    companionIds
      .map((id) => byId.get(id.toLowerCase()))
      .filter((dish): dish is AssistantDish => Boolean(dish))
      .filter((dish) => dish.is_available !== false)
      .filter((dish) =>
        wantsWine
          ? matchesCatalogType(dish, "wine")
          : wantsDrink
            ? matchesCatalogType(dish, "drink") || matchesCatalogType(dish, "wine")
            : true,
      ),
    input.constraints,
  );

  if (!companionIds.length || !companions.length) {
    return `${polishGeorgianGrammar(copy.noOfficialPairing(subjectName))}\nDISH_IDS: none`;
  }

  const names = companions.map((dish) => displayName(dish, input.locale));
  const list =
    names.length <= 1
      ? names[0] ?? ""
      : input.locale === "en"
        ? `${names.slice(0, -1).join(", ")}${names.length > 2 ? "," : ""} and ${names[names.length - 1]}`
        : input.locale === "ru"
          ? `${names.slice(0, -1).join(", ")} и ${names[names.length - 1]}`
          : `${names.slice(0, -1).join(", ")} და ${names[names.length - 1]}`;
  const spoken = polishGeorgianGrammar(
    `${copy.officialPairingIntro(subjectName)} ${list}.`,
  );
  const ids = companions
    .map((dish) => String(dish.id ?? "").trim())
    .filter(Boolean);
  return `${spoken}\nDISH_IDS: ${ids.join(",")}`;
}

type LocalCategoryKind = CatalogType;

function detectBrowseCategory(message: string): LocalCategoryKind | null {
  const text = message.trim();
  if (!text || isOfficialPairingQuestion(text)) return null;
  // Require a browse/list intent so bare "დესერტი" after pairing still pairs.
  const browse =
    /რა\s*გაქვთ|რა\s*არის|მენიუში|მირჩიე|მირჩიეთ|recommend|suggest|show|what\s+do\s+you\s+have|какие|что\s+есть/i.test(
      text,
    ) || /ძირითად|\bmains?\b|основн|დესერტ|dessert|десерт|სალათ|salad|салат|წვნიან|სუპ|soup|суп|სასმელ|drink|напит|ღვინ|wine|вин[оа]|საბავშვ|kids|детск/i.test(
      text,
    );
  if (!browse) return null;
  // "Something from other categories (salads, seafood, soups or dessert)?"
  // asks for variety, not one category: leave it to the chef.
  const named = [
    /ძირითად|\bmains?\b|основн/i,
    /დესერტ|ტკბილ|ნაყინ|dessert|десерт|сладк/i,
    /სალათ|salad|салат/i,
    /წვნიან|სუპ|soup|суп/i,
    /ღვინ|\bwines?\b|вин[оа]/i,
    /სასმელ|drink|напит/i,
  ].filter((re) => re.test(text)).length;
  if (named >= 2 || /სხვა\s+კატეგორი|other\s+categor|других\s+категор/i.test(text)) {
    return null;
  }
  if (/ძირითად|\bmains?\b|основн/i.test(text)) return "main";
  if (/დესერტ|ტკბილ|ნაყინ|dessert|десерт|сладк/i.test(text)) return "dessert";
  if (/სალათ|salad|салат/i.test(text)) return "salad";
  if (/წვნიან|სუპ|soup|суп/i.test(text)) return "soup";
  if (/საბავშვ|kids|child|детск/i.test(text)) return "kids";
  if (/ღვინ|\bwines?\b|вин[оа]/i.test(text)) return "wine";
  if (/სასმელ|drink|напит/i.test(text)) return "drink";
  return null;
}

/** Instant $0 path for clear category browse ("დესერტი რა გაქვთ?"). */
export function buildLocalChefCategoryReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  constraints?: ChefActiveConstraints;
}): string | null {
  const kind = detectBrowseCategory(input.message);
  if (!kind) return null;
  // A main+drink budget or a "mains under X" question is not a category list.
  if (hasBudget(input.message)) {
    return null;
  }
  // Don't steal complex multi-constraint recommends from Gemini/Flash.
  if (
    /სამარხვ|ვეგეტარ|vegetarian|vegan|გლუტენ|gluten|რძის|dairy|ბიუჯეტ|budget|ლანჩ|lunch/i.test(
      input.message,
    )
  ) {
    return null;
  }

  const matches = constrainedPool(
    input.dishes.filter((dish) => dish.is_available !== false),
    input.constraints,
  )
    .filter((dish) => matchesCatalogType(dish, kind))
    .slice(0, 5);
  // No kids' section: let the chef suggest light, mild dishes instead of
  // telling a parent there is nothing for the child.
  if (kind === "kids" && !matches.length) return null;
  const labels =
    input.locale === "en"
      ? {
          dessert: "desserts",
          main: "main dishes", wine: "wines",
          drink: "drinks",
          salad: "salads",
          soup: "soups",
          kids: "kids' dishes",
          empty: (k: string) =>
            `We do not currently have ${k} on this menu.`,
          intro: (k: string, names: string) =>
            `On our menu for ${k}: ${names}.`,
        }
      : input.locale === "ru"
        ? {
            dessert: "десерты",
            main: "основные блюда", wine: "вина",
            drink: "напитки",
            salad: "салаты",
            soup: "супы",
            kids: "детские блюда",
            empty: (k: string) => `В меню сейчас нет позиции: ${k}.`,
            intro: (k: string, names: string) =>
              `В нашем меню из раздела «${k}»: ${names}.`,
          }
        : {
            dessert: "დესერტები",
            main: "ძირითადი კერძები", wine: "ღვინოები",
            drink: "სასმელები",
            salad: "სალათები",
            soup: "წვნიანები",
            kids: "საბავშვო კერძები",
            empty: (k: string) =>
              `ჩვენს მენიუში ${k} ამჟამად არ არის.`,
            intro: (k: string, names: string) =>
              `ჩვენს მენიუში ${k}: ${names}.`,
          };

  const label = labels[kind];
  if (!matches.length) {
    return `${polishGeorgianGrammar(labels.empty(label))}\nDISH_IDS: none`;
  }
  const names = matches.map((dish) => displayName(dish, input.locale, matches));
  const list =
    names.length <= 1
      ? names[0] ?? ""
      : input.locale === "en"
        ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
        : input.locale === "ru"
          ? `${names.slice(0, -1).join(", ")} и ${names[names.length - 1]}`
          : `${names.slice(0, -1).join(", ")} და ${names[names.length - 1]}`;
  const spoken = polishGeorgianGrammar(labels.intro(label, list));
  const ids = matches
    .map((dish) => String(dish.id ?? "").trim())
    .filter(Boolean);
  return `${spoken}\nDISH_IDS: ${ids.join(",")}`;
}

/** Instant $0 path for clear vegetarian/fasting recommend chips. */
export function buildLocalChefRecommendReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  priorIds?: string[];
  constraints?: ChefActiveConstraints;
}): string | null {
  if (!isClearVegetarianRecommend(input.message)) return null;
  const diet = inferDietFromText(input.message);
  if (input.constraints) {
    diet.blockedAllergens = [
      ...new Set([...diet.blockedAllergens, ...input.constraints.blockedAllergens]),
    ];
    diet.vegetarian = diet.vegetarian || input.constraints.vegetarian;
    diet.vegan = diet.vegan || input.constraints.vegan;
  }
  if (wantsFastingOnly(input.message)) {
    diet.vegan = true;
    diet.vegetarian = true;
  } else {
    // Combined chip / vegetarian ask: keep dairy vegetarian dishes
    // (e.g. გოგრის კრემ-სუპი). Never force vegan=true here.
    diet.vegan = false;
    diet.vegetarian = true;
  }
  const focused = pickFocusedDishes(
    constrainedPool(input.dishes, input.constraints),
    input.message,
    input.priorIds ?? [],
    8,
  )
    .filter((dish) => matchesPlantIntent(dish, input.message))
    .filter((dish) => dishMatchesDiet(dish, diet))
    .slice(0, 3);
  if (!focused.length) {
    const empty =
      input.locale === "en"
        ? "We do not currently have a vegetarian or fasting dish on our menu."
        : input.locale === "ru"
          ? "В нашем меню сейчас нет постного или вегетарианского блюда."
          : "ჩვენს მენიუში სამარხვო ან ვეგეტარიანული კერძი ამჟამად არ არის.";
    return `${polishGeorgianGrammar(empty)}\nDISH_IDS: none`;
  }
  return withManyDishIds(
    polishGeorgianGrammar(
      buildVegetarianRecommendSpoken(focused, input.locale),
    ),
    focused,
  );
}

function orderable(dishes: AssistantDish[]) {
  return dishes.filter((dish) => dish.is_available !== false && canonicalDishPrice(dish) > 0);
}

function joinNames(names: string[], locale: MenuLocale) {
  if (names.length <= 1) return names[0] ?? "";
  if (locale === "ru") {
    return `${names.slice(0, -1).join(", ")} и ${names[names.length - 1]}`;
  }
  if (locale === "en") {
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  }
  return `${names.slice(0, -1).join(", ")} და ${names[names.length - 1]}`;
}

function budgetPairQuestion(message: string) {
  return (
    /main|ძირითად|основн/i.test(message) &&
    /drink|სასმელ|напит|wine|ღვინ|вино/i.test(message)
  );
}

function mainsBelowQuestion(message: string) {
  if (budgetPairQuestion(message)) return false;
  return (
    /main|ძირითად|основн/i.test(message) &&
    /less than|under|below|cheaper|იაფ|მდე|ნაკლებ|дешевл|до\s|меньше/i.test(message)
  );
}

function budgetBrowseType(message: string) {
  if (!/(?:under|below|less than|or less|up to|budget|дешевле|до\s|бюджет|მდე|იაფ|ბიუჯეტ)/i.test(message)) return null;
  return detectBrowseCategory(message);
}

/**
 * Exact budget and course answers from the live menu.
 * Sauces, sides, desserts, and drinks are never counted as a main.
 */
export function buildLocalChefConstraintReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  serviceFeePercent?: number;
  history?: Array<{role?: string; content?: string}>;
  constraints?: ChefActiveConstraints;
  state?: ChefConversationState;
}): string | null {
  if (!hasBudget(input.message)) return null;
  // Meal for the table on a budget: the party planner answers, not a category list.
  if (wantsBudgetMealPlan(input.message)) return null;
  let context = input.message;
  if (!budgetPairQuestion(context) && !mainsBelowQuestion(context) && !budgetBrowseType(context)) {
    const followUpBudget =
      /^(?:and|what if|what about|now|instead|а если|а теперь|теперь|а за|тогда|ახლა|და თუ|მაშინ)/i.test(context.trim()) ||
      input.state?.lastIntent === "budget";
    if (!followUpBudget) return null;
    const users = (input.history ?? []).filter(h=>h.role==="user").map(h=>h.content?.trim() ?? "");
    if (users.at(-1) === input.message.trim()) users.pop();
    for (const prior of users.reverse()) {
      if (budgetPairQuestion(prior) || mainsBelowQuestion(prior)) { context = prior; break; }
      if (!hasBudget(prior) || !/^(?:and|what if|what about|now|instead|а если|а теперь|теперь|а за|тогда|ახლა|და თუ|მაშინ)/i.test(prior)) break;
    }
    if (context === input.message || /dessert|soup|salad|десерт|суп|салат|დესერტ|სუპ|სალათ/i.test(input.message)) return null;
  }
  const budget = budgetAmount(input.message);
  if (!(budget != null && Number.isFinite(budget) && budget > 0)) return `${validBudgetPrompt(input.locale)}\nDISH_IDS: none`;
  const limit = formatGel(budget);
  const available = constrainedPool(orderable(input.dishes), input.constraints);
  const constraints = context === input.message ? context : `${context} ${input.message}`;
  const totalWithFee = (value: number) => cartTotals(value, input.serviceFeePercent ?? 0);
  const explicitBefore = /before service|before (?:the )?fee|subtotal|без обслуживания|до обслуживания|მომსახურების გარეშე/i.test(input.message);
  const inclusive = feeInclusive(input.message) || (!explicitBefore && feeInclusive(context));
  const compare = (value: number) => fitsLimit(inclusive ? totalWithFee(value).grandTotal : value, budget, input.message);

  // A party ("3 კაცზე") wants a meal for everyone: the party planner handles it.
  if (budgetPairQuestion(context) && (partySizeFromText(input.message) ?? 1) > 1) return null;
  if (budgetPairQuestion(context)) {
    const named = mentionedMenuDishes(input.dishes, constraints);
    const drinkType = /wine|ღვინ|вино/i.test(context) ? "wine" : "drink";
    const mains = available.filter((dish) => matchesCatalogType(dish,"main") && (!/georgian|ქართული|грузинск/i.test(context) || /georgian|ქართული|грузинск/i.test(dish.category ?? "")));
    const drinks = available.filter((dish) => matchesCatalogType(dish,drinkType));
    const pour = requestedPour(context);
    const mainCount = countBeforeUnit(context,/(?:georgian\s+)?\bmains?\b|(?:ქართული\s+)?ძირითად|основн/iu);
    const drinkCount = countBeforeUnit(context, pour==="bottle" ? /bottles?|бутыл|ბოთლ/iu : pour==="glass" ? /glass|бокал|ჭიქ/iu : /drinks?|wine|напит|вино|სასმელ|ღვინ/iu);
    if (![mainCount,drinkCount].every(n=>Number.isSafeInteger(n) && n>0)) return localText(input.locale,
      "Please specify a positive whole number of each serving.", "Укажите положительное целое количество порций.", "მიუთითეთ ულუფების დადებითი მთელი რაოდენობა.")+"\nDISH_IDS: none";
    const explicit = /(?:my\s+(?:main|drink)\s+(?:be\s+)?|(?:основное блюдо|напиток)\s*[:—]|(?:ძირითადი კერძი|სასმელი)\s*[:—])/ig;
    const unknownSlot = [...context.matchAll(explicit)].some(m=>{
      const after = context.slice(m.index!+m[0].length);
      const slot = after.split(/\s+(?:(?:and|и|და)\s+(?:my|мой|напиток|основное|სასმელი|ძირითადი)|for|under|за|до)\s+|[?!;]/i)[0];
      const course = /main|основное|ძირითადი/i.test(m[0]) ? "main" : drinkType;
      return !named.some(d=>matchesCatalogType(d,course) && isExactMenuName(d,slot));
    });
    let best: { main: AssistantDish; drink: AssistantDish; total: number } | null =
      null;
    for (const main of mains) {
      for (const drink of drinks) {
        if (unknownSlot || named.some(d=>d!==main && d!==drink)) continue;
        const drinkServing = resolveMenuServing(drink,pour);
        if (!drinkServing) continue;
        const total = (Math.round(canonicalDishPrice(main)*100)*mainCount + Math.round(drinkServing.price*100)*drinkCount)/100;
        if (compare(total) && (!best || total < best.total)) {
          best = { main, drink, total };
        }
      }
    }
    if (!best) {
      if (named.length || unknownSlot) {
        return localText(input.locale,
          `I can't offer the named items as the requested main and drink within ${limit}.`,
          `Не могу предложить указанные позиции как основное блюдо и напиток в пределах ${limit}.`,
          `მითითებულ პოზიციებს ამ პირობებით ძირითად კერძად და სასმელად ვერ შემოგთავაზებთ. ბიუჯეტი: ${limit}.`) + "\nDISH_IDS: none";
      }
      const spoken =
        input.locale === "en"
          ? `I could not find a main dish and a drink together at or below ${limit}. Sauces, sides, and desserts are not main dishes, so they are not a match for this request.`
          : input.locale === "ru"
            ? `Не нашёл основное блюдо и напиток вместе на сумму до ${limit}. Соусы, гарниры и десерты не считаются основным блюдом.`
            : `${limit}-მდე ძირითადი კერძი და სასმელი ერთად ვერ მოიძებნა. სოუსი, გარნირი და დესერტი ძირითად კერძად არ ითვლება.`;
      return `${polishGeorgianGrammar(spoken)}\nDISH_IDS: none`;
    }
    const mainName = displayName(best.main, input.locale);
    const drinkName = displayName(best.drink, input.locale);
    const mainPrice = formatGel(canonicalDishPrice(best.main));
    const drinkPrice = formatGel(resolveMenuServing(best.drink,pour)!.price);
    const total = formatGel(best.total);
    const quantified = mainCount!==1 || drinkCount!==1 || pour;
    const kind = pour === "glass" ? localText(input.locale,"glass","бокал","ჭიქა") : pour === "bottle" ? localText(input.locale,"bottle","бутылка","ბოთლი") : "";
    const spoken = quantified
      ? `${mainName}: ${mainCount} × ${mainPrice}; ${drinkName}${kind ? ` (${kind})` : ""}: ${drinkCount} × ${drinkPrice}. ${localText(input.locale,"Subtotal","Подытог","შუალედური ჯამი")}: ${total}.`
      : input.locale === "en"
        ? `One main and one drink at or below ${limit}: ${mainName} at ${mainPrice} and ${drinkName} at ${drinkPrice}, together ${total}.`
        : input.locale === "ru"
          ? `Основное блюдо и напиток до ${limit}: ${mainName} за ${mainPrice} и ${drinkName} за ${drinkPrice}, вместе ${total}.`
          : `${limit}-მდე ძირითადი კერძი და სასმელი: ${mainName} ${mainPrice} და ${drinkName} ${drinkPrice}, ჯამში ${total}.`;
    const totals = totalWithFee(best.total);
    const feeLine = totals.percent ? localText(input.locale,
      ` Including ${totals.percent}% service: ${formatGel(totals.grandTotal)}.`,
      ` С учётом обслуживания (${totals.percent}%): ${formatGel(totals.grandTotal)}.`,
      ` მომსახურების (${totals.percent}%) ჩათვლით: ${formatGel(totals.grandTotal)}.`) : "";
    return withManyDishIds(polishGeorgianGrammar(spoken + feeLine), [best.main, best.drink]);
  }

  const type = mainsBelowQuestion(context) ? "main" : budgetBrowseType(context);
  if (!type) return null;
  const named = mentionedMenuDishes(input.dishes, context);
  const cost = (dish: AssistantDish) => resolveMenuServing(dish,requestedPour(context))?.price;
  const mains = available.filter(
    (dish) => {
      const price = cost(dish);
      return price != null && matchesCatalogType(dish,type) &&
        (!named.length || named.includes(dish)) && compare(price);
    },
  );
  const typeLabels: Record<CatalogType,string> = {
    main: localText(input.locale,"Main dishes","Основные блюда","ძირითადი კერძები"),
    drink: localText(input.locale,"Drinks","Напитки","სასმელები"),
    wine: localText(input.locale,"Wines","Вина","ღვინოები"),
    dessert: localText(input.locale,"Desserts","Десерты","დესერტები"),
    salad: localText(input.locale,"Salads","Салаты","სალათები"),
    soup: localText(input.locale,"Soups","Супы","სუპები"),
    kids: localText(input.locale,"Kids’ dishes","Детские блюда","საბავშვო კერძები"),
  };
  if (!mains.length) {
    const spoken = `${typeLabels[type]}: ${localText(input.locale,`no match for your ${limit} limit`,`нет вариантов для указанного бюджета ${limit}`,`${limit} ბიუჯეტით შესაფერისი პოზიცია ვერ მოიძებნა`)}.`;
    return `${polishGeorgianGrammar(spoken)}\nDISH_IDS: none`;
  }
  const shown = [...mains].sort(
    (a, b) => cost(a)! - cost(b)!,
  ).slice(0, 3);
  const names = shown.map(
    (dish) => `${displayName(dish, input.locale)} ${formatGel(inclusive ? totalWithFee(cost(dish)!).grandTotal : cost(dish)!)}`,
  );
  const spoken = `${typeLabels[type]} (${localText(input.locale,"budget","бюджет","ბიუჯეტი")} ${limit}): ${joinNames(names,input.locale)}.`;
  return withManyDishIds(polishGeorgianGrammar(spoken), shown);
}

/**
 * A whole meal on a budget ("3 პერსონაზე", "შემირჩიე მენიუ", "სასმელთან ერთად",
 * "dinner with drinks") — not a single-category price filter like "სასმელები 10 ლარამდე".
 */
function wantsBudgetMealPlan(message: string) {
  if (!hasBudget(message)) return false;
  if ((partySizeFromText(message) ?? 1) > 1) return true;
  return /მენიუ|ვახშამ|სადილ|ლანჩ|სუფრ|კერძებ\S*\s+(?:და\s+)?სასმ|სასმ\S*\s+ერთად|ერთად\s+სასმ|\b(?:menu|meal|dinner|lunch|supper)\b|with (?:a )?drinks?|меню|ужин|обед|с напитк/i.test(message);
}

function openBudgetMenuQuestion(message: string) {
  if (!hasBudget(message)) return false;
  if (wantsBudgetMealPlan(message)) return true;
  const party = partySizeFromText(message) ?? 1;
  if (party <= 1 && (budgetPairQuestion(message) || mainsBelowQuestion(message))) {
    return false;
  }
  if (party > 1) return true;
  return /მაქვს|შემომთავ|შემომთავაზ|შემირჩი|მირჩი|მენიუ|recommend|suggest|menu|посовет|меню|бюджет/i.test(
    message,
  );
}

function isMealMain(dish: AssistantDish) {
  if (/მჭად|გარნირ|სოუს/i.test(`${dish.name} ${dish.category ?? ""}`)) return false;
  if (matchesCatalogType(dish, "main")) return true;
  return /ხაჭაპურ|ხინკალ|კუბდარ|ლობიან|ჭვიშტარ|лобио|lobio/i.test(dish.name);
}

type PlanDrinkType = "wine" | "beer" | "lemonade" | "cocktail";

/** Drink families a guest can pick after a budget plan (category or name evidence). */
const PLAN_DRINK_TYPES: Array<{
  type: PlanDrinkType;
  alcoholic: boolean;
  label: [en: string, ru: string, ka: string];
  ask: RegExp;
  match: (dish: AssistantDish) => boolean;
}> = [
  {
    type: "wine",
    alcoholic: true,
    label: ["wine", "вино", "ღვინო"],
    ask: /ღვინ|\bwines?\b|вин[оа]|საფერავ|წინანდალ|რქაწითელ|ქისი|მუკუზან|ქინძმარაულ|ცოლიკოურ/i,
    match: (dish) => matchesCatalogType(dish, "wine") || /ღვინ|საფერავ|წინანდალ|რქაწითელ|მუკუზან|ქინძმარაულ|\bwine\b|вин[оа]/i.test(`${dish.name} ${dish.name_en ?? ""}`),
  },
  {
    type: "beer",
    alcoholic: true,
    label: ["beer", "пиво", "ლუდი"],
    ask: /ლუდ|\bbeers?\b|пив|ლაგერ|lager|\bales?\b|სიდრ|cider|сидр/i,
    match: (dish) => /ლუდ|ლაგერ|(?<![ა-ჰ])ელი(?![ა-ჰ])|სიდრ|\bbeers?\b|lager|\bale\b|cider|пив|сидр/i.test(`${dish.name} ${dish.name_en ?? ""}`),
  },
  {
    type: "lemonade",
    alcoholic: false,
    label: ["lemonade", "лимонад", "ლიმონათი"],
    ask: /ლიმონათ|lemonade|лимонад|უალკოჰოლო|non-?alcoholic|soft drink|безалкоголь|წვენ|juice|сок|ტარხუნ|tarkhun|тархун|კომპოტ|compote|компот/i,
    match: (dish) =>
      matchesCatalogType(dish, "drink") &&
      !matchesCatalogType(dish, "wine") &&
      /ლიმონათ|ტარხუნ|წვენ|კომპოტ|უალკოჰოლო|lemonade|juice|compote|soft|лимонад|сок|компот|тархун/i.test(`${dish.name} ${dish.name_en ?? ""} ${dish.category ?? ""}`) &&
      !/ლუდ|beer|пив|წყალ|water|вода|ყავა|coffee|ჩაი|\btea\b/i.test(`${dish.name} ${dish.name_en ?? ""}`),
  },
  {
    type: "cocktail",
    alcoholic: true,
    label: ["cocktail", "коктейль", "კოქტეილი"],
    ask: /კოქტეილ|cocktails?|коктейл/i,
    match: (dish) => /კოქტეილ|cocktail|коктейл/i.test(`${dish.category ?? ""} ${dish.name_en ?? ""}`),
  },
];

function planDrinkTypesOnMenu(dishes: AssistantDish[], noAlcohol: boolean) {
  return PLAN_DRINK_TYPES.filter(
    (entry) => (!noAlcohol || !entry.alcoholic) && dishes.some((dish) => entry.match(dish)),
  );
}

function joinTypeLabels(types: typeof PLAN_DRINK_TYPES, locale: MenuLocale) {
  const labels = types.map((entry) => localText(locale, ...entry.label));
  if (labels.length <= 1) return labels[0] ?? "";
  const last = labels[labels.length - 1];
  const or = localText(locale, "or", "или", "თუ");
  return `${labels.slice(0, -1).join(", ")} ${or} ${last}`;
}

/** Build a fee-aware meal for the whole party from a stated cash budget, without a model call. */
export function buildLocalChefBudgetMenuReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  serviceFeePercent?: number;
  constraints?: ChefActiveConstraints;
  state?: ChefConversationState;
  /** Receives the plan so a drink follow-up can pair with it. */
  onPlan?: (plan: ChefBudgetPlan) => void;
}): string | null {
  if (!openBudgetMenuQuestion(input.message)) return null;
  const budget = budgetAmount(input.message);
  if (!(budget != null && Number.isFinite(budget) && budget > 0)) {
    return `${validBudgetPrompt(input.locale)}\nDISH_IDS: none`;
  }
  const t = (en: string, ru: string, ka: string) => localText(input.locale, en, ru, ka);
  const party = Math.max(
    1,
    Math.min(
      20,
      partySizeFromText(input.message) ??
        input.constraints?.partySize ??
        input.state?.activePartySize ??
        1,
    ),
  );
  const available = constrainedPool(orderable(input.dishes), input.constraints);
  const fee = input.serviceFeePercent ?? input.constraints?.serviceFeePercent ?? 0;
  const grand = (subtotal: number) => cartTotals(subtotal, fee).grandTotal;
  const fits = (subtotal: number) =>
    strictlyUnder(input.message) ? grand(subtotal) < budget : grand(subtotal) <= budget + 1e-9;
  const cents = (value: number) => Math.round(value * 100) / 100;

  type Line = { dish: AssistantDish; qty: number; unit: number; pour?: DrinkPour | null };
  const lines: Line[] = [];
  const subtotalOf = (rows: Line[]) => cents(rows.reduce((sum, row) => sum + row.unit * row.qty, 0));

  // 1) Mains: one per guest, different dishes where the budget allows.
  const mainPool = available
    .filter(isMealMain)
    // "ცხელი წინაკერძები" (hot starters) and breakfast items are not a dinner main.
    .filter((dish) => !/წინაკერძ|starter|appeti[sz]er|закуск|საუზმ|ბრანჩ|breakfast|brunch|завтрак|საბავშვ|kids|детск/i.test(String(dish.category ?? "")))
    .map((dish) => ({ dish, price: canonicalDishPrice(dish) }))
    .filter((row) => row.price > 0)
    .sort((a, b) => a.price - b.price);
  // A sharing dish ("serves 3") covers several guests with one serving.
  const seatsOf = (dish: AssistantDish) => servesOf(dish);
  const perSeat = (row: { dish: AssistantDish; price: number }) => row.price / seatsOf(row.dish);
  const cheapestMain = mainPool[0]?.price;
  const cheapestSeat = mainPool.length ? Math.min(...mainPool.map(perSeat)) : null;
  const minMainsCost = mainPool.length
    ? Math.min(...mainPool.map((row) => servingsFor(row.dish, party) * row.price))
    : null;
  if (cheapestMain == null || cheapestSeat == null || minMainsCost == null || !fits(minMainsCost)) {
    const need = minMainsCost != null ? formatGel(grand(minMainsCost)) : null;
    const who = party > 1 ? t(` for ${party} guests`, ` на ${party} гостей`, ` ${party} პერსონაზე`) : "";
    return `${t(
      `${formatGel(budget)} is not enough for a main dish${who}.${need ? ` The minimum, with service, is ${need}.` : ""}`,
      `${formatGel(budget)} не хватает на основное блюдо${who}.${need ? ` Минимум с обслуживанием — ${need}.` : ""}`,
      `${formatGel(budget)}${who} ძირითადი კერძისთვის არ არის საკმარისი.${need ? ` მინიმუმ, მომსახურების ჩათვლით, ${need} დაგჭირდებათ.` : ""}`,
    )}\nDISH_IDS: none`;
  }

  const noAlcohol = Boolean(input.constraints?.noAlcohol);
  const wantsWine = !noAlcohol && /ღვინ|\bwines?\b|вин[оа]/i.test(input.message);
  const skipDrinks = /without (?:a )?drinks?|no drinks?|სასმელის გარეშე|без напит/i.test(input.message);
  const softDrinks = available.filter(
    (dish) =>
      matchesCatalogType(dish, "drink") &&
      !matchesCatalogType(dish, "wine") &&
      !/კოქტეილ|cocktail|ლუდ|beer|пив|ვისკ|whisk|არაყ|ჭაჭა|chacha|водк|коньяк|კონიაკ|martini|მარტინ|სპირტ|spirit|ყავა|coffee|кофе|ჩაი|\btea\b|чай|ესპრესო|espresso|ლატე|latte|латте|კაპუჩინ|cappuccin|капучин|ამერიკანო|americano|ფრაპე|frappe|раф|მოკა|mocha|წყალ|water|вода/i.test(
        `${dish.name} ${dish.name_en ?? ""} ${dish.category ?? ""}`,
      ),
  );
  const wines = available.filter((dish) => matchesCatalogType(dish, "wine"));

  // Reserve the drink before choosing mains so the meal always stays in budget.
  const drinkOptions = (): Line[] => {
    if (skipDrinks) return [];
    const options: Line[] = [];
    if (wantsWine) {
      for (const dish of wines) {
        const bottle = party >= 2 ? resolveMenuServing(dish, "bottle") : null;
        if (bottle && bottle.price > 0) {
          options.push({ dish, qty: bottlesFor(dish, party), unit: bottle.price, pour: "bottle" });
          continue;
        }
        const glass = resolveMenuServing(dish, "glass") ?? resolveMenuServing(dish);
        if (glass && glass.price > 0) options.push({ dish, qty: party, unit: glass.price, pour: glass.pour ?? null });
      }
    } else {
      for (const dish of softDrinks) {
        const serving = resolveMenuServing(dish);
        const unit = serving?.price ?? canonicalDishPrice(dish);
        if (unit > 0) options.push({ dish, qty: servingsFor(dish, party), unit, pour: serving?.pour ?? null });
      }
    }
    if (wantsWine) {
      // Wine scales with the budget: ~20% of it (a bottle on a generous budget,
      // glasses on a tight one).
      const target = (budget / (1 + fee / 100)) * 0.2;
      return options.sort(
        (a, b) => Math.abs(a.unit * a.qty - target) - Math.abs(b.unit * b.qty - target),
      );
    }
    // Soft drinks: popular first, then the cheaper house option.
    return options.sort(
      (a, b) =>
        Number(Boolean(b.dish.is_popular)) - Number(Boolean(a.dish.is_popular)) ||
        a.unit * a.qty - b.unit * b.qty,
    );
  };
  const drinkCandidates = drinkOptions();
  const mainsFloor = minMainsCost;
  // The guest named a drink but no lemonade/wine fits: water, tea or coffee
  // is a better answer than "a drink no longer fits".
  const guestAskedDrink = /სასმ|სასმლ|ღვინ|ლიმონათ|drink|wine|lemonade|напит|вин[оа]|лимонад/i.test(input.message);
  const basicDrinks = (): Line[] =>
    skipDrinks || !guestAskedDrink
      ? []
      : available
          .filter((dish) => matchesCatalogType(dish, "drink") && (!noAlcohol || !matchesCatalogType(dish, "wine")))
          .flatMap((dish) => {
            const serving = resolveMenuServing(dish, "glass") ?? resolveMenuServing(dish);
            const unit = serving?.price ?? canonicalDishPrice(dish);
            return unit > 0 ? [{ dish, qty: party, unit, pour: serving?.pour ?? null }] : [];
          })
          .sort((a, b) => a.unit - b.unit);
  const drinkLine =
    drinkCandidates.find((row) => fits(mainsFloor + row.unit * row.qty) &&
      row.unit * row.qty <= Math.max(budget * 0.3, row.unit * (row.pour === "bottle" ? row.qty : 1))) ??
    [...drinkCandidates].sort((a, b) => a.unit * a.qty - b.unit * b.qty).find((row) => fits(mainsFloor + row.unit * row.qty)) ??
    basicDrinks().find((row) => fits(mainsFloor + row.unit * row.qty));
  const drinkCost = drinkLine ? drinkLine.unit * drinkLine.qty : 0;

  const capForMains = Math.max(mainsFloor, budget / (1 + fee / 100) - drinkCost);
  // Aim a little under the per-guest share so a shared salad/starter still fits.
  const perGuest = capForMains / party;
  const aim = perGuest * (party >= 2 ? 0.8 : 0.9);
  const ranked = [...mainPool].sort((a, b) => {
    const pa = Number(Boolean(a.dish.is_popular));
    const pb = Number(Boolean(b.dish.is_popular));
    const da = Math.abs(perSeat(a) - aim);
    const db = Math.abs(perSeat(b) - aim);
    // A sharing dish that fits the table ("serves 4" for 4 guests) goes first: it is
    // the restaurant's own answer for a group.
    const sa = seatsOf(a.dish) > 1 && seatsOf(a.dish) <= party + 1 && a.price <= capForMains ? 0 : 1;
    const sb = seatsOf(b.dish) > 1 && seatsOf(b.dish) <= party + 1 && b.price <= capForMains ? 0 : 1;
    return sa - sb || (perSeat(a) <= perGuest ? 0 : 1) - (perSeat(b) <= perGuest ? 0 : 1) || pb - pa || da - db;
  });
  const seatsPlaced = (rows: Line[]) => rows.reduce((sum, line) => sum + line.qty * seatsOf(line.dish), 0);
  const mains: Line[] = [];
  const usedCategories = new Set<string>();
  let mainSpend = 0;
  for (const pass of [0, 1]) {
    for (const row of ranked) {
      const placed = seatsPlaced(mains);
      if (placed >= party) break;
      if (mains.some((line) => line.dish === row.dish)) continue;
      // A big sharing dish is not offered to a table it would mostly go to waste on.
      if (seatsOf(row.dish) > party - placed + 1) continue;
      const category = String(row.dish.category ?? "");
      if (pass === 0 && party > 1 && usedCategories.has(category) && ranked.length > party) continue;
      const slotsAfter = Math.max(0, party - placed - seatsOf(row.dish));
      if (mainSpend + row.price + slotsAfter * cheapestSeat > capForMains + 1e-9) continue;
      mains.push({ dish: row.dish, qty: 1, unit: row.price });
      usedCategories.add(category);
      mainSpend += row.price;
    }
  }
  // Fewer distinct dishes than guests: repeat the cheapest chosen main.
  while (seatsPlaced(mains) < party) {
    const cheapestPool = [...mainPool].sort((a, b) => servingsFor(a.dish, party) * a.price - servingsFor(b.dish, party) * b.price)[0];
    const target =
      [...mains].sort((a, b) => a.unit / seatsOf(a.dish) - b.unit / seatsOf(b.dish))[0] ??
      (mains.push({ dish: cheapestPool.dish, qty: 0, unit: cheapestPool.price }), mains[mains.length - 1]);
    target.qty += 1;
    mainSpend += target.unit;
  }
  lines.push(...mains);
  if (drinkLine) lines.push(drinkLine);

  // 2) Shared starters/salads with what is left (at most two, never past the budget).
  if (party >= 2 || budget - grand(subtotalOf(lines)) > 8) {
    const extras = available
      .filter(
        (dish) =>
          !isMealMain(dish) &&
          !matchesCatalogType(dish, "drink") &&
          !matchesCatalogType(dish, "dessert") &&
          !/სოუს|sauce|соус|მჭად|პური|bread|хлеб/i.test(`${dish.name} ${dish.category ?? ""}`) &&
          // Breakfast/brunch and kids' plates are not a shared dinner starter.
          !/საუზმ|ბრანჩ|breakfast|brunch|завтрак|საბავშვ|kids|детск|ნაყინ|ice cream|морожен/i.test(String(dish.category ?? "")) &&
          !lines.some((line) => line.dish === dish),
      )
      .map((dish) => ({ dish, price: canonicalDishPrice(dish) }))
      .filter((row) => row.price > 0)
      .sort(
        (a, b) =>
          Number(matchesCatalogType(b.dish, "salad")) - Number(matchesCatalogType(a.dish, "salad")) ||
          Number(Boolean(b.dish.is_popular)) - Number(Boolean(a.dish.is_popular)) ||
          b.price - a.price,
      );
    const maxShared = party >= 3 ? 2 : 1;
    let added = 0;
    for (const row of extras) {
      if (added >= maxShared) break;
      // Shared by the table; when the restaurant says how many it serves, scale to the party.
      const qty = parseServes(row.dish.serves) ? servingsFor(row.dish, party) : 1;
      if (!fits(subtotalOf(lines) + row.price * qty)) continue;
      if (lines.some((line) => String(line.dish.category ?? "") === String(row.dish.category ?? "") && !isMealMain(line.dish))) continue;
      lines.push({ dish: row.dish, qty, unit: row.price });
      added += 1;
    }
  }

  // 3) Dessert when the budget still has room: one per guest, else one to share.
  const skipDessert = /without (?:a )?dessert|no dessert|დესერტის გარეშე|без десерт/i.test(input.message);
  if (!skipDessert) {
    const desserts = available
      .filter((dish) => matchesCatalogType(dish, "dessert") && !lines.some((line) => line.dish === dish))
      .map((dish) => ({ dish, price: canonicalDishPrice(dish) }))
      .filter((row) => row.price > 0)
      .sort(
        (a, b) =>
          Number(Boolean(b.dish.is_popular)) - Number(Boolean(a.dish.is_popular)) ||
          b.price - a.price,
      );
    const base = subtotalOf(lines);
    const perGuest = desserts.find((row) => fits(base + row.price * servingsFor(row.dish, party)));
    const shared = perGuest ? null : desserts.find((row) => fits(base + row.price));
    const pick = perGuest ?? shared;
    if (pick) lines.push({ dish: pick.dish, qty: perGuest ? servingsFor(pick.dish, party) : 1, unit: pick.price });
  }

  const subtotal = subtotalOf(lines);
  const totals = cartTotals(subtotal, fee);
  const pourLabel = (pour?: DrinkPour | null) =>
    pour === "bottle" ? t(" (bottle)", " (бутылка)", " (ბოთლი)") : pour === "glass" ? t(" (glass)", " (бокал)", " (ჭიქა)") : "";
  const bullet = (line: Line) => {
    const serves = line.pour === "glass" ? null : servesLabel(line.dish.serves, input.locale);
    const name = `**${displayName(line.dish, input.locale)}**${pourLabel(line.pour)}${serves ? ` (${serves})` : ""}`;
    return line.qty > 1
      ? `- ${name} — ${line.qty} × ${formatGel(line.unit)} = ${formatGel(cents(line.unit * line.qty))}`
      : `- ${name} — ${formatGel(line.unit)}`;
  };
  const ruGuests = party % 10 >= 2 && party % 10 <= 4 && (party % 100 < 12 || party % 100 > 14) ? "гостя" : "гостей";
  const who =
    party > 1
      ? t(` for ${party} guests`, ` на ${party} ${ruGuests}`, ` ${party} პერსონაზე`)
      : "";
  const intro = t(
    `Within ${formatGel(budget)}${who} I suggest:`,
    `В пределах ${formatGel(budget)}${who} предлагаю:`,
    `${formatGel(budget)}-ის ფარგლებში${who} გირჩევთ:`,
  );
  const allergyActive = (input.constraints?.blockedAllergens?.length ?? 0) > 0;
  const askedDrink = /სასმ|სასმლ|ღვინ|ლიმონათ|drink|wine|lemonade|напит|вин[оа]|лимонад/i.test(input.message);
  const drinkNote =
    !askedDrink
      ? ""
      : !skipDrinks && !drinkLine && !drinkCandidates.length
      ? allergyActive
        ? t(
            " I did not add a drink: their allergens are not listed on the menu, so please check with your waiter.",
            " Напиток не добавил: аллергены напитков в меню не указаны, уточните у официанта.",
            " სასმელი არ დავამატე — სასმელების ალერგენები მენიუში მითითებული არ არის, გთხოვთ, მიმტანს გადაამოწმოთ.",
          )
        : t(
            " I could not find a suitable drink on the menu.",
            " Подходящего напитка в меню не нашёл.",
            " შესაფერისი სასმელი მენიუში ვერ ვიპოვე.",
          )
      : !skipDrinks && !drinkLine
      ? t(
          " A drink no longer fits this budget.",
          " Напиток в этот бюджет уже не помещается.",
          " სასმელი ამ ბიუჯეტში აღარ ეტევა.",
        )
      : noAlcohol && /ღვინ|\bwines?\b|вин[оа]/i.test(input.message)
        ? t(" I kept the drinks non-alcoholic.", " Напитки подобрал безалкогольные.", " სასმელი უალკოჰოლო შევარჩიე.")
        : "";
  const totalLine = t(
    `Subtotal ${formatGel(totals.subtotal)}${totals.percent ? `, with ${totals.percent}% service ${formatGel(totals.grandTotal)}` : ""} — within your ${formatGel(budget)}.`,
    `Подытог ${formatGel(totals.subtotal)}${totals.percent ? `, с обслуживанием ${totals.percent}% — ${formatGel(totals.grandTotal)}` : ""}, укладывается в ${formatGel(budget)}.`,
    `ჯამი ${formatGel(totals.subtotal)}${totals.percent ? `, მომსახურების (${totals.percent}%) ჩათვლით ${formatGel(totals.grandTotal)}` : ""} — ${formatGel(budget)}-ში ეტევა.`,
  );
  const left = cents(budget - totals.grandTotal);
  // Leftover budget: offer a drink by TYPE; the guest's pick is paired with
  // these dishes on the next turn (buildLocalChefPlanDrinkReply).
  const drinkTypes = planDrinkTypesOnMenu(available, noAlcohol);
  const offerDrink = left >= Math.max(10, budget * 0.15) && drinkTypes.length > 0;
  const leftLine = offerDrink
    ? t(
        `\n\nYou still have ${formatGel(left)} left in your budget. Would you like to add a drink? Which kind: ${joinTypeLabels(drinkTypes, input.locale)}?`,
        `\n\nВ бюджете остаётся ещё ${formatGel(left)}. Добавить напиток? Что предпочитаете: ${joinTypeLabels(drinkTypes, input.locale)}?`,
        `\n\nბიუჯეტში კიდევ ${formatGel(left)} რჩება. გსურთ სასმელის დამატება? რას ისურვებდით — ${joinTypeLabels(drinkTypes, input.locale)}?`,
      )
    : "";
  input.onPlan?.({
    budget,
    party,
    feePercent: fee,
    strict: strictlyUnder(input.message),
    items: lines.map((line) => ({ id: String(line.dish.id ?? "").toLowerCase(), qty: line.qty, unit: line.unit })).filter((item) => item.id),
    awaitingDrink: offerDrink,
  });
  const spoken = `${intro}\n${lines.map(bullet).join("\n")}\n\n${totalLine}${drinkNote}${leftLine}`;
  const ids = [...new Set(lines.map((line) => String(line.dish.id ?? "").trim()).filter(Boolean))];
  return `${polishGeorgianGrammar(spoken)}\nDISH_IDS: ${ids.length ? ids.join(",") : "none"}`;
}

/**
 * Follow-up to a budget plan's drink offer. The guest names a drink type
 * ("ღვინო", "ლიმონათი", "beer"…); answer ONLY drinks of that type that the
 * restaurant paired (pairing_dish_ids, either direction) with the planned
 * dishes, and only those that still fit the remaining budget.
 */
export function buildLocalChefPlanDrinkReply(input: {
  message: string;
  dishes: AssistantDish[];
  locale: MenuLocale;
  state?: ChefConversationState;
  constraints?: ChefActiveConstraints;
}): { reply: string; plan: ChefBudgetPlan } | null {
  const plan = input.state?.budgetPlan;
  if (!plan?.awaitingDrink) return null;
  const t = (en: string, ru: string, ka: string) => localText(input.locale, en, ru, ka);
  const message = input.message.trim();
  const noAlcohol = Boolean(input.constraints?.noAlcohol);
  const available = constrainedPool(orderable(input.dishes), input.constraints);
  const types = planDrinkTypesOnMenu(available, noAlcohol);
  // "საფერავი რა ღირს?" is a fact question, not a pick of the drink type.
  if (message.length > 60 || detectChefFactKind(message)) return null;
  const chosen = types.find((entry) => entry.ask.test(message));
  const missingType = chosen ? null : PLAN_DRINK_TYPES.find((entry) => entry.ask.test(message));
  if (missingType) {
    const label = localText(input.locale, ...missingType.label);
    const why =
      noAlcohol && missingType.alcoholic
        ? t(
            `You asked for no alcohol, so I will not suggest ${label}.`,
            `Вы просили без алкоголя, поэтому ${label} не предлагаю.`,
            `უალკოჰოლო სასმელი ისურვეთ, ამიტომ ${label.replace(/ი$/, "")}ს არ შემოგთავაზებთ.`,
          )
        : t(
            `We have no ${label} on the menu.`,
            `В меню нет категории «${label}».`,
            `მენიუში ${label} არ გვაქვს.`,
          );
    const offer = types.length
      ? t(
          ` I can suggest: ${joinTypeLabels(types, input.locale)}.`,
          ` Могу предложить: ${joinTypeLabels(types, input.locale)}.`,
          ` შემიძლია შემოგთავაზოთ: ${joinTypeLabels(types, input.locale)}.`,
        )
      : "";
    return { reply: `${polishGeorgianGrammar(`${why}${offer}`)}\nDISH_IDS: none`, plan };
  }
  const declined = /^(?:არა|არ მინდა|არა,? მადლობა|no|no thanks|nope|нет|не надо|не нужно)(?![\p{L}])/iu.test(message);
  if (declined && !chosen) return null;
  const agreed = /^(?:კი|დიახ|ჰო|კარგი|ok|okay|yes|sure|да|давай|конечно)(?![\p{L}])/iu.test(message);
  if (!chosen) {
    if (!agreed || message.length > 40) return null;
    return {
      reply: `${t(
        `Gladly. Which kind would you like: ${joinTypeLabels(types, input.locale)}?`,
        `С удовольствием. Что предпочитаете: ${joinTypeLabels(types, input.locale)}?`,
        `სიამოვნებით. რას ისურვებდით — ${joinTypeLabels(types, input.locale)}?`,
      )}\nDISH_IDS: none`,
      plan,
    };
  }

  const byId = new Map(input.dishes.map((dish) => [String(dish.id ?? "").toLowerCase(), dish] as const));
  const planDishes = plan.items
    .map((item) => byId.get(item.id))
    .filter((dish): dish is AssistantDish => Boolean(dish));
  const foods = planDishes.filter((dish) => !matchesCatalogType(dish, "drink"));
  const subtotal = Math.round(plan.items.reduce((sum, item) => sum + item.unit * item.qty, 0) * 100) / 100;
  const grand = (value: number) => cartTotals(value, plan.feePercent).grandTotal;
  const fits = (value: number) => (plan.strict ? grand(value) < plan.budget : grand(value) <= plan.budget + 1e-9);
  const left = Math.max(0, Math.round((plan.budget - grand(subtotal)) * 100) / 100);
  const pairedWith = (drink: AssistantDish) => {
    const id = String(drink.id ?? "").toLowerCase();
    const drinkPairs = new Set((drink.pairing_dish_ids ?? []).map((x) => String(x).toLowerCase()));
    return foods.filter(
      (food) =>
        (food.pairing_dish_ids ?? []).some((x) => String(x).toLowerCase() === id) ||
        drinkPairs.has(String(food.id ?? "").toLowerCase()),
    );
  };
  const serve = (drink: AssistantDish) => {
    if (chosen.type === "wine" && plan.party >= 2) {
      const bottle = resolveMenuServing(drink, "bottle");
      if (bottle && bottle.price > 0) return { qty: bottlesFor(drink, plan.party), unit: bottle.price, pour: "bottle" as DrinkPour };
    }
    const serving = resolveMenuServing(drink, chosen.type === "wine" ? "glass" : null) ?? resolveMenuServing(drink);
    const unit = serving?.price ?? canonicalDishPrice(drink);
    const qty = serving?.pour === "glass" ? plan.party : servingsFor(drink, plan.party);
    return { qty, unit, pour: serving?.pour ?? null };
  };
  const typeLabel = localText(input.locale, ...chosen.label);
  const paired = available
    .filter((dish) => chosen.match(dish) && !planDishes.includes(dish))
    .map((dish) => ({ dish, foods: pairedWith(dish), ...serve(dish) }))
    .filter((row) => row.foods.length > 0 && row.unit > 0)
    .sort((a, b) => b.foods.length - a.foods.length || a.unit * a.qty - b.unit * b.qty);

  if (!paired.length) {
    const others = types
      .filter((entry) => entry.type !== chosen.type)
      .filter((entry) =>
        available.some((dish) => entry.match(dish) && !planDishes.includes(dish) && pairedWith(dish).length > 0),
      );
    const hint = others.length
      ? t(
          ` These dishes do pair with: ${joinTypeLabels(others, input.locale)}.`,
          ` К этим блюдам подходят: ${joinTypeLabels(others, input.locale)}.`,
          ` ამ კერძებს უხდება: ${joinTypeLabels(others, input.locale)}.`,
        )
      : "";
    return {
      reply: `${t(
        `The restaurant has not paired any ${typeLabel} with these dishes.`,
        `Ресторан не указал сочетаний с этими блюдами для категории «${typeLabel}».`,
        `ამ კერძებთან შესახამებელი ${typeLabel} რესტორანს მითითებული არ აქვს.`,
      )}${hint}\nDISH_IDS: none`,
      plan,
    };
  }

  const affordable = paired.filter((row) => fits(subtotal + row.unit * row.qty)).slice(0, 3);
  if (!affordable.length) {
    return {
      reply: `${t(
        `The ${typeLabel} that pairs with these dishes no longer fits the remaining ${formatGel(left)}.`,
        `Подходящий напиток («${typeLabel}») уже не укладывается в оставшиеся ${formatGel(left)}.`,
        `ამ კერძებს შეხამებული ${typeLabel} დარჩენილ ${formatGel(left)}-ში აღარ ეტევა.`,
      )}\nDISH_IDS: none`,
      plan,
    };
  }

  const pourLabel = (pour: DrinkPour | null) =>
    pour === "bottle" ? t(" (bottle)", " (бутылка)", " (ბოთლი)") : pour === "glass" ? t(" (glass)", " (бокал)", " (ჭიქა)") : "";
  const lines = affordable.map((row) => {
    const cost = Math.round(row.unit * row.qty * 100) / 100;
    const price = row.qty > 1 ? `${row.qty} × ${formatGel(row.unit)} = ${formatGel(cost)}` : formatGel(cost);
    const goesWith = joinNames(row.foods.slice(0, 3).map((food) => displayName(food, input.locale)), input.locale);
    const total = formatGel(grand(subtotal + cost));
    return `- **${displayName(row.dish, input.locale)}**${pourLabel(row.pour)} — ${price}. ${t(
      `Pairs with ${goesWith}; new total with service ${total}.`,
      `Сочетается с: ${goesWith}; новый итог с обслуживанием ${total}.`,
      `უხდება: ${goesWith}. ახალი ჯამი მომსახურებით ${total}.`,
    )}`;
  });
  const intro = t(
    `${typeLabel[0].toUpperCase()}${typeLabel.slice(1)} that pairs with your dishes, within the remaining ${formatGel(left)}:`,
    `Из напитков (${typeLabel}) к вашим блюдам подходит, в пределах оставшихся ${formatGel(left)}:`,
    `თქვენს კერძებს შეხამებული ${typeLabel}, დარჩენილი ${formatGel(left)}-ის ფარგლებში:`,
  );
  const outro = t(
    "Shall I add one of them?",
    "Добавить какой-нибудь из них?",
    "რომელიმე დაგიმატოთ?",
  );
  const ids = affordable.map((row) => String(row.dish.id ?? "")).filter(Boolean);
  return {
    reply: `${polishGeorgianGrammar(`${intro}\n${lines.join("\n")}\n\n${outro}`)}\nDISH_IDS: ${ids.join(",") || "none"}`,
    plan,
  };
}
