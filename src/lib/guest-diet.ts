export type DietFilter = {
  blockedAllergens: string[];
  vegan: boolean;
  vegetarian: boolean;
};

const EMPTY: DietFilter = {
  blockedAllergens: [],
  vegan: false,
  vegetarian: false,
};

// Georgian has no \b: an allergen stem must start a word, or "კერძები" (dishes)
// reads as "რძე" (milk) and "კერძის" as "რძის" — that silently blocked dairy for
// every guest who wrote "კერძები".
const KA_WORD = "(?<![ა-ჰ])";
const ka = (stems: string) => `${KA_WORD}(?:${stems})`;

/** Mentioning an allergen is not avoiding it: "ნიგვზიანი რამე მირჩიე" wants nuts. */
const AVOID_CUE =
  /ალერგ|გარეშე|არ მინდა|არ ვჭამ|არ შემიძლია|არ მიყვარს|მავნებს|ულაქტოზო|უგლუტენო|უნიგვზო|ცელიაკ|allerg|intoleran|celiac|coeliac|[- ]free\b|without|\bno\s|avoid|can'?t (?:eat|have)|cannot (?:eat|have)|don'?t eat|аллерг|без\s|непереносим|не ем|нельзя/i;

const ALLERGEN_HINTS: Array<{ tag: string; word: RegExp; strong?: RegExp }> = [
  {
    tag: "nuts",
    word: new RegExp(`${ka("ნიგვზ|ნიგოზ|თხილ|კაკალ|არაქის|ფისტ")}|\\bnuts?\\b|walnut|hazelnut|almond|peanut|pistachio|орех|арахис|миндал`, "i"),
    strong: /nut allerg|nut[- ]free|უნიგვზო/i,
  },
  {
    tag: "gluten",
    word: new RegExp(`${ka("გლუტენ|ხორბალ|ფქვილ")}|gluten|wheat|глютен|пшениц`, "i"),
    strong: /celiac|coeliac|ცელიაკ|უგლუტენო|გლუტენ\S*\s+მაქვს|gluten[- ]free|без глютена/i,
  },
  {
    tag: "dairy",
    word: new RegExp(`${ka("რძ|ლაქტოზ|ყველ|მაწონ|ნაღებ|კარაქ")}|dairy|lactose|milk|cheese|лактоз|молок|молочн|сыр`, "i"),
    strong: /lactose intoleran|dairy[- ]free|ულაქტოზო|ლაქტოზ\S*\s+მაქვს|без лактозы/i,
  },
  {
    tag: "eggs",
    word: new RegExp(`${ka("კვერცხ")}|\\beggs?\\b|яйц`, "i"),
  },
  {
    tag: "fish",
    word: new RegExp(`${ka("თევზ")}|\\bfish\\b|рыб`, "i"),
  },
  {
    tag: "shellfish",
    word: new RegExp(`${ka("კრევეტ|მიდი|კალმარ|ზღვის პროდუქტ")}|shellfish|shrimp|prawn|mussel|моллюск|кревет|морепродукт`, "i"),
  },
];

export function emptyDietFilter(): DietFilter {
  return { ...EMPTY, blockedAllergens: [] };
}

export function inferDietFromText(text: string, current = emptyDietFilter()) {
  const next: DietFilter = {
    vegan: current.vegan,
    vegetarian: current.vegetarian,
    blockedAllergens: [...current.blockedAllergens],
  };
  const blob = text.trim();
  if (!blob) return next;

  const wantsVeganStrict =
    /vegan|ვეგან|веган|სამარხვ|მარხვ|fasting|постн|постан/i.test(blob);
  const wantsVegetarian =
    /vegetarian|ვეგეტარ|вегетариан/i.test(blob);
  // Chip "სამარხვო ან ვეგეტარიანული" is a UNION (dairy veg OK), not vegan-only.
  if (wantsVeganStrict && wantsVegetarian) {
    next.vegetarian = true;
    next.vegan = false;
  } else if (wantsVeganStrict) {
    next.vegan = true;
    next.vegetarian = true;
  } else if (wantsVegetarian) {
    next.vegetarian = true;
  }

  // "თხილზე ალერგია მაქვს, თევზი მინდა": the cue only covers its own clause.
  const clauses = blob.split(/[,.;!?\n]+|\s(?:მაგრამ|თუმცა|but|however|но|однако)\s/i);
  for (const hint of ALLERGEN_HINTS) {
    const hit =
      hint.strong?.test(blob) ||
      clauses.some((clause) => AVOID_CUE.test(clause) && hint.word.test(clause));
    if (hit && !next.blockedAllergens.includes(hint.tag)) {
      next.blockedAllergens.push(hint.tag);
    }
  }
  return next;
}

function dishBlob(dish: {
  name: string;
  description?: string | null;
  ingredients?: string[] | null;
  category?: string | null;
}) {
  return `${dish.name} ${dish.description ?? ""} ${(dish.ingredients ?? []).join(" ")} ${dish.category ?? ""}`.toLowerCase();
}

