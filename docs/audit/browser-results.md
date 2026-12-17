# Chef chat: Georgian House browser audit

2026-12-03 · Windows · Node 25.2.1 · Playwright 1.57.0 · bundled headless Chromium 143.0.7499.4 · 390 × 844 CSS pixels (desktop Chromium in a narrow viewport, not a physical phone).

**Result:** An English-speaking guest receives a Georgian-only generic error on every injected transport/provider/rate failure. A new message recovers after the mock service is healthy. A request held open for 120,000 ms of browser virtual time stays on `Thinking…`; there is no observed client deadline or cancel/retry control. The in-flight guard suppresses duplicate browser POSTs. These are browser findings, not measurements of Gemini or of a deployed Next server.

## What ran, and what did not

- **Existing baseline preflight, before running tests:** inspected `playwright.config.ts`, `e2e/global-setup.ts`, `e2e/global-teardown.ts`, `e2e/local-data.ts` and `e2e/sim.spec.ts`. Did **not** run `npm run test:e2e` (even `--grep smoke` uses the global hooks). Setup resets fixtures and can restore/write dish availability, create tables and delete carts/waiter calls; teardown cleans up. The service-role client's hostname-prefix check does not require loopback. Several simulation scenarios send real Chef requests. A localhost frontend is not evidence that the upstream database and provider are local. No baseline pass/fail is claimed.
- **Replacement baseline:** each isolated scenario mounts the actual `RestaurantMenu` and its actual Chef sheet, compiled from current application code with the app stylesheet. The initial dishes come from the already-saved 190-row Georgian House public-menu snapshot `docs/audit/cost-menu.json` (no refresh). Fixture restaurant/table IDs, category IDs, and missing images are synthetic. Each run verifies the restaurant heading, >10 dish articles, English toggle, Chef entry point and welcome before injecting any chat fault.
- **Network boundary:** Playwright fulfills the document, JS, CSS, local icon and mock responses in memory. All HTTP requests are intercepted; unmatched local paths get a 404 and non-loopback origins are aborted. WebSockets are closed and service workers blocked. No live server listens at the route; no `.env` loading, credentials, admin login, orders, DB writes, translation service, weather service or provider requests. Not an SSR, authentication, deployment, actual rate-window or provider-retry test. A count of intercepted browser requests is **not** a count of upstream generation attempts.
- Installed Next guide consulted: `node_modules/next/dist/docs/01-app/02-guides/testing/playwright.md`. The separate config under `tests/chef-browser/` has no global setup, teardown or web server.

## Repeat

From `C:\Users\user\Desktop\smart-ai-menu` with the locked dependencies and bundled Playwright Chromium installed:

```powershell
node ./node_modules/@playwright/test/cli.js test -c tests/chef-browser/playwright.config.ts
node ./node_modules/eslint/bin/eslint.js tests/chef-browser
```

During harness bring-up the same test command with `--max-failures=1` exposed two harness issues: esbuild needed an empty browser `process.env`, and the Chef button's accessible name includes the Georgian icon alt text as well as `Chef Assistant`. Both were corrected before measurements. Do not refresh the snapshot or start the application server for this suite.

## Reproduction and fault evidence

Guest-facing verdicts (independent of Playwright exit status):

- **BLOCKED — default shared-data simulation. PASS — isolated menu/English Chef entry baseline.**
- **FAIL — transport timeout in English:** localized message missing. **PASS — original guest message preserved and manual recovery works.**
- **FAIL — provider HTTP 503 in English:** localized message missing. **PASS — message preservation and manual recovery.**
- **FAIL — SSE provider error in English:** localized message missing. **PASS — partial response replaced, message preservation and manual recovery.**
- **FAIL — HTTP 429 in English:** no localized message or `Retry-After` guidance. **PASS — manual recovery once the mock accepts another request.**
- **FAIL — stalled stream:** no observed client deadline or cancel/retry control after two virtual minutes. **PASS — duplicate suppression while pending and successful completion after release.**
- **PASS — browser-local named duck pairing:** grounded answer and both matching cards.
- **PASS — local fact price and missing-allergen follow-up:** correct amounts, menu-data uncertainty and staff referral. **BLOCKED — live provider quality and server latency** by design.

Common steps: open intercepted `http://127.0.0.1:19876/menu/georgian-house/table/AUDIT`, select `EN`, click `Chef Assistant`. Initial bubble: “Welcome to Georgian House. I am your Chef Assistant — here to guide you through the menu, allergens, and a glass of qvevri wine.”

For each of the four injected failures, send **“Tell me about the menu.”** by clicking **Send**. Expected guest behavior: an English explanation, recoverability, and rate-specific retry guidance on 429. Actual final bubble **and** alert, verbatim each time:

> შეფ-ასისტენტი ამჟამად მიუწვდომელია. გთხოვთ სცადოთ ოდნავ მოგვიანებით.

Then send **“Can you help me now?”** in the same sheet. For that explicit second request only, fulfill a successful mock SSE result. Expected and actual final bubble: **“Audit fixture: the chef is back.”** Alert disappears. Exactly two UI POSTs per scenario (one per user action); the second sends the two user messages, not the welcome or prior error. No page crash. This establishes that resending works when the backend recovers, not that a real rate limit clears immediately.

