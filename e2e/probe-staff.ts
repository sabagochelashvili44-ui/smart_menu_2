import { loadFixture, localClient, staffCredentials } from "./local-data";

const sb = localClient();
const fixture = await loadFixture(sb);
const creds = await staffCredentials(sb, fixture.restaurantId);
console.log(
  JSON.stringify({
    ok: Boolean(creds.email),
    role: creds.role || "none",
    table: fixture.tableNumber,
    food: fixture.food.name,
    drink: fixture.drink.name,
  }),
);
