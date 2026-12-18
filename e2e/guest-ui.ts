import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import type { MenuFixture, PickedDish } from "./local-data";
import { cartTotals } from "./rules";

const COPY = {
  ka: {
    search: "მოძებნეთ კერძი, ინგრედიენტი...",
    add: "კალათაში დამატება",
    glass: "ჭიქა",
    bottle: "ბოთლი",
    increase: "რაოდენობის გაზრდა",
    cart: "თქვენი არჩევანი",
    items: "პოზიცია",
    subtotal: "კერძების ჯამი",
    note: "სპეციალური მოთხოვნა",
    call: "მიმტანის გამოძახება",
    sendOrder: "შეკვეთის გაგზავნა მიმტანთან",
    sent: "მოთხოვნა გაგზავნილია!",
    together: "ხშირად უკვეთავენ ერთად",
    chef: "შეფ-მზარეულის რჩევა",
    assistant: "შეფ-ასისტენტი",
  },
  en: {
    search: "Search a dish, ingredient...",
    add: "Add to Cart",
    glass: "Glass",
    bottle: "Bottle",
    increase: "Increase quantity",
    cart: "Your selection",
    items: "item",
    subtotal: "Dishes subtotal",
    note: "Special request",
    call: "Call waiter",
    sendOrder: "Send order to the waiter",
    sent: "Request sent!",
    together: "Frequently ordered together",
    chef: "Chef's tip",
    assistant: "Chef Assistant",
  },
  ru: {
    search: "Найти блюдо, ингредиент...",
    add: "В корзину",
    glass: "Бокал",
    bottle: "Бутылка",
    increase: "Увеличить количество",
    cart: "Ваш выбор",
    items: "поз",
    subtotal: "Сумма блюд",
    note: "Особое пожелание",
    call: "Позвать официанта",
    sendOrder: "Отправить заказ официанту",
    sent: "Запрос отправлен!",
    together: "Часто заказывают вместе",
    chef: "Совет шефа",
    assistant: "Шеф-помощник",
  },
} as const;

export type GuestLocale = keyof typeof COPY;

const logs: string[] = [];

