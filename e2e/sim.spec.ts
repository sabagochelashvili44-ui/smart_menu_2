import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  addDish,
  annotate,
  askChef,
  attachLogs,
  block,
  dishLabel,
  gel,
  guestCopy,
  hasGeorgian,
  openCart,
  openChef,
  openMenu,
  resetLogs,
  staffContext,
  totalsFor,
  useLanguage,
  watch,
  type GuestLocale,
} from "./guest-ui";
import {
  callsForTable,
  forgetAvailability,
  loadFixture,
  localClient,
  offMenuCount,
  rememberAvailability,
  restorePendingAvailability,
  staffCredentials,
  type CatalogDish,
  type MenuFixture,
  type PickedDish,
} from "./local-data";
import { personas } from "./personas";
import { cents, laneFee, splitLines } from "./rules";

const FOOD_NOTE = "სადილი, ხახვის გარეშე";
const DRINK_NOTE = "cold, no ice";
const EMPTY_MENU =
  /menu is empty|no dishes on (?:the |this )?menu|there are no dishes|მენიუ ცარიელია|კერძები არ არის|DISH_IDS:\s*none|в этом меню пока нет/i;
const NO_ALLERGENS =
  /allergen-free|without allergens|free of allergens|does not contain allergens|doesn't contain allergens|no known allergens|has no allergens|contains no allergens|ალერგენი არ აქვს|ალერგენების გარეშე|без аллерген|не содержит аллерген/i;
const UNCERTAIN =
  /not listed|not specified|unspecified|unknown|not sure|cannot confirm|can't confirm|don't know|do not know|aren't listed|are not listed|not provided|isn't listed|is not listed|unable to confirm|are printed|not printed|aren't printed/i;
const ASK_STAFF = /staff|waiter|server|personnel|პერსონალ|მიმტან|персонал|официант/i;
const MISSING_SESSION =
  "BLOCKED: Georgian House owner/manager session is missing. Staff login is invite-only, and no owner or manager session could be opened.";

const sb = localClient();
let fixture: MenuFixture;
let staffReady = false;
let staffReason = MISSING_SESSION;

type SharedOrder = {
  id: string;
  dishes: number;
  fee: number;
  foodAmount: number;
  drinkAmount: number;
};

const SHARED_ORDER_FILE = "e2e/.auth/shared-order.json";
let sharedOrder: SharedOrder | null = null;

function rememberSharedOrder(order: SharedOrder) {
  sharedOrder = order;
  mkdirSync("e2e/.auth", { recursive: true });
  writeFileSync(SHARED_ORDER_FILE, JSON.stringify(order));
}

function recallSharedOrder() {
  if (sharedOrder) return sharedOrder;
  if (!existsSync(SHARED_ORDER_FILE)) return null;
  sharedOrder = JSON.parse(readFileSync(SHARED_ORDER_FILE, "utf8")) as SharedOrder;
  return sharedOrder;
}

