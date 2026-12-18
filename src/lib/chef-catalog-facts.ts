import type { AssistantDish } from "@/lib/ai-assistant";
import { resolveMenuServing, type DrinkPour } from "@/lib/menu-lane";
import { dishNameFromFields, formatGel, type MenuLocale } from "@/lib/menu-copy";
import { cartTotals } from "@/lib/service-fee";

type FactsInput = { message: string; dishes: AssistantDish[]; locale: MenuLocale };
export const localText = (l: MenuLocale, en: string, ru: string, ka: string) =>
  l === "en" ? en : l === "ru" ? ru : ka;
const normalize = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim();
const names = (d: AssistantDish) => [d.name, d.name_en, d.name_ru].filter((n): n is string => !!n).map(normalize);
export const isExactMenuName = (d: AssistantDish, text: string) => names(d).includes(normalize(text));

/** Match complete names on word boundaries; ignore a short alias nested in a longer name. */
export function mentionedMenuDishes(dishes: AssistantDish[], message: string) {
  const text = ` ${normalize(message)} `;
  const hits = dishes.flatMap(d => names(d).flatMap(name => {
    const i = text.indexOf(` ${name} `);
    return i < 0 ? [] : [{ d, i, end: i + name.length }];
  }));
  return [...new Set(hits.filter(h => !hits.some(o => o.i <= h.i && o.end >= h.end && o.end-o.i > h.end-h.i)).map(h => h.d))];
}

export function budgetAmount(message: string): number | null {
  const m = message.replace(/−/g, "-").match(/(?<![\d.,])(-?)\s*₾\s*(-?\d+(?:[.,]\d+)?)|(?<![\d.,])(-?\d+(?:[.,]\d+)?)\s*(?:₾|gel\b|lari\b|лари|ლარ)/i);
  if (!m) return null;
  const raw = m[3] ?? `${m[1]}${m[2]}`;
  if (!/^-?\d+(?:[.,]\d{1,2})?$/.test(raw)) return NaN;
  return Number(raw.replace(",", "."));
}
export const hasBudget = (s: string) => /₾|\bgel\b|\blari\b|(?<!\p{L})(?:лари|ლარ(?:ი|ში|ის|ამდე)?)(?!\p{L})|budget|limit|бюджет|ლიმიტ|ბიუჯეტ/iu.test(s);
export const validBudgetPrompt = (l: MenuLocale) => localText(l,
  "Please specify a positive numeric budget in GEL.", "Укажите положительную сумму бюджета в лари.", "გთხოვთ, მიუთითეთ დადებითი რიცხვი ლარებში.");
export const feeInclusive = (s: string) => /includ(?:ing|ed).*(?:fee|service)|with (?:the )?service|after service|с уч[её]том|включая|მომსახურებ\S*\s+(?:საკომისიოს\s+)?ჩათვლით/i.test(s);
export const strictlyUnder = (s: string) => /(?:\bunder\b|less than|below|дешевле|меньше|ნაკლებ|იაფ)/i.test(s) && !/or less|or below/i.test(s);
export const fitsLimit = (value: number, budget: number, message: string) => strictlyUnder(message) ? value < budget : value <= budget;

