import assert from "node:assert/strict";
import test from "node:test";
import { menuServings, normalizeDishPrices, resolveMenuServing } from "../src/lib/menu-lane";
import { parseTabularMenuFile } from "../src/lib/menu-import/parse-tabular";
import { stagedToCommitItem } from "../src/lib/menu-import/validate";
import { buildMenuContext } from "../src/lib/ai-assistant";
import { hashChefMenuCache } from "../src/lib/chef-menu-cache-hash";
import { applyCartMutation, markDraftsSent, type TableCartLine } from "../src/lib/table-cart-lines";
import { syncServiceFeeLine } from "../src/lib/service-fee";
import fixture from "../docs/audit/fixtures/georgian-house-menu.json";

test("positive base survives import independently; absent base stays zero", () => {
  const csv = "name,category,lane,price,glass_price,bottle_price\nღვინო,Bar,bar,18,12,52\nკისი,Bar,bar,0,0,72\nწყალი,Bar,bar,4,0,0";
  for (const prefix of ["", "\uFEFF"]) {
    const staged = parseTabularMenuFile(new TextEncoder().encode(prefix + csv).buffer, "menu.csv").items;
    assert.deepEqual(staged.map(d => d.name), ["ღვინო", "კისი", "წყალი"]);
    assert.ok(staged.every(d => !d.errors.length));
    const rows = staged.map(stagedToCommitItem).map(normalizeDishPrices);
    assert.deepEqual(rows, [
      { price: 18, glass_price: 12, bottle_price: 52 },
      { price: 0, glass_price: null, bottle_price: 72 },
      { price: 4, glass_price: null, bottle_price: null },
    ]);
    assert.deepEqual(rows.map(d => menuServings(JSON.parse(JSON.stringify(d)))), [
      [{ price: 18 }, { pour: "glass", price: 12 }, { pour: "bottle", price: 52 }],
      [{ pour: "bottle", price: 72 }], [{ price: 4 }],
    ]);
  }
});

test("legacy zero placeholders are not offers; unavailable serving is not a fallback", () => {
  const cocktail = fixture.dishes.find(d => d.name_en === "Old Fashioned")!;
  const food = fixture.dishes.find(d => d.name_en === "Chicken Wings with Tkemali")!;
  assert.deepEqual(menuServings(food), [{ price: 18 }]);
  assert.deepEqual(resolveMenuServing(cocktail), { pour: "glass", price: 25 });
  assert.equal(resolveMenuServing(cocktail, "bottle"), null);
  assert.equal(resolveMenuServing({ price: 0, bottle_price: 0, glass_price: -1 }), null);
  for (const d of fixture.dishes) assert.deepEqual(menuServings(d), menuServings(normalizeDishPrices(d)));
});

test("Flash index and detail cards quote the same two positive wine offers", () => {
  const wine = fixture.dishes.find(d => d.name_en === "Kindzmarauli")!;
  const mixed = { ...wine, price: 0 };
  const prompt = buildMenuContext([mixed], 10, "en", [mixed]);
  assert.equal(prompt.split("glass:₾15.00 | bottle:₾72.00").length, 3);
  assert.doesNotMatch(prompt, /₾0\.00/);
  const hash = (bottle_price: number | null) => hashChefMenuCache({
    restaurantName: "test", serviceFeePercent: 10, dishes: [{ ...mixed, bottle_price }],
  });
  assert.equal(hash(null), hash(0));
  assert.notEqual(hash(72), hash(73));
});

test("glass and bottle remain separate through draft, send and service fee", () => {
  const wine = fixture.dishes.find(d => d.name_en === "Kindzmarauli")!;
  let lines: TableCartLine[] = [];
  for (const pour of ["glass", "bottle", "glass"] as const) {
    const offer = resolveMenuServing(wine, pour)!;
    lines = applyCartMutation(lines, { op: "add", dish_id: wine.id, name: wine.name,
      unit_price: offer.price, pour }, () => String(lines.length));
  }
  assert.deepEqual(lines.map(l => [l.pour, l.quantity, l.unit_price]), [["glass", 2, 15], ["bottle", 1, 72]]);
  const sent = markDraftsSent(lines, [...lines].reverse(), 1);
  assert.ok(sent.every(l => l.status === "sent"));
  const ticket = syncServiceFeeLine(sent, 10, "Service");
  assert.equal(ticket.reduce((sum, l) => sum + l.quantity * l.unit_price, 0), 112.2);
});