- **MOCK network timeout:** Playwright aborts the POST with `timedout` (no HTTP status, immediate injection). This shows behavior *after* a transport timeout, not the time until a real socket times out.
- **MOCK provider HTTP failure:** HTTP 503 JSON `{"error":"MOCK provider unavailable"}`. This is a hypothetical upstream HTTP path, not a claim that the real handler returns 503.
- **MOCK SSE provider failure:** HTTP 200, two SSE frames, `{"text":"MOCK partial"}` then `{"error":"MOCK provider disconnected"}`. The final bubble is the generic error, not the partial. Frames supplied in one body; no claim about how long partial text is visible on a real stream.
- **MOCK rate limit:** HTTP 429, `Retry-After: 60`, JSON `{"error":"Too many requests. Try again shortly."}` (same status/body/header as `rateLimitPublicApi`). The browser shows neither the reason nor a countdown and permits immediate manual resend.
- **MOCK stalled request / duplicate submissions:** hold first POST unresolved, send initial prompt via Enter, refill the same nonempty prompt, press Enter again and submit the form programmatically while pending. Expected: one request and one user bubble, with a way out after a bounded wait. Actual: Send disabled; one POST and one bubble despite both extra submit paths. Advance the browser clock two minutes; still `Thinking…`. Release the mock gate; the success bubble appears and Send re-enables for the text still in the composer. The app has no fetch abort signal in `ai-chatbot.tsx`; the two minutes are simulated, not measured provider latency.
- **REAL browser-local pairing:** send **“What pairs with Duck Breast with Cherry Sauce?”** Expected and actual: **“Duck Breast with Cherry Sauce pairs especially well with Qvevri Rkatsiteli and Grilled Vegetables.”** Both companion cards visible. Zero `/api/ai-waiter` requests: this reply is generated by the production component using saved menu pairing IDs, not supplied by an HTTP mock.
- **REAL local facts, MOCK transport:** in one chat send **“How much is Duck Breast with Cherry Sauce?”** then **“What allergens are in Tarkhuna Lemonade?”** The test-process adapter passes each actual request’s message to `buildLocalChefFactReply`, the pure function used by the server, over the same snapshot. Only the transport and data access are substituted; the answers are not canned. The first turn should show ₾42 plus 10%; the second should distinguish missing allergen data from safety. Exact visible text, as expected:

  > Duck Breast with Cherry Sauce is ₾42.00, or ₾46.20 including the 10% service fee.

  > No allergens are printed for Tarkhuna Lemonade on our menu. Please also confirm with your waiter.
  >
  > ⚠️ Please also double-check with your waiter regarding any severe allergies when placing your order.

  Two POSTs; the second includes the prior user question and displayed answer. The final warning paragraph is added by the client, not the fact function.

## Measured run

**7/7 passed, Playwright wall time 24.6 s**, one worker, zero retries; run ended 19:25:40 UTC. Passing fault tests means the observations were reproduced, not that the copy, backoff or lack of deadline is desirable. Samples below are measured by the Playwright driver from before filling the field to DOM confirmation (and assertions), not server latency, time-to-first-token or a benchmark.

- Timeout: 567 ms to error; 393 ms to manual recovery. Whole test 2.6 s.
- Provider HTTP 503: 494 ms to error; 311 ms to recovery. Whole test 2.8 s.
- Provider SSE error: 537 ms to error; 523 ms to recovery. Whole test 3.2 s.
- Rate limit: 481 ms to error; 185 ms to recovery. Whole test 2.7 s.
- Held / duplicate: 600 ms wall time for submit → duplicate attempts → virtual-time advance → release → recovered UI. The virtual interval was 120,000 ms. Whole test 2.8 s.
- Browser-local pairing: 645 ms to reply and visible cards. Whole test 3.1 s.
- Local facts: price 593 ms, allergens 413 ms to displayed answers. Only the local Node function calls took 27.58 ms and 19.93 ms, respectively; neither number includes deployed server/DB time. Whole test 3.1 s.

Harness ESLint passed. `node ./node_modules/typescript/bin/tsc --noEmit --incremental false` reported one unrelated existing error: `e2e/probe-staff.ts` accesses `MenuFixture.tableNumber`, which is not declared. No diagnostics in the new browser tests. No production code was changed.

## Follow-up audit: one guest, same conversation

Rerun just this journey with `node ./node_modules/@playwright/test/cli.js test -c tests/chef-browser/playwright.config.ts -g "Guest journey"`. This case extends the browser interception with an IPC bridge to the **actual** `POST /api/ai-waiter` handler in the offline guest-route harness. No socket or Next server is started. Only the fixture tenant ID is translated; message history, text, constraints and UI language are passed through. Actual SSE bytes are returned to Chromium after the route completes. The database, cache and side effects remain isolated in memory. Model keys are disabled and outbound fetch throws. No paid call is possible or included. These timings do not measure network latency, incremental frame delivery or deployed SSR.

