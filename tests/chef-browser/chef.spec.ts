import { expect, test, type Page, type Route } from "@playwright/test";
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fork } from "node:child_process";
import { once } from "node:events";
import { buildLocalChefFactReply } from "../../src/lib/chef-local-facts";
import snapshot from "../../docs/audit/cost-menu.json";

const origin = "http://127.0.0.1:19876";
const path = "/menu/georgian-house/table/AUDIT";
const prompt = "Tell me about the menu.";
const retry = "Can you help me now?";
const okText = "Audit fixture: the chef is back.";
const unavailable = "The Chef Assistant is unavailable right now. Please try again.";
const rateNotice = "Too many requests. Try again in 60 seconds.";
let js: string, css: string, icon: Buffer;
test.beforeAll(async () => {
  const stylesheet = resolve("src/app/globals.css");
  [js, css, icon] = await Promise.all([
    build({
      entryPoints: ["tests/chef-browser/menu-fixture.tsx"], bundle: true, minify: true,
      write: false, platform: "browser", define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    }).then(r => r.outputFiles[0].text),
    readFile(stylesheet, "utf8").then(text => postcss([tailwind()]).process(text, { from: stylesheet })).then(r => r.css),
    readFile("public/chef-icon.png"),
  ]);
});

type Payload = { messages: {role: string; content: string}[]; menuContext: {restaurantName: string; locale: string; tableId: string} };
async function open(page: Page, respond: (route: Route, count: number) => Promise<void>, beforeChef?: () => Promise<void>) {
  const calls: Payload[] = [];
  const crashes: string[] = [];
  page.on("pageerror", e => crashes.push(e.message));
  // Fail closed: no upstream HTTP, API server, real provider, database or WS.
  await page.context().routeWebSocket("**/*", socket => socket.close());
  await page.context().route("**/*", async r => {
    const url = new URL(r.request().url());
    if (url.origin !== origin) return r.abort();
    switch (url.pathname) {
      case path: return r.fulfill({ contentType: "text/html", body:
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>' });
      case "/fixture.js": return r.fulfill({ contentType: "application/javascript", body: js });
      case "/fixture.css": return r.fulfill({ contentType: "text/css", body: css });
      case "/chef-icon.png": return r.fulfill({ contentType: "image/png", body: icon });
      case "/api/ai-waiter":
        expect(r.request().method()).toBe("POST");
        calls.push(r.request().postDataJSON());
        return respond(r, calls.length);
      case "/api/table-cart": return r.fulfill({ json: { lines: [] } });
      case "/api/menu-translate": return r.fulfill({ json: { translations: {} } });
      default: return r.fulfill({ status: 404 }); // retain the initial menu snapshot
    }
  });
  await page.goto(origin + path);
  expect(crashes).toEqual([]);
  await expect(page.getByRole("heading", { name: "Georgian House" })).toBeVisible();
  expect(await page.locator("article").count()).toBeGreaterThan(10);
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await beforeChef?.();
  await page.getByRole("button", { name: /Chef Assistant$/ }).last().click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByPlaceholder(/Ask the chef/);
  const bubbles = dialog.locator("p.whitespace-pre-wrap");
  const send = dialog.getByRole("button", { name: "Send", exact: true });
  await expect(input).toBeVisible();
  await expect(bubbles.first()).toContainText("Welcome to Georgian House.");
  return { calls, crashes, input, bubbles, dialog, send,
    submit: async (text: string) => { await input.fill(text); await send.click(); } };
}

function success(r: Route) {
  return r.fulfill({ contentType: "text/event-stream", body: `data: ${JSON.stringify({result: okText})}\n\ndata: {"done":true}\n\n` });
}
const failures = {
  "timeout": (r: Route) => r.abort("timedout"),
  "provider HTTP 503": (r: Route) => r.fulfill({ status: 503, json: { error: "MOCK provider unavailable" } }),
  "provider midstream error": (r: Route) => r.fulfill({ contentType: "text/event-stream", body: 'data: {"text":"MOCK partial"}\n\ndata: {"error":"MOCK provider disconnected"}\n\n' }),
  "rate limit HTTP 429": (r: Route) => r.fulfill({ status: 429, headers: { "Retry-After": "60" }, json: { error: "Too many requests. Try again shortly." } }),
};

for (const [name, fail] of Object.entries(failures)) {
  if (name.startsWith("rate")) continue;
  test(`MOCK ${name} → manual recovery`, async ({ page }) => {
    const ui = await open(page, (r, n) => n === 1 ? fail(r) : success(r));
    const t = performance.now();
    await ui.submit(prompt);
    await expect(ui.bubbles.last()).toHaveText(unavailable);
    await expect(ui.dialog.getByRole("alert")).toHaveText(unavailable);
    expect(ui.calls).toHaveLength(1);
    const failMs = Math.round(performance.now() - t);
    const t2 = performance.now();
    await ui.submit(retry);
    await expect(ui.bubbles.last()).toHaveText(okText);
    await expect(ui.dialog.getByRole("alert")).toHaveCount(0);
    expect(ui.calls).toHaveLength(2);
    expect(ui.calls[0].menuContext).toMatchObject({ restaurantName: "Georgian House", tableId: "audit-table", locale: "en" });
    expect(ui.calls[1].messages).toEqual([{ role: "user", content: prompt }, { role: "user", content: retry }]);
    expect(ui.crashes).toEqual([]);
    console.log(JSON.stringify({name, failMs, recoveryMs: Math.round(performance.now() - t2), posts: ui.calls.length}));
  });
}

test("MOCK rate limit HTTP 429 → respect Retry-After without auto-resend", async ({ page }) => {
  await page.clock.install();
  const ui = await open(page, (r, n) => n === 1 ? failures["rate limit HTTP 429"](r) : success(r));
  await ui.submit(prompt);
  await expect(ui.bubbles.last()).toHaveText(rateNotice);
  await expect(ui.dialog.getByRole("alert")).toHaveText(rateNotice);
  expect(ui.calls).toHaveLength(1);
  await ui.input.fill(retry);
  await expect(ui.send).toBeDisabled();
  await page.clock.fastForward(59_000);
  await expect(ui.send).toBeDisabled();
  expect(ui.calls).toHaveLength(1);
  await page.clock.fastForward(1_000);
  await expect(ui.dialog.getByRole("alert")).toHaveText("You can try again now.");
  await ui.submit(retry);
  await expect(ui.bubbles.last()).toHaveText(okText);
  expect(ui.calls).toHaveLength(2);
  expect(ui.crashes).toEqual([]);
});

test("MOCK held request: pending, duplicate submits, cancel, no late overwrite", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let fulfilled = false;
  const ui = await open(page, async r => {
    await gate;
    if (fulfilled) return r.abort("failed");
    fulfilled = true;
    await success(r);
  });
  const t = performance.now();
  await ui.input.fill(prompt);
  await ui.input.press("Enter");
  await expect.poll(() => ui.calls.length).toBe(1);
  await expect(ui.dialog.getByText("Thinking…")).toBeVisible();
  await ui.input.fill(prompt);
  await ui.input.press("Enter");
  await ui.input.evaluate(el => el.closest("form")!.requestSubmit());
  await expect(ui.send).toBeDisabled();
  expect(ui.calls).toHaveLength(1);
  await expect(ui.bubbles.filter({ hasText: prompt })).toHaveCount(1);
  await ui.dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(ui.dialog.getByRole("alert")).toHaveText("Request cancelled.");
  await expect(ui.input).toHaveValue(prompt);
  await expect(ui.send).toBeEnabled();
  release();
  await page.waitForTimeout(50);
  await expect(ui.bubbles.filter({ hasText: okText })).toHaveCount(0);
  expect(ui.calls).toHaveLength(1);
  expect(ui.crashes).toEqual([]);
  console.log(JSON.stringify({name:"held/cancel", observedMs: Math.round(performance.now() - t), posts:ui.calls.length}));
});

test("REAL local guest pairing on Georgian House snapshot; zero Chef requests", async ({ page }) => {
  const ui = await open(page, r => r.abort());
  const t = performance.now();
  await ui.submit("What pairs with Duck Breast with Cherry Sauce?");
  await expect(ui.bubbles.last()).toHaveText("Duck Breast with Cherry Sauce pairs especially well with Qvevri Rkatsiteli and Grilled Vegetables.");
  await expect(ui.dialog.locator("article").getByText("Qvevri Rkatsiteli", { exact: true })).toBeVisible();
  await expect(ui.dialog.locator("article").getByText("Grilled Vegetables", { exact: true })).toBeVisible();
  expect(ui.calls).toHaveLength(0);
  expect(ui.crashes).toEqual([]);
  console.log(JSON.stringify({name:"local pairing", observedMs:Math.round(performance.now() - t), posts:ui.calls.length}));
});

test("REAL local facts over MOCK transport: fee, missing allergens, follow-up", async ({ page }) => {
  const computeMs: number[] = [];
  const ui = await open(page, async route => {
    const body = route.request().postDataJSON() as Payload;
    const start = performance.now();
    // Same pure builder the handler calls; no handler, rate limiter, DB or SDK.
    const result = buildLocalChefFactReply({
      message: body.messages[body.messages.length - 1].content,
      locale: "en", dishes: snapshot.dishes, serviceFeePercent: snapshot.restaurant.service_fee_percent,
    });
    computeMs.push(Number((performance.now() - start).toFixed(2)));
    if (!result) return route.fulfill({ status: 422, json: {error: "No local fact"} });
    await route.fulfill({ contentType: "text/event-stream", body: `data: ${JSON.stringify({result, done:true})}\n\n` });
  });
  const turns = [
    ["How much is Duck Breast with Cherry Sauce?", "Duck Breast with Cherry Sauce is ₾42.00, or ₾46.20 including the 10% service fee."],
    ["What allergens are in Tarkhuna Lemonade?", "No allergens are printed for Tarkhuna Lemonade on our menu. Please also confirm with your waiter.\n\n⚠️ Please also double-check with your waiter regarding any severe allergies when placing your order."],
  ];
  for (const [question, answer] of turns) {
    const t = performance.now();
    await ui.submit(question);
    await expect(ui.bubbles.last()).toHaveText(answer);
    console.log(JSON.stringify({question, answer:await ui.bubbles.last().innerText(), observedMs:Math.round(performance.now()-t), localFunctionMs:computeMs.at(-1)}));
  }
  expect(ui.calls).toHaveLength(turns.length);
  expect(ui.calls[1].messages).toEqual([
    {role:"user", content:turns[0][0]}, {role:"assistant", content:turns[0][1]}, {role:"user", content:turns[1][0]},
  ]);
  expect(ui.crashes).toEqual([]);
});

test("Guest journey: Pork Ojakhuri wine, lower budget, Russian change", async ({ page }) => {
  const dish = "Chicken Wings with Tkemali";
  const main = "Pork Ojakhuri";
  const wine = "Saperavi Red Wine";
  const server = fork(resolve("scripts/guest-audit.cjs"), ["--browser-ipc"], {
    execArgv: ["--require","tsx/cjs"], stdio: ["ignore","ignore","ignore","ipc"],
  });
  const wires: {handlerMs:number; offlineMiss:boolean}[] = [];
  try {
    const ui = await open(page, async route => {
      const reply = once(server, "message", {signal:AbortSignal.timeout(10_000)});
      server.send(route.request().postDataJSON());
      const [result] = await reply;
      if (result.failure) throw Error(result.failure);
      wires.push({handlerMs:result.handlerMs, offlineMiss:result.offlineMiss});
      await route.fulfill({status:result.status,contentType:result.contentType,body:result.wire});
    }, async () => {
      await page.getByPlaceholder(/Search a dish/).fill(dish);
      const match = page.locator("main article").filter({hasText:dish});
      await expect(match).toHaveCount(1);
      await match.scrollIntoViewIfNeeded();
      await expect(match).toBeInViewport();
      await expect(match.getByText(dish,{exact:true})).toBeVisible();
      await expect(match.getByText(/Glass ₾0\.00|Bottle ₾0\.00/)).toHaveCount(0);
      await expect(match.getByText("₾18.00")).toBeVisible();
      console.log(JSON.stringify({menuCard:await match.innerText()}));
    });
    const turn = async (q:string, answer:string|RegExp, expectedPosts:number, cards:string[]) => {
      const t=performance.now(), start=ui.calls.length;
      const form=ui.dialog.locator("textarea");
      await form.fill(q);
      await form.press("Enter");
      if (typeof answer === "string") await expect(ui.bubbles.last()).toHaveText(answer);
      else await expect(ui.bubbles.last()).toHaveText(answer);
      const lastCards=ui.bubbles.last().locator("..").locator("article");
      await expect(lastCards).toHaveCount(cards.length);
      for (const name of cards) await expect(lastCards.getByText(name,{exact:true})).toBeVisible();
      expect(ui.calls.length-start).toBe(expectedPosts);
      console.log(JSON.stringify({q,answer:await ui.bubbles.last().innerText(), cards, browserMs:Math.round(performance.now()-t), posts:expectedPosts,
        route:expectedPosts?wires.at(-1):null}));
    };
    const price=`${dish} is ₾18.00, or ₾19.80 including the 10% service fee.`;
    await turn(`How much is ${dish}?`,price,1,[dish]);
    await turn("What wine goes with it?", new RegExp(`${dish} pairs especially well with ${wine}`),0,[wine]);
    await turn(`What wine goes with ${dish}?`, new RegExp(`${dish} pairs especially well with ${wine}`),0,[wine]);
    await turn(`How much is ${main}?`,`${main} is ₾24.00, or ₾26.40 including the 10% service fee.`,1,[main]);
    await turn("What wine goes with it?", new RegExp(`${main} pairs especially well with ${wine}`),0,[wine]);
    const mealQ = "One Georgian main and one drink together for 30 GEL or less, before service?";
    const mealStart = ui.calls.length;
    const mealT = performance.now();
    await ui.dialog.locator("textarea").fill(mealQ);
    await ui.dialog.locator("textarea").press("Enter");
    await expect(ui.bubbles.last()).toHaveText(
      /One main and one drink at or below ₾30\.00: Lobio in a Clay Pot at ₾15\.00 and (?:Tarkhuna Lemonade at ₾5\.50, together ₾20\.50|Still Water \(500 ml\) at ₾3\.00, together ₾18\.00)\./,
    );
    const mealCards = ui.bubbles.last().locator("..").locator("article");
    await expect(mealCards).toHaveCount(2);
    await expect(mealCards.getByText("Lobio in a Clay Pot", { exact: true })).toBeVisible();
    const mealText = await ui.bubbles.last().innerText();
    const drinkCard = mealText.includes("Tarkhuna")
      ? "Tarkhuna Lemonade"
      : "Still Water (500 ml)";
    await expect(mealCards.getByText(drinkCard, { exact: true })).toBeVisible();
    expect(ui.calls.length - mealStart).toBe(1);
    console.log(JSON.stringify({
      q: mealQ,
      answer: mealText,
      cards: ["Lobio in a Clay Pot", drinkCard],
      browserMs: Math.round(performance.now() - mealT),
      posts: 1,
      route: wires.at(-1),
    }));
    await page.keyboard.press("Escape");
    await page.getByRole("button",{name:"RU",exact:true}).click();
    await page.getByRole("button",{name:/Шеф-помощник$/}).last().click();
    await expect(ui.bubbles.filter({hasText:price})).toHaveCount(1);
    await turn("А если теперь всего 1 GEL на двоих?",
      /Не нашёл основное блюдо и напиток вместе на сумму до ₾1\.00/,1,[]);
    expect(ui.calls.at(-1)?.menuContext.locale).toBe("ru");
    expect(ui.calls.at(-1)?.messages.some(m=>m.content.includes("30 GEL or less"))).toBe(true);
    expect(wires.at(-1)?.offlineMiss).toBe(false);
    await turn("Основное блюдо и напиток вместе за 1 GEL?",
      "Не нашёл основное блюдо и напиток вместе на сумму до ₾1.00. Соусы, гарниры и десерты не считаются основным блюдом.",1,[]);
    expect(ui.crashes).toEqual([]);
  } finally { server.kill(); }
});
