const assert = require("node:assert/strict");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { RestaurantMenu } = require("../src/components/menu/restaurant-menu.tsx");
const { parseGuestMenuSnapshotDish } = require("../src/components/menu/use-live-guest-menu.ts");
const { dishes } = require("../docs/audit/fixtures/georgian-house-menu.json");

test("guest menu offers survive API polling and cache JSON decoding", () => {
  const names = ["Chicken Wings with Tkemali", "Old Fashioned", "Kindzmarauli"];
  const rows = names.map(name => ({
    ...dishes.find(d => d.name_en === name), image_url: null, category_id: "one",
  }));
  const render = items => {
    // tsx uses classic JSX for the repo's Next preserve setting outside Next.
    global.React = React;
    try {
      const markup = renderToStaticMarkup(React.createElement(RestaurantMenu, {
        restaurant: { id: "fixture", name: "test", logo: null }, table: null,
        categories: [{ id: "one", name: "one", order_index: 0 }], dishes: items,
      }));
      return [...markup.matchAll(/<article\b[\s\S]*?<\/article>/g)].map(m => m[0]);
    } finally { delete global.React; }
  };
  const before = render(rows);
  const after = render(JSON.parse(JSON.stringify(rows)).map(parseGuestMenuSnapshotDish));
  assert.equal(after.length, 3);
  for (const [i, amounts] of [[0, ["18.00"]], [1, ["25.00"]], [2, ["15.00", "72.00"]]]) {
    for (const cards of [before, after]) {
      assert.deepEqual([...new Set(cards[i].match(/₾[\d.]+/g))], amounts.map(a => `₾${a}`));
      assert.equal((cards[i].match(/<button\b/g) ?? []).length, amounts.length);
    }
  }
});