1. **PASS — earlier false-empty public-demo symptom did not reproduce for this Georgian House dish.** In EN, search `Chicken Wings with Tkemali`; scroll the unique matching menu article into the viewport. Open Chef and ask **“How much is Chicken Wings with Tkemali?”** Expected: acknowledge that visible, available dish at ₾18.00 plus 10%, with its card, not “There are no dishes on this menu yet.” Actual: **“Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.”** The matching chat card was visible. One browser POST to the offline handler. This does not retest the historical public deployment.
   - **FAIL — separate menu-card price discrepancy with the snapshot as supplied to `RestaurantMenu`.** The article showed **“Glass ₾0.00”** and **“Bottle ₾0.00”** instead of the food price. That row has `price:18, glass_price:0, bottle_price:0`. The Chef price was correct. Production SSR/refresh may project these fields differently; not verified on the live site.
2. **FAIL — guest loses the chosen dish on a pronoun follow-up.** In the same conversation ask **“What wine goes with it?”** The wings have a curated wine, Saperavi Red Wine. Expected that wine with its card; actual: **“Which dish or drink should I check companions for? Name one item from this menu.”** No cards and **zero additional POSTs**. This failure occurs **in the browser**, not just in the route: the client handles pairing before fetch. The independently tested [direct route](guest-results.md) also fails this question (“Contextual wine with previous dish”).
3. **PASS — explicit wine appears in the browser; FAIL — answer is not wine-only.** Ask **“What wine goes with Chicken Wings with Tkemali?”** Actual: **“Chicken Wings with Tkemali pairs especially well with Saperavi Red Wine and Country-Style Potatoes.”** Both cards appear, including the unwanted potato side; zero POSTs. By contrast the [direct route](guest-results.md) (“Explicit pairing control”) returned **“I don't have a set pairing for Chicken Wings with Tkemali just now. Ask me about another dish or drink from the menu — I'll gladly help.”** The normal client path has the pairing IDs, so it masks that route-only loss of data. Do **not** attribute the route's denial to what the guest saw.
4. **PASS — correct main-course price; FAIL — wine follow-up after choosing a genuine main.** Wings are a hot starter, so also ask **“How much is Pork Ojakhuri?”** in the same chat. Its menu category is `ქართული ძირითადი კერძები` (Georgian main dishes). Actual: **“Pork Ojakhuri is ₾24.00, or ₾26.40 including the 10% service fee.”** The price and its card match. Immediately ask **“What wine goes with it?”** Expected its curated Saperavi Red Wine; actual: **“Which dish or drink should I check companions for? Name one item from this menu.”** No card and no POST.
5. **FAIL — changed topic to a ₾30 meal; wrong course and wrong cards.** Still in EN ask **“One Georgian main and one drink together for 30 GEL or less, before service?”** Expected an available main and drink with matching cards; Pork Ojakhuri and Still Water, for example, cost ₾24 + ₾3 before service. Actual: **“One main and one drink at or below ₾30.00: Mchadi Cornbread at ₾5.00 and Still Water (500 ml) at ₾3.00, together ₾8.00.”** The subtotal is right, but cornbread is not a main. The handler returned the IDs for bread and water; the browser instead showed **Mchadi Cornbread, Red Adjika and Green Tkemali** under that very reply, with no water card. One POST. The course error is also present at the route; the extra sauces and missing drink are a separate browser rendering failure.
6. **PASS — conversation preserved on switching UI language; BLOCKED — implicit budget change without a provider; FAIL — error localization.** Close the sheet with Escape, click `RU`, reopen `Шеф-помощник`, verify the prior wings price remains, then ask **“А если теперь всего 1 GEL на двоих?”** Expected a Russian reply applying the new total to the previous main-and-drink request (no match). The actual POST carries locale `ru` and the prior ₾30 question. The handler falls through to the disabled provider and returns `Failed to generate AI response` in SSE. Displayed bubble: **“შეფ-ასისტენტი ამჟამად მიუწვდომელია. გთხოვთ სცადოთ ოდნავ მოგვიანებით.”** No cards. This verifies history delivery and a deterministic-path miss, not what a paid model would have answered.
7. **PASS — explicit changed-budget control in Russian.** In the same thread ask **“Основное блюдо и напиток вместе за 1 GEL?”** Expected no matching pair and no cards. Actual: **“Не нашёл основное блюдо и напиток вместе на сумму до ₾1.00. Соусы, гарниры и десерты не считаются основным блюдом.”** One POST, real local route result, no provider and no cards.

**Final replay: 8/8 Playwright observation tests passed in 22.0 s; the new journey took 3.5 s.** Per-turn timing, measured from filling the composer through the reply and visible-card assertions (browser / offline handler, ms): wings price 258 / 58.83; pronoun 112 / no POST; named wine 135 / no POST; main price 227 / 30.21; main pronoun 82 / no POST; ₾30 meal 298 / 10.05; implicit Russian ₾1 change 180 / 6.91; explicit Russian ₾1 control 181 / 6.25. Five handler calls for eight guest messages, zero provider calls. No production code, shared state or credentials changed.