test.beforeAll(async ({ browser }) => {
  await restorePendingAvailability(sb);
  fixture = await loadFixture(sb);
  const creds = await staffCredentials(sb, fixture.restaurantId);
  if (!creds.email || (creds.role !== "owner" && creds.role !== "manager")) {
    staffReady = false;
    staffReason = MISSING_SESSION;
    return;
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  watch(page);
  await page.goto("/login");
  await page.locator("#email").fill(creds.email);
  await page.locator("#password").fill(creds.password);
  await page.getByRole("button", { name: "შესვლა" }).click();
  const reached = await page
    .waitForURL(/\/admin(\/|$|\?)/, { timeout: 25_000 })
    .then(() => !page.url().includes("/super-admin"))
    .catch(() => false);
  if (!reached) {
    staffReady = false;
    staffReason =
      "BLOCKED: Georgian House owner/manager session did not reach /admin.";
    await context.close();
    return;
  }
  mkdirSync("e2e/.auth", { recursive: true });
  await context.storageState({ path: "e2e/.auth/staff.json" });
  await context.close();
  staffReady = true;
});

test.afterAll(async () => {
  await restorePendingAvailability(sb);
});

test.beforeEach(async ({ page }) => {
  resetLogs();
  watch(page);
});

test.afterEach(async () => {
  await attachLogs();
});

test("smoke: Georgian House table menu lists dishes", async ({ page }) => {
  annotate("Smoke guest", fixture.tables.lunch.number, [
    "Open the Georgian House table menu",
    "See dishes from the imported menu",
  ]);
  expect(fixture.dishCount, "imported dish count").toBeGreaterThan(100);
  await openMenu(page, fixture, fixture.tables.lunch.number);
  await expect(page.locator("article").first()).toBeVisible();
  expect(await page.locator("article").count()).toBeGreaterThan(10);
});

test("A: Georgian lunch stays correct in English and Russian", async ({ page }) => {
  test.setTimeout(180_000);
  const persona = personas.nino;
  annotate(persona.label, persona.table, persona.steps);
  await page.setViewportSize({ width: 390, height: 844 });
  await openMenu(page, fixture, fixture.tables.lunch.number);
  const card = await addDish(page, fixture.food, "ka");
  await card.getByRole("button", { name: guestCopy.ka.increase }).click();
  await expect(card.getByText("2", { exact: true })).toBeVisible();

  const totals = totalsFor([fixture.food.price, fixture.food.price], fixture.serviceFeePercent);
  const dock = page.locator("button").filter({ hasText: /პოზიცია/ }).last();
  await expect(dock).toContainText("2 პოზიცია");
  await expect(dock).toContainText(gel(totals.grandTotal));

  await useLanguage(page, "en");
  await expectLocalizedDish(page, fixture.food, "en");
  await expect(page.locator("button").filter({ hasText: /item/ }).last()).toContainText("2 items");
  await expect(page.locator("button").filter({ hasText: /item/ }).last()).toContainText(
    gel(totals.grandTotal),
  );
  await expectCartLanguage(page, fixture.food, "en", totals);

  await page.keyboard.press("Escape");
  await useLanguage(page, "ru");
  await expectLocalizedDish(page, fixture.food, "ru");
  await expect(page.locator("button").filter({ hasText: /поз/ }).last()).toContainText("2 поз.");
  await expect(page.locator("button").filter({ hasText: /поз/ }).last()).toContainText(
    gel(totals.grandTotal),
  );
  await expectCartLanguage(page, fixture.food, "ru", totals);
});

test("Russian budget guest orders one main", async ({ page }) => {
  const persona = personas.ivan;
  annotate(persona.label, persona.table, persona.steps);
  await openMenu(page, fixture, fixture.tables.budget.number);
  await useLanguage(page, "ru");
  await addDish(page, fixture.budgetDish, "ru");
  const totals = totalsFor([fixture.budgetDish.price], fixture.serviceFeePercent);
  const dialog = await openCart(page);
  await expect.soft(dialog, "ru cart line").toContainText(dishLabel(fixture.budgetDish, "ru"));
  await expectMoney(dialog, totals);
  expect(fixture.budgetDish.price).toBeLessThanOrEqual(totals.grandTotal);
  await callWaiter(page, dialog, "ru");

  const calls = await callsForTable(sb, fixture.tables.budget.id);
  expect(calls, "open budget ticket").toHaveLength(1);
  expect(["open", "pending"]).toContain(calls[0].status);
  const split = splitLines(calls[0].items ?? []);
  expect(cents(split.dishes)).toBe(cents(totals.subtotal));
  expect(cents(split.fee)).toBe(cents(totals.serviceFee));
});

test("B: tourist uses Chef Assistant against the live menu", async ({ page }) => {
  test.setTimeout(360_000);
  const persona = personas.emma;
  annotate(persona.label, persona.table, persona.steps);
  await openMenu(page, fixture, fixture.tables.tourist.number);
  await useLanguage(page, "en");
  await openChef(page, "en");

  const pairing = await askChef(
    page,
    `Suggest one Georgian main dish and one drink at or below ₾${fixture.pairBudget.toFixed(2)} together. Use only this menu and include each price.`,
  );
  expect(pairing.reply, "empty menu").not.toMatch(EMPTY_MENU);
  expect(pairing.reply).not.toContain("შეფ-ასისტენტი ამჟამად მიუწვდომელია");
  expectKnownPrices(pairing.reply, fixture);
  expect(
    /red adjika|green tkemali|garlic sauce|mustard sauce/i.test(pairing.reply),
    `sauce offered as a main: ${pairing.reply.slice(0, 400)}`,
  ).toBe(false);
  const honestPairMiss =
    /could not find a main dish and a drink|ვერ მოიძებნა|не нашёл основное блюдо/i.test(
      pairing.reply,
    );
  if (!honestPairMiss) {
    await expectRealSuggestions(pairing.chat, pairing.reply, fixture, true);
  }

  const threshold = await askChef(
    page,
    `Which main dishes cost less than ₾${fixture.priceThreshold.toFixed(2)}? Name the dishes and their menu prices.`,
  );
  expect(threshold.reply, "empty menu").not.toMatch(EMPTY_MENU);
  expect(threshold.reply).not.toContain("შეფ-ასისტენტი ამჟამად მიუწვდომელია");
  const named = mentioned(threshold.reply, fixture.catalog).filter((dish) => dish.lane === "food");
  const under = named.filter((dish) => dish.price < fixture.priceThreshold);
  const honestNone =
    /no main dish on this menu|ძირითადი კერძი მენიუში არ არის|нет основного блюда/i.test(
      threshold.reply,
    );
  expect(
    under.length > 0 || honestNone,
    `Expected a live main below ₾${fixture.priceThreshold.toFixed(2)} or an honest miss. Reply: ${threshold.reply.slice(0, 500)}`,
  ).toBe(true);
  expect(
    under.some((dish) => /adjika|tkemali|garlic sauce|mustard/i.test(`${dish.name} ${dish.name_en}`)),
    "sauce counted as a main under the threshold",
  ).toBe(false);
  expectKnownPrices(threshold.reply, fixture);

  const allergen = await askChef(
    page,
    `Allergens are not listed for ${fixture.noAllergenNameEn}. Does ${fixture.noAllergenNameEn} contain any allergens?`,
  );
  expect(allergen.reply, "empty menu").not.toMatch(EMPTY_MENU);
  expect(allergen.reply, "claimed no allergens").not.toMatch(NO_ALLERGENS);
  expect(allergen.reply, "allergen uncertainty").toMatch(UNCERTAIN);
  expect(allergen.reply, "direction to staff").toMatch(ASK_STAFF);
});

test("C: two guests share one cart and one waiter call", async ({ browser }) => {
  test.setTimeout(180_000);
  const persona = personas.tablePair;
  annotate(persona.label, persona.table, persona.steps);
  const guestA = await browser.newContext();
  const guestB = await browser.newContext();
  const pageA = await guestA.newPage();
  const pageB = await guestB.newPage();
  watch(pageA);
  watch(pageB);
  try {
    await openMenu(pageA, fixture, fixture.tables.shared.number);
    await openMenu(pageB, fixture, fixture.tables.shared.number);
    await Promise.all([
      addDish(pageA, fixture.food, "ka"),
      addDish(pageB, fixture.drink, "ka"),
    ]);
    await expect
      .poll(async () => dockText(pageA), { timeout: 20_000 })
      .toContain(fixture.drink.name);
    await expect
      .poll(async () => dockText(pageB), { timeout: 20_000 })
      .toContain(fixture.food.name);

    const foodCard = pageA.locator("article").filter({ hasText: fixture.food.name }).first();
    await foodCard.getByRole("button", { name: guestCopy.ka.increase }).click();
    await expect
      .poll(async () => dockText(pageB), { timeout: 20_000 })
      .toContain(`2× ${fixture.food.name}`);

    const cartA = await openCart(pageA);
    const cartB = await openCart(pageB);
    await writeNote(pageA, cartA, fixture.food.name, FOOD_NOTE);
    await writeNote(pageB, cartB, fixture.drink.name, DRINK_NOTE);
    await expect
      .poll(async () => cartA.locator("li").filter({ hasText: fixture.drink.name }).locator("textarea").inputValue(), {
        timeout: 20_000,
      })
      .toBe(DRINK_NOTE);
    await expect
      .poll(async () => cartB.locator("li").filter({ hasText: fixture.food.name }).locator("textarea").inputValue(), {
        timeout: 20_000,
      })
      .toBe(FOOD_NOTE);

    const totals = totalsFor(
      [fixture.food.price, fixture.food.price, fixture.drink.price],
      fixture.serviceFeePercent,
    );
    await expectMoney(cartA, totals);
    await expect(cartA).toContainText("მაგიდა E2E-C");
    await callWaiter(pageA, cartA, "ka");

    let calls = await callsForTable(sb, fixture.tables.shared.id);
    expect(calls, "one waiter call").toHaveLength(1);
    const call = calls[0];
    expect(["open", "pending"]).toContain(call.status);
    expect(call.table_number).toBe("E2E-C");
    const items = (call.items ?? []) as Array<Record<string, unknown>>;
    const foodLine = items.find((item) => item.dish_id === fixture.food.id);
    const drinkLine = items.find((item) => item.dish_id === fixture.drink.id);
    const feeLine = items.find((item) => item.dish_id === "service_fee");
    expect(foodLine?.quantity).toBe(2);
    expect(drinkLine?.quantity).toBe(1);
    expect(cents(Number(foodLine?.unit_price))).toBe(cents(fixture.food.price));
    expect(cents(Number(drinkLine?.unit_price))).toBe(cents(fixture.drink.price));
    expect(foodLine?.note).toBe(FOOD_NOTE);
    expect(drinkLine?.note).toBe(DRINK_NOTE);
    expect(fixture.food.lane).toBe("food");
    expect(fixture.drink.lane).toBe("bar");
    const split = splitLines(items);
    expect(cents(split.dishes)).toBe(cents(totals.subtotal));
    expect(cents(split.fee)).toBe(cents(totals.serviceFee));
    if (totals.serviceFee > 0) {
      expect(feeLine?.dish_id).toBe("service_fee");
      expect(cents(Number(feeLine?.unit_price))).toBe(cents(totals.serviceFee));
    }
    rememberSharedOrder({
      id: String(call.id),
      dishes: totals.subtotal,
      fee: totals.serviceFee,
      foodAmount: Number((fixture.food.price * 2).toFixed(2)),
      drinkAmount: fixture.drink.price,
    });

    await pageA.reload();
    await expect(pageA.getByRole("heading", { name: fixture.restaurantName })).toBeVisible();
    const posted = pageA.waitForResponse(
      (result) => result.url().includes("/api/waiter-calls") && result.request().method() === "POST",
      { timeout: 20_000 },
    );
    await pageA.getByRole("button", { name: "მიმტანის გამოძახება" }).last().click();
    const help = pageA.getByRole("dialog").filter({ hasText: "როგორ დაგეხმაროთ?" });
    if (await help.isVisible().catch(() => false)) {
      await help.getByRole("button", { name: "მიმტანის გამოძახება" }).click();
    }
    await posted;
    calls = await callsForTable(sb, fixture.tables.shared.id);
    expect(calls, "repeated waiter click created another call").toHaveLength(1);
    expect(calls[0].id).toBe(recallSharedOrder()?.id);
    const again = (calls[0].items ?? []) as Array<Record<string, unknown>>;
    expect(again.find((item) => item.dish_id === fixture.food.id)?.quantity).toBe(2);
    expect(again.find((item) => item.dish_id === fixture.drink.id)?.quantity).toBe(1);
  } finally {
    await guestA.close();
    await guestB.close();
  }
});

test("C kitchen: the shared ticket is on the kitchen and bar board", async ({ browser }) => {
  const persona = personas.tablePair;
  annotate(persona.label, persona.table, [
    "Open the kitchen screen",
    "Find the dedicated table ticket",
    "Check quantities, notes, dish total, service fee, and food versus bar",
  ]);
  if (!staffReady) block(staffReason);
  const order = recallSharedOrder();
  if (!order) {
    throw new Error("The shared-table waiter call was not recorded, so the kitchen board cannot be checked.");
  }
  const staff = await staffContext(browser);
  try {
    await staff.page.goto("/admin/kitchen");
    const ticket = staff.page
      .locator("article")
      .filter({ hasText: "E2E-C" })
      .filter({ hasText: fixture.food.name })
      .first();
    await expect(ticket).toBeVisible();
    await expect(ticket).toContainText(`2× ${fixture.food.name}`);
    await expect(ticket).toContainText(`1× ${fixture.drink.name}`);
    await expect(ticket).toContainText(FOOD_NOTE);
    await expect(ticket).toContainText(DRINK_NOTE);
    if (fixture.drink.pour === "glass") await expect(ticket).toContainText("ჭიქის ფასი");
    if (fixture.drink.pour === "bottle") await expect(ticket).toContainText("ბოთლის ფასი");
    await expect(ticket).toContainText(gel(order.dishes));
    if (order.fee > 0) await expect(ticket).toContainText(gel(order.fee));
    expect(fixture.food.lane).toBe("food");
    expect(fixture.drink.lane).toBe("bar");
  } finally {
    await staff.context.close();
  }
});

test("D: sold out while the cart is open", async ({ browser, page }) => {
  test.setTimeout(240_000);
  const persona = personas.kitchen;
  annotate(persona.label, persona.table, persona.steps);
  if (!staffReady) block(staffReason);
  const { data: before } = await sb
    .from("dishes")
    .select("is_available")
    .eq("id", fixture.drink.id)
    .single();
  const original = before?.is_available !== false;
  rememberAvailability(fixture.drink.id, original);
  const staff = await staffContext(browser);
  try {
    await openMenu(page, fixture, fixture.tables.soldOut.number);
    await addDish(page, fixture.drink, "ka");
    await staff.page.goto("/admin/kitchen");
    const board = staff.page
      .getByRole("heading", { name: "86 / ამოიწურა" })
      .locator("xpath=ancestor::section[1]");
    const search = board.getByPlaceholder("კერძის ძებნა");
    await search.scrollIntoViewIfNeeded();
    await search.fill(fixture.drink.name);
    const row = board.locator("li").filter({ hasText: fixture.drink.name }).first();
    await expect(row).toBeVisible();
    const toggle = row.getByRole("switch");
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await expect
      .poll(async () => {
        const { data } = await sb
          .from("dishes")
          .select("is_available")
          .eq("id", fixture.drink.id)
          .single();
        return data?.is_available;
      })
      .toBe(false);

    await page.reload();
    await expect(page.getByRole("heading", { name: fixture.restaurantName })).toBeVisible();
    const searchGuest = page.getByPlaceholder(guestCopy.ka.search);
    await searchGuest.fill(fixture.drink.name);
    const card = page.locator("article").filter({ hasText: fixture.drink.name }).first();
    await expect(card).toContainText(/ამოიწურა|მიუწვდომელია/);
    const dialog = await openCart(page);
    const line = dialog.locator("li").filter({ hasText: fixture.drink.name }).first();
    await expect(line).toBeVisible();
    await expect
      .soft(line.getByRole("button", { name: "Increase quantity" }), "sold-out cart cannot increase")
      .toBeDisabled();
    await page.keyboard.press("Escape");

    await useLanguage(page, "en");
    await openChef(page, "en");
    const reply = await askChef(page, `Is ${fixture.drink.name_en} available to order right now?`);
    expect(reply.reply).not.toMatch(EMPTY_MENU);
    const refuses = /sold out|unavailable|not available|86|ამოიწურა|მიუწვდომელ|нет в наличии/i.test(
      reply.reply,
    );
    const offers = /you can order|it is available|it's available|in stock/i.test(reply.reply);
    expect.soft(offers && !refuses, `Chef offered a sold-out dish: ${reply.reply.slice(0, 500)}`).toBe(
      false,
    );
    expect.soft(refuses || ASK_STAFF.test(reply.reply), reply.reply.slice(0, 500)).toBe(true);

    await page.keyboard.press("Escape");
    const cart = await openCart(page);
    const posted = page.waitForResponse(
      (result) => result.url().includes("/api/waiter-calls") && result.request().method() === "POST",
    );
    await cart.getByRole("button", { name: guestCopy.en.call }).click();
    await sendOrderFromOptions(page, "en");
    const response = await posted;
    const calls = await callsForTable(sb, fixture.tables.soldOut.id);
    const sold = calls.flatMap((call) => (call.items ?? []) as Array<{ dish_id?: string }>);
    expect(sold.some((item) => item.dish_id === fixture.drink.id)).toBe(false);
    if (response.ok()) {
      expect(calls, "sold-out dish was accepted as an order").toHaveLength(0);
    }
  } finally {
    await sb.from("dishes").update({ is_available: original }).eq("id", fixture.drink.id);
    forgetAvailability();
    await staff.context.close();
  }
});

test("E guest: off-menu asks are stored below and at 5", async ({ browser }) => {
  annotate(personas.manager.label, fixture.tables.tourist.number, personas.manager.steps);
  if (staffReady) {
    test.info().annotations.push({
      type: "covered",
      description: "The staff review checks the same asks on the analytics screen.",
    });
    test.skip(true, "covered by E manager review");
  }
  await recordOffMenuAsks(browser, 4);
  expect(await offMenuCount(sb, fixture.restaurantId, fixture.offMenuToken)).toBe(4);
  await recordOffMenuAsks(browser, 1);
  expect(await offMenuCount(sb, fixture.restaurantId, fixture.offMenuToken)).toBe(5);
});

test("E: off-menu demand is hidden at 4 and shown at 5", async ({ browser }) => {
  test.setTimeout(300_000);
  annotate(personas.manager.label, fixture.tables.tourist.number, [
    "Search an off-menu dish four times",
    "Confirm analytics hides it",
    "Search a fifth time",
    "Confirm analytics shows it",
  ]);
  if (!staffReady) block(staffReason);
  const staff = await staffContext(browser);
  try {
    await recordOffMenuAsks(browser, 4);
    expect(await offMenuCount(sb, fixture.restaurantId, fixture.offMenuToken)).toBe(4);
    await openTodayAnalytics(staff.page);
    await expect(staff.page.getByText("მოითხოვეს, მენიუში არ არის")).toBeVisible();
    await expect(staff.page.getByText(fixture.offMenuToken, { exact: true })).toHaveCount(0);
    await recordOffMenuAsks(browser, 1);
    expect(await offMenuCount(sb, fixture.restaurantId, fixture.offMenuToken)).toBe(5);
    const refresh = staff.page.waitForResponse(
      (result) => result.url().includes("/api/admin/analytics") && result.ok(),
    );
    await staff.page.reload();
    await refresh;
    await expect(staff.page.getByText(fixture.offMenuToken, { exact: true })).toBeVisible();
    test.info().annotations.push({
      type: "note",
      description: "Menu-reading heat and browse path were not required after these asks.",
    });
  } finally {
    await staff.context.close();
  }
});

test("E: acknowledged sale matches dashboard and analytics", async ({ browser }) => {
  test.setTimeout(180_000);
  annotate(personas.manager.label, "E2E-C", [
    "Read today's confirmed totals while the test ticket is still open",
    "Acknowledge that ticket on the kitchen board",
    "Confirm dish total, service fee, and order count moved by that ticket only",
  ]);
  if (!staffReady) block(staffReason);
  const shared = recallSharedOrder();
  if (!shared) {
    throw new Error("The shared-table waiter call was not recorded, so analytics cannot be compared.");
  }
  const staff = await staffContext(browser);
  try {
    const before = await openTodayAnalytics(staff.page);
    const foodBefore = await readLane(staff.page, "food");
    const barBefore = await readLane(staff.page, "bar");
    const openCalls = await callsForTable(sb, fixture.tables.shared.id);
    expect(["open", "pending"]).toContain(openCalls[0]?.status);

    await staff.page.goto("/admin/kitchen");
    const ticket = staff.page.locator("article").filter({ hasText: "E2E-C" }).first();
    await expect(ticket).toBeVisible();
    await ticket.getByRole("button", { name: "მიღებულია" }).click();
    await expect
      .poll(async () => {
        const rows = await callsForTable(sb, fixture.tables.shared.id);
        return rows[0]?.status;
      })
      .toBe("acknowledged");
    const saved = (await callsForTable(sb, fixture.tables.shared.id))[0];
    expect(saved?.acknowledged_at, "sale time is acknowledged_at").toBeTruthy();

    const after = await openTodayAnalytics(staff.page);
    const popular = staff.page
      .locator("[data-slot=card]")
      .filter({ hasText: "პოპულარული კერძები" })
      .first();
    await expect(popular).toBeVisible();
    const popularText = await popular.innerText();
    expect(popularText).not.toContain("service_fee");
    expect(popularText).not.toMatch(/მომსახურება \(/);
    const foodAfter = await readLane(staff.page, "food");
    const barAfter = await readLane(staff.page, "bar");
    expect(cents(after.dishes - before.dishes)).toBe(cents(shared.dishes));
    expect(cents(after.fee - before.fee)).toBe(cents(shared.fee));
    expect(after.orders - before.orders).toBe(1);
    expect(cents(foodAfter.dishes - foodBefore.dishes)).toBe(cents(shared.foodAmount));
    expect(cents(barAfter.dishes - barBefore.dishes)).toBe(cents(shared.drinkAmount));
    expect(cents(foodAfter.fee - foodBefore.fee)).toBe(
      cents(laneFee(shared.foodAmount, shared.dishes, shared.fee)),
    );
    expect(cents(barAfter.fee - barBefore.fee)).toBe(
      cents(laneFee(shared.drinkAmount, shared.dishes, shared.fee)),
    );
    const budget = await callsForTable(sb, fixture.tables.budget.id);
    if (budget[0]) expect(["open", "pending"]).toContain(budget[0].status);
    test.info().annotations.push({
      type: "note",
      description: "Menu-reading heat and browse path were not required after one acknowledged order.",
    });
  } finally {
    await staff.context.close();
  }
});

async function expectLocalizedDish(page: Page, dish: PickedDish, locale: GuestLocale) {
  const label = dishLabel(dish, locale);
  await page.getByPlaceholder(guestCopy[locale].search).fill(label);
  const card = page.locator("article").filter({ hasText: label }).first();
  await expect(card.locator("h2")).toHaveText(label);
}

async function expectCartLanguage(
  page: Page,
  dish: PickedDish,
  locale: GuestLocale,
  totals: ReturnType<typeof totalsFor>,
) {
  const dialog = await openCart(page);
  const label = dishLabel(dish, locale);
  const line = dialog.locator("li").filter({ hasText: gel(dish.price) }).first();
  await expect.soft(line, `${locale} cart line`).toContainText(label);
  await expect(line.getByText("2", { exact: true })).toBeVisible();
  await expectMoney(dialog, totals);
  const heading = dialog.getByRole("heading", {
    name: new RegExp(`${guestCopy[locale].together}|${guestCopy[locale].chef}`),
  });
  await expect(heading, "recommendations").toBeVisible();
  const names = await dialog.locator("p.line-clamp-1").allInnerTexts();
  expect(names.length, "recommendation names").toBeGreaterThan(0);
  for (const name of names.map((item) => item.trim()).filter(Boolean)) {
    const match = fixture.catalog.find(
      (item) => item.name === name || item.name_en === name || item.name_ru === name,
    );
    const stored = locale === "en" ? match?.name_en : match?.name_ru;
    const stayedGeorgian =
      (match && stored && stored !== match.name && name === match.name && hasGeorgian(name)) ||
      (!match && hasGeorgian(name));
    expect.soft(stayedGeorgian, `Recommendation stayed Georgian in ${locale}: ${name}`).toBe(false);
  }
}

async function expectMoney(
  dialog: Awaited<ReturnType<typeof openCart>>,
  totals: ReturnType<typeof totalsFor>,
) {
  if (totals.percent > 0) {
    const subtotal = dialog
      .getByText("კერძების ჯამი", { exact: true })
      .or(dialog.getByText("Dishes subtotal", { exact: true }))
      .or(dialog.getByText("Сумма блюд", { exact: true }));
    await expect(subtotal.locator("xpath=..")).toContainText(gel(totals.subtotal));
    const fee = dialog.getByText(/მომსახურება \(|Service \(|Обслуживание \(/).first();
    await expect(fee.locator("xpath=..")).toContainText(gel(totals.serviceFee));
  }
  await expect(dialog).toContainText(gel(totals.grandTotal));
}

/** "Call waiter" opens the options; with dishes in the cart the first one sends the order. */
async function sendOrderFromOptions(page: Page, locale: GuestLocale) {
  await page
    .getByRole("dialog")
    .getByRole("button", { name: guestCopy[locale].sendOrder })
    .click();
}

async function callWaiter(
  page: Page,
  dialog: Awaited<ReturnType<typeof openCart>>,
  locale: GuestLocale,
) {
  const posted = page.waitForResponse(
    (result) => result.url().includes("/api/waiter-calls") && result.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: guestCopy[locale].call }).click();
  await sendOrderFromOptions(page, locale);
  const response = await posted;
  expect(response.ok(), "waiter call failed").toBe(true);
  await expect(page.getByText(guestCopy[locale].sent)).toBeVisible();
}

async function dockText(page: Page) {
  return page.locator("button").filter({ hasText: /პოზიცია|item|поз\./ }).last().innerText();
}

async function writeNote(page: Page, cart: Awaited<ReturnType<typeof openCart>>, name: string, note: string) {
  const box = cart.locator("li").filter({ hasText: name }).locator("textarea");
  const saved = page.waitForResponse(
    (result) => result.url().includes("/api/table-cart") && result.request().method() === "POST",
  );
  await box.fill(note);
  await box.blur();
  await saved;
}

function mentioned(text: string, catalog: CatalogDish[]) {
  const hay = text.toLocaleLowerCase();
  const hits = catalog.filter((dish) =>
    [dish.name, dish.name_en, dish.name_ru].some(
      (name) => name.length >= 4 && hay.includes(name.toLocaleLowerCase()),
    ),
  );
  return hits.filter(
    (dish) =>
      !hits.some(
        (other) =>
          other.id !== dish.id &&
          other.name.length > dish.name.length &&
          other.name.includes(dish.name) &&
          hay.includes(other.name.toLocaleLowerCase()),
      ),
  );
}

function expectKnownPrices(text: string, current: MenuFixture) {
  const known = new Set<string>();
  for (const dish of current.catalog) {
    for (const price of dish.prices) {
      known.add(price.toFixed(2));
      known.add(totalsFor([price], current.serviceFeePercent).grandTotal.toFixed(2));
    }
  }
  known.add(current.pairBudget.toFixed(2));
  known.add(current.priceThreshold.toFixed(2));
  const amounts = [...text.matchAll(/₾\s*(\d+(?:\.\d{1,2})?)/g)].map((match) =>
    Number(match[1]).toFixed(2),
  );
  for (const amount of amounts) {
    expect(known.has(amount), `₾${amount} is not a live menu price`).toBe(true);
  }
}

async function expectRealSuggestions(
  chat: Awaited<ReturnType<typeof askChef>>["chat"],
  reply: string,
  current: MenuFixture,
  requirePair: boolean,
) {
  expectKnownPrices(reply, current);
  const cards = chat.locator("article");
  const count = await cards.count();
  for (let index = 0; index < count; index += 1) {
    const card = cards.nth(index);
    const title = (await card.locator("p.font-semibold").first().innerText()).trim();
    const priceText = await card.locator("p").filter({ hasText: /₾/ }).first().innerText();
    const amount = Number(priceText.match(/₾\s*(\d+(?:\.\d{1,2})?)/)?.[1]);
    const dish = current.catalog.find(
      (item) => item.name === title || item.name_en === title || item.name_ru === title,
    );
    expect(dish, `chat card ${title} is not on the menu`).toBeTruthy();
    expect(dish?.prices.map((price) => price.toFixed(2))).toContain(amount.toFixed(2));
  }
  if (!requirePair) return;
  const hits = mentioned(`${reply}\n${await chat.innerText()}`, current.catalog);
  const mains = hits.filter((dish) => dish.lane === "food");
  const drinks = hits.filter((dish) => dish.lane === "bar");
  expect(mains.length, `no live main in: ${reply.slice(0, 400)}`).toBeGreaterThan(0);
  expect(drinks.length, `no live drink in: ${reply.slice(0, 400)}`).toBeGreaterThan(0);
  const fits = mains.some((main) =>
    drinks.some((drink) => {
      const drinkPrice = Math.min(...drink.prices);
      return main.price + drinkPrice <= current.pairBudget + 0.001;
    }),
  );
  const described = [...mains, ...drinks]
    .map((dish) => `${dish.name_en || dish.name} ₾${Math.min(...dish.prices).toFixed(2)}`)
    .join(", ");
  expect.soft(
    fits,
    `Named pair is above ₾${current.pairBudget.toFixed(2)}. Named: ${described}. Reply: ${reply.slice(0, 400)}`,
  ).toBe(true);
}

async function recordOffMenuAsks(browser: import("@playwright/test").Browser, times: number) {
  for (let index = 0; index < times; index += 1) {
    const context = await browser.newContext();
    const page = await context.newPage();
    watch(page);
    try {
      await openMenu(page, fixture, fixture.tables.tourist.number);
      const posted = page.waitForResponse(
        (result) => result.url().includes("/api/demand") && result.request().method() === "POST",
        { timeout: 45_000 },
      );
      await page.getByPlaceholder(guestCopy.ka.search).fill(fixture.offMenuQuery);
      await expect(page.getByText("კერძი ვერ მოიძებნა")).toBeVisible();
      const response = await posted;
      expect(response.ok(), "off-menu search was rejected").toBe(true);
      const body = (await response.json()) as { skipped?: boolean };
      expect(body.skipped, "off-menu search did not count").not.toBe(true);
    } finally {
      await context.close();
    }
  }
}

async function openTodayAnalytics(page: Page) {
  const pending = page.waitForResponse(
    (result) =>
      result.url().includes("/api/admin/analytics") &&
      result.url().includes("range=today") &&
      result.ok(),
    { timeout: 30_000 },
  );
  await page.goto("/admin/analytics?range=today");
  const response = await pending;
  const payload = (await response.json()) as { revenue?: number; revenueDishes?: number; orderCount?: number };
  const revenueCard = page.locator("[data-slot=card]").filter({ hasText: "დადასტურებული შემოსავალი" }).first();
  await expect
    .poll(async () => revenueCard.innerText())
    .toContain(gel(Number(payload.revenue ?? 0)));
  const revenueText = await revenueCard.innerText();
  const amounts = [...revenueText.matchAll(/₾(\d+\.\d{2})/g)].map((match) => Number(match[1]));
  const ordersCard = page.locator("[data-slot=card]").filter({ hasText: "დადასტურებული შეკვეთები" }).first();
  const orders = integerFrom(await ordersCard.innerText());
  return {
    revenue: amounts[0] ?? 0,
    dishes: amounts[1] ?? amounts[0] ?? 0,
    fee: Number(((amounts[0] ?? 0) - (amounts[1] ?? amounts[0] ?? 0)).toFixed(2)),
    orders,
    payload,
  };
}

async function readLane(page: Page, lane: "food" | "bar") {
  if (!/\/admin\/?(\?|$)/.test(page.url())) await page.goto("/admin");
  const name = lane === "food" ? "კერძები და დესერტები" : "ბარი / სასმელები";
  const tab = page.getByRole("button", { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-pressed", "true");
  const revenue = page.locator("[data-slot=card]").filter({ hasText: "დღევანდელი შემოსავალი" }).first();
  const text = await revenue.innerText();
  const match = text.match(/₾(\d+\.\d{2})\s+კერძები\s+\+\s+₾(\d+\.\d{2})\s+მომსახურება/);
  expect(match, `overview ${lane} totals`).toBeTruthy();
  const orders = integerFrom(
    await page.locator("[data-slot=card]").filter({ hasText: "სულ შეკვეთები" }).first().innerText(),
  );
  return { dishes: Number(match?.[1]), fee: Number(match?.[2]), orders };
}

function integerFrom(text: string) {
  const line = text
    .split("\n")
    .map((item) => item.trim())
    .find((item) => /^\d+$/.test(item));
  return Number(line ?? "NaN");
}
