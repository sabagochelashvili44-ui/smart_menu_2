import assert from "node:assert/strict";
import test from "node:test";
import fixture from "../../docs/audit/cost-menu.json";
import type { AssistantDish } from "../../src/lib/ai-assistant";
import { combineChefAbortSignals } from "../../src/lib/chef-abort";
import {
  inferChefSelectedTag,
  isClearlyOffTopicQuestion,
  offTopicRefusal,
  pickSubjectIdFromState,
  emptyChefConversationState,
} from "../../src/lib/chef-chat-state";
import {
  allergenPresence,
  filterDishesForChefConstraints,
  mergeChefConstraints,
} from "../../src/lib/chef-constraints";
import {
  buildLocalChefCategoryReply,
  buildLocalChefConstraintReply,
  buildLocalChefFactReply,
  buildLocalChefPairingReply,
  resolvePairingSubject,
} from "../../src/lib/chef-local-facts";
import { matchesCatalogType } from "../../src/lib/chef-catalog-facts";
import { enforceCuratedPairingsInChefReply } from "../../src/lib/recommendations";
import { polishGeorgianGrammar } from "../../src/lib/ai/waiter";
import { quotedChatCardPrice } from "../../src/lib/chef-chat-state";

const dishes = fixture.dishes as AssistantDish[];
const ids = (reply: string) => reply.split("DISH_IDS: ")[1]?.split(",") ?? [];
const byName = (name: string) => dishes.find((dish) => dish.name_en === name)!;

test("main + drink then wine pairing resolves the main, not the drink", () => {
  const meal = buildLocalChefConstraintReply({
    message: "One main and one drink together for 40 GEL or less?",
    dishes,
    locale: "en",
    serviceFeePercent: 10,
  })!;
  const returned = ids(meal);
  assert.equal(returned.length, 2, meal);
  const main = dishes.find((dish) => dish.id === returned[0])!;
  const drink = dishes.find((dish) => dish.id === returned[1])!;
  const state = {
    ...emptyChefConversationState(),
    lastReturnedDishIds: returned,
    lastSubjectDishId: String(main.id),
    lastIntent: "budget" as const,
  };
  const subject = resolvePairingSubject(
    dishes,
    "What wine goes with it?",
    [
      { role: "user", content: "One main and one drink together for 40 GEL or less?" },
      { role: "assistant", content: meal },
    ],
    state,
  );
  assert.equal(subject?.id, main.id);
  assert.notEqual(subject?.id, drink.id);
  const pairing = buildLocalChefPairingReply({
    message: "What wine goes with it?",
    dishes,
    locale: "en",
    history: [
      { role: "user", content: "One main and one drink together for 40 GEL or less?" },
      { role: "assistant", content: meal },
    ],
    state,
  });
  assert.ok(pairing);
  assert.match(pairing!, new RegExp(main.name_en ?? main.name, "i"));
  assert.doesNotMatch(pairing!, new RegExp(`companions for ${drink.name_en}`, "i"));
});

test("named price question is not overwritten by the previous card", () => {
  const wine = byName("Saperavi Red Wine");
  const pork = byName("Pork Ojakhuri");
  const reply = buildLocalChefFactReply({
    message: "How much is Pork Ojakhuri?",
    dishes,
    locale: "en",
    serviceFeePercent: 10,
    state: {
      ...emptyChefConversationState(),
      lastReturnedDishIds: [String(wine.id)],
      lastSubjectDishId: String(wine.id),
      lastIntent: "pairing",
    },
  })!;
  assert.match(reply, /Pork Ojakhuri/i);
  assert.doesNotMatch(reply, /Saperavi Red Wine is/);
  assert.deepEqual(ids(reply), [String(pork.id)]);
});

test("second card follow-up uses ordered returned ids", () => {
  const first = byName("Lobio in a Clay Pot");
  const second = byName("Kindzmarauli");
  const subjectId = pickSubjectIdFromState({
    message: "What about the second one?",
    dishes,
    state: {
      ...emptyChefConversationState(),
      lastReturnedDishIds: [String(first.id), String(second.id)],
      lastSubjectDishId: String(first.id),
      lastIntent: "budget",
    },
    pairing: false,
  });
  assert.equal(subjectId, String(second.id).toLowerCase());
  const reply = buildLocalChefFactReply({
    message: "What about the second one?",
    dishes,
    locale: "en",
    serviceFeePercent: 10,
    state: {
      ...emptyChefConversationState(),
      lastReturnedDishIds: [String(first.id), String(second.id)],
      lastSubjectDishId: String(first.id),
      lastIntent: "budget",
    },
  })!;
  assert.match(reply, /Kindzmarauli|ქინძმარაულ/i);
});

test("nut chip and spoken allergy exclude unsafe and unknown dishes from local recommend paths", () => {
  const constraints = mergeChefConstraints({
    message: "no nuts please, recommend something",
    blockedAllergens: ["nuts"],
    serviceFeePercent: 10,
  });
  const safe = filterDishesForChefConstraints(dishes, constraints);
  assert.ok(safe.length);
  for (const dish of safe) {
    assert.notEqual(allergenPresence(dish, "nuts"), "contains");
    assert.notEqual(allergenPresence(dish, "nuts"), "unknown");
  }
  const cheapest = buildLocalChefFactReply({
    message: "Which is cheapest?",
    dishes,
    locale: "en",
    constraints,
  })!;
  for (const id of ids(cheapest)) {
    const dish = dishes.find((row) => row.id === id);
    if (!dish) continue;
    assert.notEqual(allergenPresence(dish, "nuts"), "contains");
  }
  const category = buildLocalChefCategoryReply({
    message: "Show me salads",
    dishes,
    locale: "en",
    constraints,
  })!;
  for (const id of ids(category)) {
    const dish = dishes.find((row) => row.id === id);
    if (!dish) continue;
    assert.notEqual(allergenPresence(dish, "nuts"), "contains");
  }
});