const pourGlass = /glass(?:es)?|бокал|ჭიქ/i;
const pourBottle = /bottles?|бутыл|ბოთლ/i;
const units = /(?:\b(?:glasses|glass|bottles?|portions?|servings?|orders?)\b|бокал\p{L}*|бутыл\p{L}*|порци\p{L}*|ჭიქ\p{L}*|ბოთლ\p{L}*|ულუფ\p{L}*|პორცი\p{L}*)/iu;
const quantities: Record<string, number> = {
  zero:0, ноль:0, ნული:0,
  a:1, an:1, one:1, один:1, одна:1, одну:1, ერთი:1, two:2, два:2, две:2, ორი:2,
  three:3, три:3, სამი:3, four:4, четыре:4, ოთხი:4, five:5, пять:5, ხუთი:5,
  six:6, шесть:6, ექვსი:6, seven:7, семь:7, შვიდი:7, eight:8, восемь:8, რვა:8,
  nine:9, девять:9, ცხრა:9, ten:10, десять:10, ათი:10,
};
export function countBeforeUnit(message: string, unit: RegExp) {
  const i = message.search(unit);
  if (i < 0) return 1;
  const preceding = message.slice(0,i).trim().split(/\s+/).pop()?.toLowerCase() ?? "";
  if (/^[-+]?\d+(?:[.,]\d+)?$/.test(preceding)) return Number(preceding.replace(",","."));
  return quantities[preceding] ?? 1;
}
export const requestedPour = (message: string): DrinkPour | null => pourGlass.test(message) ? "glass" : pourBottle.test(message) ? "bottle" : null;
export const hasServing = (s: string) => units.test(s);
export function servingQuote(d: AssistantDish, msg: string, locale: MenuLocale, fee: number): {text: string; offer: boolean} | null {
  const hasGlass = pourGlass.test(msg), hasBottle = pourBottle.test(msg);
  const unit = msg.match(units);
  const namePrefix = [d.name,d.name_en,d.name_ru].flatMap(name => {
    const idx = name ? msg.toLowerCase().indexOf(name.toLowerCase()) : -1;
    return idx < 0 ? [] : [msg.slice(0,idx)];
  })[0];
  const prefix = unit ? msg.slice(0, unit.index) : namePrefix ?? "";
  const q = prefix.trim().replace(/(?:×|(?<=\d)x)$/i,"").trim().split(/\s+/).pop()?.toLowerCase();
  const explicitCount = q && (q in quantities || /^[-+]?\d/.test(q));
  const n = q && /^[-+]?\d+(?:[.,]\d+)?$/.test(q) ? Number(q.replace(",", ".")) : q ? quantities[q] ?? 1 : 1;
  const budget = budgetAmount(msg);
  if (!unit && !hasBudget(msg) && !explicitCount) return null;
  const t = (en: string, ru: string, ka: string) => localText(locale, en, ru, ka);
  if (hasGlass && hasBottle) return {text:t("Which serving should I price: glass or bottle?", "Какую цену проверить: за бокал или бутылку?", "რომელი ფასი გსურთ — ჭიქის თუ ბოთლის?"), offer:false};
  const ambiguousPlural = !explicitCount && unit && /^(?:glasses|bottles|servings|portions|orders|бутылки|бутылок|бокалов|бокала|порций|ჭიქები|ბოთლები)$/iu.test(unit[0]);
  if (!Number.isSafeInteger(n) || n <= 0 || ambiguousPlural || (q && /^(?:few|several|несколько|რამდენიმე)$/i.test(q))) return {text:t("Please specify a positive whole number of servings.", "Укажите целое положительное число порций.", "მიუთითეთ ულუფების დადებითი მთელი რაოდენობა."), offer:false};
  if (hasBudget(msg) && !(budget != null && budget > 0 && Number.isFinite(budget))) return {text:validBudgetPrompt(locale), offer:false};
  const pour: DrinkPour | null = hasGlass ? "glass" : hasBottle ? "bottle" : null;
  const serving = resolveMenuServing(d, pour);
  const kind = pour ?? serving?.pour;
  const unitLabel = kind === "glass" ? t("glass", "бокал", "ჭიქა") : kind === "bottle" ? t("bottle", "бутылка", "ბოთლი") : t("serving", "порция", "ულუფა");
  const name = dishNameFromFields(d, locale);
  if (!serving) return {text:t(`${name}: ${unitLabel} is not priced on this menu.`, `${name}: цена не указана (${unitLabel}).`, `${name}: ფასი არ არის მითითებული (${unitLabel}).`), offer:false};
  const {price} = serving;
  const totals = cartTotals(n * Math.round(price*100)/100, fee);
  let text = `${name} (${unitLabel}): ${n} × ${formatGel(price)} = ${formatGel(totals.subtotal)}.`;
  if (totals.percent) text += ` ${t("Including service", "С учётом обслуживания", "მომსახურების ჩათვლით")} (${totals.percent}%): ${formatGel(totals.grandTotal)}.`;
  const fits = budget == null || fitsLimit(feeInclusive(msg) ? totals.grandTotal : totals.subtotal, budget, msg);
  if (budget != null) text += ` ${fits ? t("Within budget", "В пределах бюджета", "ბიუჯეტში ჯდება") : t("Over the budget limit", "Не укладывается в бюджет", "ბიუჯეტში არ ჯდება")}: ${formatGel(budget)}.`;
  return {text, offer:fits};
}

export type CatalogType = "main"|"drink"|"wine"|"dessert"|"salad"|"soup"|"kids";
const SIDE_CATEGORY_RE =
  /გარნირ|სოუს|საიდ|side(?:s| dish)?|гарнир|соус|ხინკლის გარნირ/i;
const MAIN_CATEGORY_RE =
  /ძირითად|ხორცის კერძები|თევზის კერძები|ცხელი კერძები|ცხელი|გრილი|პასტა|რიზოტო|პიცა|თევზი და ზღვის|ვეგანური ძირითად|მწვად|ხინკალ|ხაჭაპურ|ქართული ძირითად|ქართული კერძ|ხორცი|ქათამ|საქონ|ღორ|\bmains?\b|entrée|entree|основн|горячие блюда|горяч|grill|pasta|pizza|seafood|khinkali|khachapuri|mains?|горячие/i;