function allergenBlocked(blob: string, blocked: string[]) {
  if (blocked.includes("nuts") && /ნიგვზ|walnut|орех|ნიგოზ|hazelnut|pistachio/.test(blob)) {
    return true;
  }
  if (
    blocked.includes("gluten") &&
    /ხაჭაპურ|ხინკალ|პური|შოთი|khachapuri|khinkali|bread|gluten|мук|тесто/.test(blob)
  ) {
    return true;
  }
  if (
    blocked.includes("dairy") &&
    /ყველ|სულგუნ|(?<![ა-ჰ])რძ|ხაჭაპურ|matsoni|nadughi|elarji|dairy|cheese|sulguni|yogurt|cream|масло|сыр|молоч/.test(
      blob,
    )
  ) {
    return true;
  }
  return false;
}

function plantBasedBlocked(blob: string, diet: DietFilter) {
  if (
    (diet.vegan || diet.vegetarian) &&
    /მწვად|ხინკალ|ქაბაბ|სტეიკ|ჩაშუშულ|შქმერულ|ხარჩო|ჩაქაფულ|ოჯახურ|ჩანახ|ოსტრ|კუპატ|კუბდარ|chashushuli|shkmeruli|kharcho|chakapuli|ojakhuri|chanakhi|ostri|kupati|kubdari|მწვადი|mtsvadi|pork|beef|veal|lamb|chicken|turkey|meat|ხორც|საქონლ|ღორ|ხბო|ცხვრ|ქათამ|ქათმ|ინდაურ|სუკ|ბეკონ|ლორ|სოსის|ძეხვ|სალამ|პროშუტ|ფარშ|ბურგერ|ბასტურმ|sausage|salami|prosciutto|bacon|ham\b|burger|pepperoni|говяд|свин|баран|телят|куриц|курин|мяс|колбас|ветчин|бекон|салями|фарш|бургер/i.test(
      blob,
    )
  ) {
    return true;
  }
  if (
    diet.vegan &&
    /ყველ|სულგუნ|(?<![ა-ჰ])რძ|კვერცხ|ხაჭაპურ|ერბო|კარაქ|ნაღებ|ნაყინ|მაწონ|ნადუღ|ელარჯ|გებჟალი|თაფლ|dairy|cheese|egg|butter|cream|ice cream|honey|sulguni|matsoni|nadughi|elarji|йогурт|сыр|масло|сливк|яйц|морожен/.test(
      blob,
    )
  ) {
    return true;
  }
  return (
    (diet.vegetarian || diet.vegan) &&
    /თევზ|კალმახ|ორაგულ|კრევეტ|მიდი|კალმარ|ზღვის პროდუქტ|ტუნ|თინუს|სიბას|დორად|ანჩოუს|სარდინ|სკუმბრი|ქაშაყ|ხიზილალ|ზუთხ|ლოქო|რვაფეხ|ხამანწკ|fish|trout|salmon|shrimp|prawn|mussel|calamari|squid|octopus|oyster|seafood|tuna|sea ?bass|dorado|anchov|sardine|mackerel|herring|caviar|cod\b|рыб|форел|лосос|кревет|миди|кальмар|морепродукт|тунец|тунц|сибас|дорадо|анчоус|сардин|скумбри|сельд|икр|осьмин|устриц/i.test(
      blob,
    )
  );
}

export function dishDietLabels(dish: {
  name: string;
  description?: string | null;
  allergens?: string[] | null;
  ingredients?: string[] | null;
  category?: string | null;
}) {
  const blob = dishBlob(dish);
  const isDrink =
    /ღვინ|საფერავ|რქაწითელ|ქინძმარაულ|კოქტეილ|ჯინ|ლიმონათ|სასმელ|wine|cocktail|lemonade|drink|вино|коктейл|лимонад|напит/.test(
      blob,
    );
  const isFasting = !plantBasedBlocked(blob, {
    blockedAllergens: [],
    vegan: true,
    vegetarian: true,
  });
  const isVegetarian = !plantBasedBlocked(blob, {
    blockedAllergens: [],
    vegan: false,
    vegetarian: true,
  });
  const tags: string[] = [];
  if (!isDrink) {
    if (isFasting) {
      tags.push("fasting/vegan (სამარხვო / ვეგანური)");
      tags.push("vegetarian (ვეგეტარიანული)");
    } else if (isVegetarian) {
      tags.push("vegetarian (ვეგეტარიანული - შეიცავს რძის ნაწარმს/კვერცხს)");
    }
  }
  return tags;
}

export function dishMatchesDiet(
  dish: {
    name: string;
    description?: string | null;
    allergens?: string[] | null;
    ingredients?: string[] | null;
    category?: string | null;
  },
  diet: DietFilter,
) {
  const listed = (dish.allergens ?? []).map((item) => item.toLowerCase());
  if (diet.blockedAllergens.some((blocked) => listed.includes(blocked))) {
    return false;
  }
  const blob = dishBlob(dish);
  if (allergenBlocked(blob, diet.blockedAllergens)) return false;
  return !plantBasedBlocked(blob, diet);
}