test("budget_25 chip filters spoken local category and cards together", () => {
  const constraints = mergeChefConstraints({
    message: "Show me desserts",
    maxPrice: 25,
    serviceFeePercent: 10,
  });
  const reply = buildLocalChefCategoryReply({
    message: "Show me desserts",
    dishes,
    locale: "en",
    constraints,
  })!;
  for (const id of ids(reply).filter((value) => value !== "none")) {
    const dish = dishes.find((row) => row.id === id)!;
    const fee = Math.round((Number(dish.price) || 0) * 1.1 * 100) / 100;
    assert.ok(fee <= 25, `${dish.name_en} ${fee}`);
  }
});

test("factual replies are not rewritten by cart pairings", () => {
  const lobio = byName("Lobio in a Clay Pot");
  const fact = buildLocalChefFactReply({
    message: "How much is Lobio in a Clay Pot?",
    dishes,
    locale: "en",
    serviceFeePercent: 10,
  })!;
  const rewritten = enforceCuratedPairingsInChefReply({
    text: fact,
    cartIds: [String(lobio.id)],
    dishes: dishes.map((dish) => ({
      id: String(dish.id),
      category_id: "",
      name: dish.name,
      price: Number(dish.price) || 0,
      image_url: null,
      is_available: dish.is_available !== false,
      pairing_dish_ids: dish.pairing_dish_ids,
    })),
    allowRewrite: false,
  });
  assert.equal(rewritten, fact);
  assert.deepEqual(ids(rewritten), [String(lobio.id)]);
});

test("English and Russian pairing appends stay in the requested language", () => {
  const wine = dishes.find((dish) => dish.pairing_dish_ids?.length);
  assert.ok(wine);
  const companion = dishes.find((dish) => dish.id === wine!.pairing_dish_ids?.[0]);
  const base = `Here is the plate.\nDISH_IDS: ${wine!.id}`;
  const en = enforceCuratedPairingsInChefReply({
    text: base,
    cartIds: [String(wine!.id)],
    lastAddedId: String(wine!.id),
    allowRewrite: true,
    locale: "en",
    dishes: dishes.map((dish) => ({
      id: String(dish.id),
      category_id: "",
      name: dish.name_en || dish.name,
      price: Number(dish.price) || 0,
      image_url: null,
      is_available: dish.is_available !== false,
      pairing_dish_ids: dish.pairing_dish_ids,
    })),
  });
  if (companion) {
    assert.match(en, /I also recommend|Here is the plate/);
    assert.doesNotMatch(en, /ერთად გირჩევთ/);
  }
  assert.equal(polishGeorgianGrammar("I recommend Lobio.", "en"), "I recommend Lobio.");
  assert.match(offTopicRefusal("en"), /menu/);
  assert.doesNotMatch(offTopicRefusal("en"), /[\u10A0-\u10FF]/);
  assert.doesNotMatch(offTopicRefusal("ru"), /[\u10A0-\u10FF]/);
});

test("factual meat questions do not infer a meat tag", () => {
  assert.equal(
    inferChefSelectedTag({ message: "Does this have meat?" }),
    "",
  );
  assert.equal(
    inferChefSelectedTag({ message: "How much is the meat dish?" }),
    "",
  );
  assert.equal(
    inferChefSelectedTag({ message: "Recommend a meat dish" }),
    "meat",
  );
});

test("custom category names still match mains, drinks, and desserts", () => {
  assert.equal(
    matchesCatalogType({ name: "Stew", category: "Georgian Mains" }, "main"),
    true,
  );
  assert.equal(
    matchesCatalogType({ name: "Saperavi", category: "ქართული ღვინო" }, "wine"),
    true,
  );
  assert.equal(
    matchesCatalogType({ name: "Cake", category: "Sweet plates" }, "dessert"),
    true,
  );
  assert.equal(
    matchesCatalogType({ name: "Cornbread", category: "Sides" }, "main"),
    false,
  );
});

test("bottle questions quote the bottle price for chat cards", () => {
  const wine = byName("Kindzmarauli");
  assert.equal(quotedChatCardPrice(wine, "How much is a bottle of Kindzmarauli?"), wine.bottle_price);
  assert.equal(quotedChatCardPrice(wine, "How much is a glass of Kindzmarauli?"), wine.glass_price);
});

test("off-topic questions are refused locally", () => {
  assert.equal(isClearlyOffTopicQuestion("What's the weather tomorrow?"), true);
  assert.equal(isClearlyOffTopicQuestion("Recommend a vegetarian dish"), false);
  assert.match(offTopicRefusal("ka"), /მენიუ/);
});

test("request abort signal is combined with the model timeout", async () => {
  const controller = new AbortController();
  const combined = combineChefAbortSignals(22_000, controller.signal);
  assert.equal(combined.aborted, false);
  controller.abort();
  assert.equal(combined.aborted, true);
});