const DRINK_CATEGORY_RE =
  /სასმელ|ღვინ|ლუდ|ყავა|ჩაი|კოქტეილ|წყალ|ლიმონათ|წვენ|ბარი|\b(?:drinks?|beverages?|wines?|beers?|coffee|teas?|cocktails?|bar|spirits?|juice|water|lemonade|soda)\b|напит|вин[оа]|пив|кофе|чай|коктейл|бар|сок|вод[аы]|лимонад/i;
const DESSERT_CATEGORY_RE =
  /დესერტ|ნაყინ|სორბეტ|ტკბილ|ჩურჩხელ|გოზინაყ|dessert|ice cream|sorbet|sweet|десерт|морожен|сладк/i;

export function isSideCategory(category?: string | null) {
  return SIDE_CATEGORY_RE.test(String(category ?? ""));
}

export function matchesCatalogType(d: AssistantDish, type: CatalogType): boolean {
  const c = d.category ?? "";
  switch (type) {
    case "main": {
      const nameBlob = [d.name, d.name_en, d.name_ru].filter(Boolean).join(" ");
      if (isSideCategory(c) || /მჭად|cornbread|გარნირ|სოუს|side dish|гарнир/i.test(`${c} ${nameBlob}`)) {
        return false;
      }
      return !matchesCatalogType(d, "dessert") &&
        !matchesCatalogType(d, "drink") &&
        !matchesCatalogType(d, "salad") &&
        !matchesCatalogType(d, "soup") &&
        MAIN_CATEGORY_RE.test(c);
    }
    case "wine": return /ღვინ|\bwines?\b|вин[оа]|винная/i.test(c) ||
      (DRINK_CATEGORY_RE.test(c) && /ღვინ|\bwine\b|вин[оа]/i.test([d.name,d.name_en,d.name_ru].join(" ")));
    case "drink": return DRINK_CATEGORY_RE.test(c);
    case "dessert": return DESSERT_CATEGORY_RE.test(c);
    case "salad": return /სალათ|salad|салат/i.test(c);
    case "soup": return /სუპ|წვნიან|soup|суп/i.test(c);
    case "kids": return /საბავშვ|kids|child|детск/i.test(c);
  }
}

/** Up to 3 dishes from different sections, closest to the section's median price. */
function popularityFallbackPicks(pool: AssistantDish[], type: CatalogType | null) {
  const mains = type ? pool : pool.filter(d => matchesCatalogType(d, "main"));
  const source = mains.length ? mains : pool;
  const priced = source.filter(d => (resolveMenuServing(d)?.price ?? 0) > 0);
  const byCategory = new Map<string, AssistantDish[]>();
  for (const d of priced) {
    const key = (d.category ?? "").trim().toLowerCase();
    byCategory.set(key, [...(byCategory.get(key) ?? []), d]);
  }
  const picks: AssistantDish[] = [];
  for (const group of [...byCategory.values()].sort((a, b) => b.length - a.length)) {
    const prices = group.map(d => resolveMenuServing(d)?.price ?? 0).sort((a, b) => a - b);
    const median = prices[Math.floor(prices.length / 2)];
    const pick = [...group].sort((a, b) =>
      Math.abs((resolveMenuServing(a)?.price ?? 0) - median) - Math.abs((resolveMenuServing(b)?.price ?? 0) - median))[0];
    if (pick) picks.push(pick);
    if (picks.length === 3) break;
  }
  return picks;
}

