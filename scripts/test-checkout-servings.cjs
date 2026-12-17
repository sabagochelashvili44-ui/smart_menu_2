// Exercise the real checkout module with an in-memory catalog; no env/DB/network.
const assert = require("node:assert/strict");
const test = require("node:test");
const Module = require("node:module");
const fixture = require("../docs/audit/fixtures/georgian-house-menu.json");

test("shared add and ticket pricing ignore client amounts and reject missing pours", async () => {
  const wine = fixture.dishes.find(d => d.name_en === "Kindzmarauli");
  const drink = fixture.dishes.find(d => d.name_en === "Old Fashioned");
  const client = {
    from(table) {
      assert.ok(["dishes", "restaurants"].includes(table));
      return {
        select() { return this; },
        eq(column, id) { assert.ok(["restaurant_id", "id"].includes(column)); assert.equal(id, fixture.restaurantId); return this; },
        in(column, ids) {
          assert.equal(column, "id");
          return { data: [wine, drink].filter(d => ids.includes(d.id)), error: null };
        },
        maybeSingle() { return { data: { service_fee_percent: 10 } }; },
      };
    },
  };
  const original = Module._load;
  let checkout;
  try {
    Module._load = function(request, ...args) {
      if (request === "server-only") return {};
      if (request === "@/lib/supabaseAdmin") return { createSupabaseAdminClient: () => client };
      return original.call(this, request, ...args);
    };
    checkout = require("../src/lib/price-waiter-call-items.ts");
  } finally { Module._load = original; }
  assert.deepEqual(await checkout.priceTableCartAdd(fixture.restaurantId, wine.id, "bottle"),
    { name: wine.name, unit_price: 72, pour: "bottle" });
  assert.equal(await checkout.priceTableCartAdd(fixture.restaurantId, drink.id, "bottle"), null);
  const ticket = await checkout.priceWaiterCallItems(fixture.restaurantId, [
    { dish_id: wine.id, name: "untrusted", quantity: 1, unit_price: 0.01, pour: "bottle" },
    { dish_id: drink.id, name: "untrusted", quantity: 1, unit_price: 0, pour: "bottle" },
    { dish_id: drink.id, name: "legacy unlabelled", quantity: 1, unit_price: 0 },
  ]);
  assert.deepEqual(ticket.slice(0, 2).map(l => [l.name, l.unit_price, l.pour]),
    [[wine.name, 72, "bottle"], [drink.name, 25, "glass"]]);
  assert.equal(ticket.length, 3);
  assert.equal(ticket[2].unit_price, 9.7);
});