export function redact(text: string) {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[jwt]")
    .replace(/password["']?\s*[:=]\s*\S+/gi, "password=[redacted]");
}

export function watch(page: Page) {
  page.on("console", (message) => {
    if (message.type() === "error") logs.push(redact(message.text()).slice(0, 500));
  });
  page.on("pageerror", (error) => {
    logs.push(redact(error.message).slice(0, 500));
  });
}

export function resetLogs() {
  logs.length = 0;
}

export async function attachLogs() {
  const info = test.info();
  if (info.status === info.expectedStatus) return;
  await info.attach("console-errors", {
    body: logs.join("\n") || "No console errors captured.",
    contentType: "text/plain",
  });
}

export function annotate(persona: string, table: string, steps: readonly string[]) {
  const info = test.info();
  info.annotations.push({ type: "persona", description: persona });
  info.annotations.push({ type: "table", description: table });
  info.annotations.push({ type: "steps", description: steps.join(" → ") });
}

export function block(reason: string): never {
  test.info().annotations.push({ type: "blocked", description: reason });
  test.skip(true, reason);
  throw new Error(reason);
}

export function gel(amount: number) {
  return `₾${Number(amount).toFixed(2)}`;
}

export function menuUrl(fixture: MenuFixture, tableNumber: string) {
  return `/menu/${fixture.slug}/table/${encodeURIComponent(tableNumber)}`;
}

export async function openMenu(page: Page, fixture: MenuFixture, tableNumber: string) {
  await page.goto(menuUrl(fixture, tableNumber));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const closed = page.getByRole("heading", { name: "ახლა დახურულია" });
  if (await closed.isVisible().catch(() => false)) {
    throw new Error(
      `Georgian House is showing the closed-menu screen on table ${tableNumber}, so guests cannot dine.`,
    );
  }
  await expect(page.getByRole("heading", { name: fixture.restaurantName })).toBeVisible();
  const notice = page.locator("#demo-showcase-title");
  if (await notice.count()) {
    await page.getByRole("button", { name: "Close" }).last().click();
  }
  await expect(page.getByPlaceholder(COPY.ka.search)).toBeVisible();
}

export async function useLanguage(page: Page, locale: GuestLocale) {
  await page.getByRole("button", { name: locale.toUpperCase(), exact: true }).click();
  await expect(page.getByPlaceholder(COPY[locale].search)).toBeVisible();
}

export function dishLabel(dish: PickedDish, locale: GuestLocale) {
  if (locale === "en") return dish.name_en || dish.name;
  if (locale === "ru") return dish.name_ru || dish.name;
  return dish.name;
}

export async function addDish(page: Page, dish: PickedDish, locale: GuestLocale) {
  const copy = COPY[locale];
  const label = dishLabel(dish, locale);
  const search = page.getByPlaceholder(copy.search);
  await search.fill(label);
  const card = page.locator("article").filter({ hasText: label }).first();
  await expect(card, `menu card for ${label}`).toBeVisible();
  if (dish.pour) {
    const word = dish.pour === "glass" ? copy.glass : copy.bottle;
    await card.getByRole("button", { name: new RegExp(word) }).first().click();
  } else {
    await card.getByRole("button", { name: copy.add }).click();
  }
  await expect(card.getByRole("button", { name: copy.increase })).toBeVisible();
  return card;
}

export async function openCart(page: Page) {
  await page
    .locator("button")
    .filter({ hasText: /პოზიცია|item|поз\./ })
    .last()
    .click();
  const dialog = page.getByRole("dialog").filter({
    hasText: /თქვენი არჩევანი|Your selection|Ваш выбор/,
  });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function expectMoneyRow(scope: Locator, label: string, amount: number) {
  const row = scope.getByText(label, { exact: true }).locator("xpath=..");
  await expect(row, label).toContainText(gel(amount));
}

export function totalsFor(prices: number[], percent: number) {
  const subtotal = Number(prices.reduce((sum, price) => sum + price, 0).toFixed(2));
  return cartTotals(subtotal, percent);
}

export async function askChef(page: Page, prompt: string) {
  const chat = page.getByRole("dialog").filter({
    has: page.getByPlaceholder(/Ask the chef|ჰკითხე შეფს|Спросите шефа/),
  });
  const box = chat.getByPlaceholder(/Ask the chef|ჰკითხე შეფს|Спросите шефа/);
  // One element per message: an assistant reply can hold several paragraphs
  // (e.g. the allergen note), so read the whole message, not the last <p>.
  const bubbles = chat.locator("[data-chat-text]");
  const before = await bubbles.count();
  await box.fill(prompt);
  const response = page.waitForResponse(
    (result) =>
      result.url().includes("/api/ai-waiter") && result.request().method() === "POST",
    { timeout: 120_000 },
  );
  await chat.getByRole("button", { name: /^(Send|გაგზავნა|Отправить)$/ }).click();
  const result = await response;
  expect(result.status(), "Chef Assistant request failed").toBeLessThan(500);
  let reply = "";
  await expect
    .poll(
      async () => {
        const texts = (await bubbles.allInnerTexts()).map((text) => text.trim());
        reply = texts[texts.length - 1] ?? "";
        return texts.length > before && reply.length > 0 && reply !== prompt;
      },
      { timeout: 45_000 },
    )
    .toBe(true);
  return { reply, chat };
}

export async function openChef(page: Page, locale: GuestLocale) {
  await page.getByRole("button", { name: COPY[locale].assistant }).last().click();
  await expect(page.getByPlaceholder(/Ask the chef|ჰკითხე შეფს|Спросите шефа/)).toBeVisible();
}

export async function staffContext(browser: Browser) {
  const context = await browser.newContext({ storageState: "e2e/.auth/staff.json" });
  const page = await context.newPage();
  watch(page);
  return { context, page };
}

export function hasGeorgian(text: string) {
  return /[\u10A0-\u10FF]/.test(text);
}

export const guestCopy = COPY;