/** Only rank stored measurements, over the complete available pool before limiting cards. */
export function buildLocalChefGlobalReply({message:m,dishes,locale:l}: FactsInput): string|null {
  const min = /cheapest|least expensive|сам\p{L}*\s+деш[её]в|ყველაზე\s+იაფ/iu.test(m);
  const max = /most expensive|priciest|сам\p{L}*\s+дорог|ყველაზე\s+ძვირ/iu.test(m);
  const slow = /slowest|longest.*(?:prep|cook)|(?:cook|take).*longest|сам\p{L}*\s+долг|дольше всего|მზადდება\s+ნელა|ყველაზე\s+(?:ნელ|დიდხანს)/iu.test(m);
  const pop = /most popular|best.?seller|most ordered|сам\p{L}*\s+популяр|ყველაზე\s+პოპულარ|ბესტსელ/iu.test(m);
  if ([min,max,slow,pop].filter(Boolean).length !== 1 || hasBudget(m) || /vegan|vegetarian|gluten|fasting|სამარხვ|ვეგეტარ|постн|веган/i.test(m)) return null;
  const type: CatalogType | null = /wine|ღვინ|вино/i.test(m) ? "wine" : /main|ძირითად|основн/i.test(m) ? "main" : /drink|სასმელ|напит/i.test(m) ? "drink" : /dessert|დესერტ|десерт/i.test(m) ? "dessert" : /salad|სალათ|салат/i.test(m) ? "salad" : /soup|სუპ|წვნიან|суп/i.test(m) ? "soup" : null;
  const mentioned = mentionedMenuDishes(dishes,m);
  const pool = dishes.filter(d => d.is_available !== false &&
    (!type || matchesCatalogType(d,type)) && (!mentioned.length || mentioned.includes(d)));
  const metric = (d:AssistantDish) => slow ? Number(d.prep_minutes) : pop ? Number(d.order_count) : resolveMenuServing(d, pourBottle.test(m) ? "bottle" : pourGlass.test(m) ? "glass" : undefined)?.price ?? 0;
  const rows = pool.map(d=>({d,v:metric(d)})).filter(r=>r.v>0 && Number.isFinite(r.v)).sort((a,b)=>min?a.v-b.v:b.v-a.v);
  const first = rows[0];
  const top = m.match(/(?:top|топ|ტოპ)\s*([1-9]\d*)/iu);
  const picks = first
    ? (top && pop ? rows.slice(0,Number(top[1])) : rows.filter(r=>r.v===first.v)).map(r=>r.d)
    : pop ? pool.filter(d=>d.is_popular) : [];
  const t = (en:string,ru:string,ka:string)=>localText(l,en,ru,ka);
  if (!picks.length && pop) {
    // No accepted orders yet: say so honestly, then still give the guest a
    // useful start instead of a dead end (one main per section, mid-priced).
    const starters = popularityFallbackPicks(pool.length ? pool : dishes.filter(d => d.is_available !== false), type);
    if (starters.length) {
      return `${t("We don't have enough orders yet to name bestsellers. A good place to start", "Пока недостаточно заказов, чтобы назвать хиты продаж. Для начала советую", "ბესტსელერების დასასახელებლად ჯერ საკმარისი შეკვეთები არ გვაქვს. დასაწყისისთვის გირჩევთ")}: ${starters.map(d => `**${dishNameFromFields(d,l)}** (${formatGel(resolveMenuServing(d)?.price ?? Number(d.price) ?? 0)})`).join(", ")}.\nDISH_IDS: ${starters.map(d=>d.id).filter(Boolean).join(",") || "none"}`;
    }
  }
  if (!picks.length) return t("The menu does not list enough information to rank these items.", "В меню недостаточно данных для такого сравнения.", "მენიუში ამ შედარებისთვის საკმარისი ინფორმაცია არ არის.")+"\nDISH_IDS: none";
  const label = slow ? t("Longest listed preparation time","Самое долгое указанное время приготовления","მომზადების ყველაზე ხანგრძლივი მითითებული დრო") : pop ? first ? t("Highest recorded order count","Больше всего зарегистрированных заказов","ყველაზე მეტი დაფიქსირებული შეკვეთა") : t("Marked popular on the menu","Отмечено в меню как популярное","მენიუში პოპულარულად მონიშნული") : min ? t("Lowest listed price","Самая низкая указанная цена","ყველაზე დაბალი მითითებული ფასი") : t("Highest listed price","Самая высокая указанная цена","ყველაზე მაღალი მითითებული ფასი");
  const value = !first ? "" : slow ? ` (${first.v} ${t("minutes","мин","წუთი")})` : pop ? ` (${first.v})` : ` (${formatGel(first.v)})`;
  const shown = picks.slice(0,3);
  const ranking = top && pop && first;
  const title = ranking ? t("By recorded orders","По числу зарегистрированных заказов","დაფიქსირებული შეკვეთების მიხედვით") : `${label}${value}`;
  const listing = shown.map(d=>`${dishNameFromFields(d,l)}${ranking ? ` (${d.order_count})` : ""}`).join(", ");
  const reason = slow && /why|почему|რატომ/i.test(m)
    ? t(" The menu lists the time but does not explain why.", " В меню указано время, но не причина.", " მენიუში დრო მითითებულია, მიზეზი კი — არა.") : "";
  return `${title}: ${listing}.${reason}\nDISH_IDS: ${shown.map(d=>d.id).filter(Boolean).join(",") || "none"}`;
}
