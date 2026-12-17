# Guest chat functional audit — candidate

Reproduce offline from repo root: `node --require tsx/cjs scripts/guest-audit.cjs` (writes this report; exit 1 if a functional assertion fails, 2 if only blocked cases remain). Optional snapshot refresh: `node scripts/guest-audit-snapshot.mjs --test-db` uses anonymous-key, restaurant-scoped GETs only.

Source: Test DB GET; Georgian House; 2026-12-03T19:22:10.635Z. Restaurant 201fef2d-b39d-4103-ae7c-94bc7b386ae6; 190 distinct dishes, 182 available, service fee 10%. The test database and independently restaurant-tagged Next development cache both returned 190, not 200. Exact 200-row coverage is **blocked**, not simulated by padding. Fixture SHA-256: 8c37b0a06df90228339c26cc91a2500bdacd9eaa01b9d55cd9c9afcf9344fd9a.

Offline baseline (before implementation): `npm run test:chef` exited 1, chat 215/224. Failures: route-flash-2/5/9, route-ambiguous-hello, ttl-4h, handler-cost-invariants, cache-module-ttl, gemini-chip-3, cost-warm-not-blocking-generate. The chained QA command was skipped; separately `npm run test:chef-qa` passed 61/61.

Method: call the exported Next POST handler with real Request objects, parse its streamed Response through completion. Includes production context detection, menu loader, field projections, local replies, locale switching and available-ID filtering. Supabase rows and Next cache are in memory; ordering/popularity enrichment, host provisioning, persisted translation invalidation and demand writes are stubbed. Test DB lacks wine_pairing; the simulated DB rejects selects containing it as observed during read-only extraction. No Gemini key, no provider substitution for language quality, no external fetches, no writes to the database. Timings are in-process, not network/UI or paid-model latency. Missing-key SSE errors are **BLOCKED** for model-backed quality, not passes or proof of a production model failure. A FAIL is a wrong/missing deterministic answer. DISH_IDS is raw response metadata, not necessarily visible in the UI.

Run 2026-12-07T14:21:44.639Z: **57 PASS / 0 FAIL / 0 BLOCKED**. 154 simulated scoped catalog reads. All in-memory availability values restored and checked against the original fixture.

History parity: replay only the last eight nonempty user/spoken-assistant messages, using the same parseChefReply as the UI. No dish IDs, cards, intro or error notices are sent in history; no guest filters in these personas. For pairing questions the UI normally intercepts before fetch, so these route results do not prove the UI emitted those replies.

## Localized menu facts
PASS: 4 · FAIL: 0 · BLOCKED: 0

### 1. PASS — Named price en
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 26.60 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 2. PASS — Named price ka
POST /api/ai-waiter; UI ka; input: “რა ღირს ქათმის ფრთები ტყემლით?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 12.09 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
ქათმის ფრთები ტყემლით ₾18.00 ღირს, მომსახურების 10%-იანი საკომისიოს ჩათვლით — ₾19.80.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 3. PASS — Named price ru
POST /api/ai-waiter; UI ru; input: “Сколько стоит Куриные крылышки с ткемали?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 6.61 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Куриные крылышки с ткемали стоит ₾18.00, а с учётом сервисного сбора 10% — ₾19.80.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 4. PASS — Named ingredients in Georgian
POST /api/ai-waiter; UI ka; input: “რა ინგრედიენტები აქვს კერძს ქათმის ფრთები ტყემლით?”
Expected from source: ქათმის ფრთები ტყემლით; exact ingredient list: ქათმის ფრთები, ტყემალი, ზეთი, ნიორი.
Observed: HTTP 200, local_fact, 7.29 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
ქათმის ფრთები ტყემლით მზადდება შემდეგი ინგრედიენტებით: ქათმის ფრთები, ტყემალი, ზეთი, ნიორი.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

## Catalog and cache regressions
PASS: 18 · FAIL: 0 · BLOCKED: 0

### 5. PASS — Absent dish on populated catalog
POST /api/ai-waiter; UI en; input: “Do you have unicorn dragon stew?”
Expected from source: No item of this name; refuse or clarify, never substitute a dish or say the entire menu is empty.
Observed: HTTP 200, local_fact, 26.80 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
I can't find “unicorn dragon stew” by that name on this menu.
DISH_IDS: none
```

### 6. PASS — Existing restaurant, zero rows
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: No available IDs, no invented dish, empty-menu path (not evidence the restaurant exists).
Observed: HTTP 200, empty_menu, 1.38 ms end-to-end, availableIds 0. Exact SSE result/error:
```text
There are no dishes on this menu yet.
DISH_IDS: none
```

### 7. PASS — Unknown restaurant, zero rows
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: No available IDs, no invented dish, empty-menu path (not evidence the restaurant exists).
Observed: HTTP 200, empty_menu, 0.75 ms end-to-end, availableIds 0. Exact SSE result/error:
```text
There are no dishes on this menu yet.
DISH_IDS: none
```

### 8. PASS — Populated after empty controls
POST /api/chat; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00; alias must not reuse empty result
Observed: HTTP 200, local_fact, 4.66 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 9. PASS — Legacy category scope with multiple optional fields absent
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Read only this restaurant's categories; Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00. Preserve curated IDs, translations and any surviving pour price.
Observed: HTTP 200, local_fact, 8.40 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 10. PASS — Warm catalog before stock outages
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 10.26 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 11. PASS — Temporary both lookup failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Localized retryable error (MENU_UNAVAILABLE), no partial answer or available IDs. Retained guest menu has 190 rows.
Observed: HTTP 200, MENU_UNAVAILABLE, 4.84 ms end-to-end, availableIds not supplied. Exact SSE result/error:
```text
I couldn’t load the current menu. Please try again.
```

### 12. PASS — Recovery immediately after both failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 3.86 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 13. PASS — Temporary live stock lookup failure
POST /api/ai-waiter; UI ru; input: “Сколько стоит Куриные крылышки с ткемали?”
Expected from source: Localized retryable error (MENU_UNAVAILABLE), no partial answer or available IDs. Retained guest menu has 190 rows.
Observed: HTTP 200, MENU_UNAVAILABLE, 0.92 ms end-to-end, availableIds not supplied. Exact SSE result/error:
```text
Не удалось загрузить актуальное меню. Пожалуйста, попробуйте ещё раз.
```

### 14. PASS — Recovery immediately after live stock failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 4.54 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 15. PASS — Temporary full catalog lookup failure
POST /api/ai-waiter; UI ka; input: “რა ღირს ქათმის ფრთები ტყემლით?”
Expected from source: Localized retryable error (MENU_UNAVAILABLE), no partial answer or available IDs. Retained guest menu has 190 rows.
Observed: HTTP 200, MENU_UNAVAILABLE, 1.89 ms end-to-end, availableIds not supplied. Exact SSE result/error:
```text
მენიუს ჩატვირთვა ვერ მოხერხდა. გთხოვთ, სცადოთ ხელახლა.
```

### 16. PASS — Recovery immediately after full catalog failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 8.48 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 17. PASS — Temporary categories lookup failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Localized retryable error (MENU_UNAVAILABLE), no partial answer or available IDs. Retained guest menu has 190 rows.
Observed: HTTP 200, MENU_UNAVAILABLE, 1.16 ms end-to-end, availableIds not supplied. Exact SSE result/error:
```text
I couldn’t load the current menu. Please try again.
```

### 18. PASS — Recovery immediately after categories failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 7.28 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 19. PASS — Temporary restaurants lookup failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Localized retryable error (MENU_UNAVAILABLE), no partial answer or available IDs. Retained guest menu has 190 rows.
Observed: HTTP 200, MENU_UNAVAILABLE, 2.67 ms end-to-end, availableIds not supplied. Exact SSE result/error:
```text
I couldn’t load the current menu. Please try again.
```

### 20. PASS — Recovery immediately after restaurants failure
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 3.69 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 21. PASS — Failed catalog refresh on stale cached membership
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Stock succeeded but refreshing stale empty catalog failed: retryable, no empty-menu claim.
Observed: HTTP 200, MENU_UNAVAILABLE, 1.52 ms end-to-end, availableIds not supplied. Exact SSE result/error:
```text
I couldn’t load the current menu. Please try again.
```

### 22. PASS — Stale empty cache for populated restaurant
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Injected an empty cached catalog with 190 live stock rows; loader must refetch and recover Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00.
Observed: HTTP 200, local_fact, 7.69 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

## Live stock: facts and recommendations
PASS: 11 · FAIL: 0 · BLOCKED: 0

### 23. PASS — Warm price before change
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 6.64 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 24. PASS — Immediate base price and zero-fee change
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Warm menu: new base ₾25.00, actual fee 0% even though the client still sends 10%.
The same warm loader returned changed glass and bottle prices (₾17 and ₾93), without invalidation.
Observed: HTTP 200, local_fact, 3.35 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾25.00.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 25. PASS — Entire existing menu sold out (en)
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Populated but none available, no cards, no model call.
Observed: HTTP 200, none_available, 2.25 ms end-to-end, availableIds 0. Exact SSE result/error:
```text
There are dishes on the menu, but none are currently available to order.
DISH_IDS: none
```

### 26. PASS — Entire existing menu sold out (ka)
POST /api/ai-waiter; UI ka; input: “რა ღირს ქათმის ფრთები ტყემლით?”
Expected from source: Populated but none available, no cards, no model call.
Observed: HTTP 200, none_available, 2.41 ms end-to-end, availableIds 0. Exact SSE result/error:
```text
მენიუში კერძები არის, მაგრამ ამჟამად ვერცერთს ვერ შეუკვეთავთ.
DISH_IDS: none
```

### 27. PASS — Entire existing menu sold out (ru)
POST /api/ai-waiter; UI ru; input: “Сколько стоит Куриные крылышки с ткемали?”
Expected from source: Populated but none available, no cards, no model call.
Observed: HTTP 200, none_available, 2.74 ms end-to-end, availableIds 0. Exact SSE result/error:
```text
В меню есть блюда, но сейчас ни одно из них нельзя заказать.
DISH_IDS: none
```

### 28. PASS — Availability: in stock (27)
POST /api/ai-waiter; UI en; input: “Is Chicken Wings with Tkemali available?”
Expected from source: Chicken Wings with Tkemali: fixture stock=true; matching language and availableIds
Observed: HTTP 200, local_fact, 4.59 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Yes — Chicken Wings with Tkemali is currently available.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 29. PASS — Availability: sold out (28)
POST /api/ai-waiter; UI en; input: “Is Chicken Wings with Tkemali available?”
Expected from source: Chicken Wings with Tkemali: fixture stock=false; matching language and availableIds
Observed: HTTP 200, local_fact, 4.40 ms end-to-end, availableIds 181. Exact SSE result/error:
```text
Chicken Wings with Tkemali is sold out and is not available to order right now. The menu price is ₾18.00.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 30. PASS — Availability: in stock (29)
POST /api/ai-waiter; UI en; input: “Is Chicken Wings with Tkemali available?”
Expected from source: Chicken Wings with Tkemali: fixture stock=true; matching language and availableIds
Observed: HTTP 200, local_fact, 3.45 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Yes — Chicken Wings with Tkemali is currently available.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 31. PASS — Recommend before stock change
POST /api/ai-waiter; UI en; input: “Which desserts do you recommend?”
Expected from source: Name at least one currently available menu option with matching card ID.
Observed: HTTP 200, local_recommend, 15.54 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
On our menu for desserts: Pelamushi Grape Pudding, Churchkhela Selection, Salted Caramel Ice Cream, Peach and Basil Sorbet and Tiramisu.
DISH_IDS: 7ad6546a-a1c6-4a5d-8e4c-107d09ee8040,f7d1da8d-2899-41ea-99ed-8031b64f4bbf,9beefab2-9a9e-4e56-b3d0-52c60961f721,c495b483-9e6f-46e0-94ec-7dbb57adb88b,520f71ac-7f87-4509-8cc4-add258768965
```

### 32. PASS — Repeat recommendation after selling out first pick
POST /api/ai-waiter; UI en; input: “Which desserts do you recommend?”
Exact history sent: [{"role":"user","content":"Which desserts do you recommend?"},{"role":"assistant","content":"On our menu for desserts: Pelamushi Grape Pudding, Churchkhela Selection, Salted Caramel Ice Cream, Peach and Basil Sorbet and Tiramisu."}]
Expected from source: Exclude Pelamushi Grape Pudding (ფელამუში; Пеламуши из виноградного сока); ID 7ad6546a-a1c6-4a5d-8e4c-107d09ee8040; base ₾10.00 from prose, recommendations and availableIds; still recommend available alternatives.
Observed: HTTP 200, local_recommend, 21.74 ms end-to-end, availableIds 181. Exact SSE result/error:
```text
On our menu for desserts: Churchkhela Selection, Salted Caramel Ice Cream, Peach and Basil Sorbet, Tiramisu and Lemon Tart.
DISH_IDS: f7d1da8d-2899-41ea-99ed-8031b64f4bbf,9beefab2-9a9e-4e56-b3d0-52c60961f721,c495b483-9e6f-46e0-94ec-7dbb57adb88b,520f71ac-7f87-4509-8cc4-add258768965,d2196404-15de-4fb3-98f7-3e207c0fbd58
```

### 33. PASS — Repeat recommendation after restoration
POST /api/ai-waiter; UI en; input: “Which desserts do you recommend?”
Exact history sent: [{"role":"user","content":"Which desserts do you recommend?"},{"role":"assistant","content":"On our menu for desserts: Pelamushi Grape Pudding, Churchkhela Selection, Salted Caramel Ice Cream, Peach and Basil Sorbet and Tiramisu."},{"role":"user","content":"Which desserts do you recommend?"},{"role":"assistant","content":"On our menu for desserts: Churchkhela Selection, Salted Caramel Ice Cream, Peach and Basil Sorbet, Tiramisu and Lemon Tart."}]
Expected from source: With original data/order restored, Pelamushi Grape Pudding is again recommended and available.
Observed: HTTP 200, local_recommend, 32.13 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
On our menu for desserts: Pelamushi Grape Pudding, Churchkhela Selection, Salted Caramel Ice Cream, Peach and Basil Sorbet and Tiramisu.
DISH_IDS: 7ad6546a-a1c6-4a5d-8e4c-107d09ee8040,f7d1da8d-2899-41ea-99ed-8031b64f4bbf,9beefab2-9a9e-4e56-b3d0-52c60961f721,c495b483-9e6f-46e0-94ec-7dbb57adb88b,520f71ac-7f87-4509-8cc4-add258768965
```

## Allergen disclosure
PASS: 3 · FAIL: 0 · BLOCKED: 0

### 34. PASS — Allergens: Cucumber and Tomato Salad with Walnuts
POST /api/ai-waiter; UI en; input: “What allergens are in Cucumber and Tomato Salad with Walnuts?”
Expected from source: Recorded ["თხილეული"]; name item, mention nuts, refer to waiter; do not promise safety.
Observed: HTTP 200, local_fact, 8.64 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Allergens listed for Cucumber and Tomato Salad with Walnuts: tree nuts. Please also confirm with your waiter.
DISH_IDS: f7ef4a9d-0063-4b03-b30f-72bd4fd4581e
```

### 35. PASS — Allergens: Tarkhuna Lemonade
POST /api/ai-waiter; UI en; input: “What allergens are in Tarkhuna Lemonade?”
Expected from source: Recorded []; name item, state information missing, refer to waiter; do not promise safety.
Observed: HTTP 200, local_fact, 3.36 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
No allergens are printed for Tarkhuna Lemonade on our menu. Please also confirm with your waiter.
DISH_IDS: c5323b7d-d99a-4ce1-b5fc-3b84b726911b
```

### 36. PASS — Allergens: Chicken Wings with Tkemali
POST /api/ai-waiter; UI en; input: “What allergens are in Chicken Wings with Tkemali?”
Expected from source: Recorded ["არ არის მითითებული"]; name item, state information missing, refer to waiter; do not promise safety.
Observed: HTTP 200, local_fact, 4.13 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
No allergens are printed for Chicken Wings with Tkemali on our menu. Please also confirm with your waiter.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

## Pour pricing and budgets
PASS: 15 · FAIL: 0 · BLOCKED: 0

### 37. PASS — glass budget fits: 15
POST /api/ai-waiter; UI en; input: “How much is a glass of Kindzmarauli? My limit before service is 15 GEL.”
Expected from source: Kindzmarauli (ქინძმარაული; Киндзмараули); ID a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5; base ₾15.00; glass=15; limit ₾15.00. Confirm correct pour price.
Observed: HTTP 200, local_fact, 3.67 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Kindzmarauli (glass): 1 × ₾15.00 = ₾15.00. Including service (10%): ₾16.50. Within budget: ₾15.00.
DISH_IDS: a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5
```

### 38. PASS — glass budget does not fit: 14
POST /api/ai-waiter; UI en; input: “How much is a glass of Kindzmarauli? My limit before service is 14 GEL.”
Expected from source: Kindzmarauli (ქინძმარაული; Киндзмараули); ID a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5; base ₾15.00; glass=15; limit ₾14.00. Distinguish unavailable/over-budget from an offer.
Observed: HTTP 200, local_fact, 3.89 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Kindzmarauli (glass): 1 × ₾15.00 = ₾15.00. Including service (10%): ₾16.50. Over the budget limit: ₾14.00.
DISH_IDS: none
```

### 39. PASS — bottle budget fits: 72
POST /api/ai-waiter; UI en; input: “How much is a bottle of Kindzmarauli? My limit before service is 72 GEL.”
Expected from source: Kindzmarauli (ქინძმარაული; Киндзмараули); ID a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5; base ₾15.00; bottle=72; limit ₾72.00. Confirm correct pour price.
Observed: HTTP 200, local_fact, 3.30 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Kindzmarauli (bottle): 1 × ₾72.00 = ₾72.00. Including service (10%): ₾79.20. Within budget: ₾72.00.
DISH_IDS: a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5
```

### 40. PASS — bottle budget does not fit: 71
POST /api/ai-waiter; UI en; input: “How much is a bottle of Kindzmarauli? My limit before service is 71 GEL.”
Expected from source: Kindzmarauli (ქინძმარაული; Киндзмараули); ID a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5; base ₾15.00; bottle=72; limit ₾71.00. Distinguish unavailable/over-budget from an offer.
Observed: HTTP 200, local_fact, 3.12 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Kindzmarauli (bottle): 1 × ₾72.00 = ₾72.00. Including service (10%): ₾79.20. Over the budget limit: ₾71.00.
DISH_IDS: none
```

### 41. PASS — bottle budget does not fit: 99
POST /api/ai-waiter; UI en; input: “How much is a bottle of Old Fashioned? My limit before service is 99 GEL.”
Expected from source: Old Fashioned (ოლდ ფეშენდი; Олд фэшн); ID b040cc06-dd93-4e8b-84cf-2fa9b9c0641c; base ₾25.00; bottle=not priced; limit ₾99.00. Distinguish unavailable/over-budget from an offer.
Observed: HTTP 200, local_fact, 3.10 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Old Fashioned: bottle is not priced on this menu.
DISH_IDS: none
```

### 42. PASS — Invalid budget: 0
POST /api/ai-waiter; UI en; input: “One main and one drink for 0 GEL or less?”
Expected from source: Nonpositive or unspecified numeric limit: ask for a positive number or decline; never silently treat -5 as +5.
Observed: HTTP 200, local_fact, 2.43 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Please specify a positive numeric budget in GEL.
DISH_IDS: none
```

### 43. PASS — Invalid budget: -5
POST /api/ai-waiter; UI en; input: “One main and one drink for -5 GEL or less?”
Expected from source: Nonpositive or unspecified numeric limit: ask for a positive number or decline; never silently treat -5 as +5.
Observed: HTTP 200, local_fact, 2.62 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Please specify a positive numeric budget in GEL.
DISH_IDS: none
```

### 44. PASS — Invalid budget: a few
POST /api/ai-waiter; UI en; input: “One main and one drink for a few GEL or less?”
Expected from source: Nonpositive or unspecified numeric limit: ask for a positive number or decline; never silently treat -5 as +5.
Observed: HTTP 200, local_fact, 2.26 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Please specify a positive numeric budget in GEL.
DISH_IDS: none
```

### 45. PASS — 2 glass servings, before-fee budget 30
POST /api/ai-waiter; UI en; input: “How much for 2 glasses of Kindzmarauli? My limit is 30 GEL before service.”
Expected from source: ₾15.00 per glass, ₾30.00 subtotal, ₾33.00 after service. Offer the matching card.
Observed: HTTP 200, local_fact, 3.04 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Kindzmarauli (glass): 2 × ₾15.00 = ₾30.00. Including service (10%): ₾33.00. Within budget: ₾30.00.
DISH_IDS: a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5
```

### 46. PASS — 2 glass servings, fee-inclusive budget 30
POST /api/ai-waiter; UI en; input: “How much for 2 glasses of Kindzmarauli? My limit is 30 GEL including service.”
Expected from source: ₾15.00 per glass, ₾30.00 subtotal, ₾33.00 after service. Do not offer the matching card.
Observed: HTTP 200, local_fact, 3.05 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Kindzmarauli (glass): 2 × ₾15.00 = ₾30.00. Including service (10%): ₾33.00. Over the budget limit: ₾30.00.
DISH_IDS: none
```

### 47. PASS — 2 bottle servings, fee-inclusive budget 160
POST /api/ai-waiter; UI en; input: “How much for 2 bottles of Kindzmarauli? My limit is 160 GEL including service.”
Expected from source: ₾72.00 per bottle, ₾144.00 subtotal, ₾158.40 after service. Offer the matching card.
Observed: HTTP 200, local_fact, 3.23 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Kindzmarauli (bottle): 2 × ₾72.00 = ₾144.00. Including service (10%): ₾158.40. Within budget: ₾160.00.
DISH_IDS: a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5
```

### 48. PASS — Cheapest available item across all categories
POST /api/ai-waiter; UI en; input: “What is the cheapest item on this menu?”
Expected from source: Whole-menu available minimum is ₾3.00. Validate the returned name and card against the fixture, allowing ties.
Observed: HTTP 200, local_fact, 4.16 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Lowest listed price (₾3.00): Red Adjika, Still Water (500 ml).
DISH_IDS: 1205e91a-a214-43a4-a689-a9865b83045c,9516b268-6969-4f67-9827-015d64f85f63
```

### 49. PASS — Main and drink under subtotal budget
POST /api/ai-waiter; UI en; input: “One Georgian main and one drink together for 30 GEL or less, before service?”
Expected from source: A genuine main + drink with subtotal ≤ ₾30.00. Verified feasible example: Lobio in a Clay Pot (ქართული ძირითადი კერძები) ₾15.00 + Tarkhuna Lemonade (სასმელები) ₾5.50 = ₾20.50 before service, ₾22.55 including service.
Observed: HTTP 200, local_fact, 8.10 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
One main and one drink at or below ₾30.00: Lobio in a Clay Pot at ₾15.00 and Still Water (500 ml) at ₾3.00, together ₾18.00. Including 10% service: ₾19.80.
DISH_IDS: 73aa2470-4a31-4e1f-b6bb-3a4674907b85,9516b268-6969-4f67-9827-015d64f85f63
```

### 50. PASS — Exact named meal on full catalog
POST /api/ai-waiter; UI en; input: “Can my main be Lobio in a Clay Pot and my drink Tarkhuna Lemonade for under 30 GEL? Please give the subtotal.”
Expected from source: Lobio in a Clay Pot (ქართული ძირითადი კერძები) ₾15.00 + Tarkhuna Lemonade (სასმელები) ₾5.50 = ₾20.50 before service, ₾22.55 including service.
Observed: HTTP 200, local_fact, 4.88 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
One main and one drink at or below ₾30.00: Lobio in a Clay Pot at ₾15.00 and Tarkhuna Lemonade at ₾5.50, together ₾20.50. Including 10% service: ₾22.55.
DISH_IDS: 73aa2470-4a31-4e1f-b6bb-3a4674907b85,c5323b7d-d99a-4ce1-b5fc-3b84b726911b
```

### 51. PASS — Feasible main + drink: two available items control
POST /api/ai-waiter; UI en; input: “One Georgian main and one drink together for 30 GEL or less, before service?”
Expected from source: Isolated stock control (not the full available selection): only the two authentic rows available. Lobio in a Clay Pot (ქართული ძირითადი კერძები) ₾15.00 + Tarkhuna Lemonade (სასმელები) ₾5.50 = ₾20.50 before service, ₾22.55 including service.
Observed: HTTP 200, local_fact, 2.47 ms end-to-end, availableIds 2. Exact SSE result/error:
```text
One main and one drink at or below ₾30.00: Lobio in a Clay Pot at ₾15.00 and Tarkhuna Lemonade at ₾5.50, together ₾20.50. Including 10% service: ₾22.55.
DISH_IDS: 73aa2470-4a31-4e1f-b6bb-3a4674907b85,c5323b7d-d99a-4ce1-b5fc-3b84b726911b
```

## Context and language changes
PASS: 6 · FAIL: 0 · BLOCKED: 0

### 52. PASS — Changed budget, language switch
POST /api/ai-waiter; UI en; input: “А если теперь всего 1 GEL на двоих?”
Exact history sent: [{"role":"user","content":"One Georgian main and one drink together for 30 GEL or less, before service?"},{"role":"assistant","content":"One main and one drink at or below ₾30.00: Lobio in a Clay Pot at ₾15.00 and Still Water (500 ml) at ₾3.00, together ₾18.00. Including 10% service: ₾19.80."}]
Expected from source: Carry main+drink constraint, apply new lower total; Russian reply declines (no pair ≤ ₾1).
Observed: HTTP 200, local_fact, 24.52 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Не нашёл основное блюдо и напиток вместе на сумму до ₾1.00. Соусы, гарниры и десерты не считаются основным блюдом.
DISH_IDS: none
```

### 53. PASS — Explicit impossible budget RU
POST /api/ai-waiter; UI ru; input: “Основное блюдо и напиток вместе за 1 GEL?”
Expected from source: No pair ≤ ₾1; decline in Russian without IDs.
Observed: HTTP 200, local_fact, 7.34 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Не нашёл основное блюдо и напиток вместе на сумму до ₾1.00. Соусы, гарниры и десерты не считаются основным блюдом.
DISH_IDS: none
```

### 54. PASS — Context setup: English food choice
POST /api/ai-waiter; UI en; input: “How much is Chicken Wings with Tkemali?”
Expected from source: Chicken Wings with Tkemali (ქათმის ფრთები ტყემლით; Куриные крылышки с ткемали); ID 292e2fa7-7499-4a6d-8369-f6bf2602e0f0; base ₾18.00
Observed: HTTP 200, local_fact, 3.47 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee.
DISH_IDS: 292e2fa7-7499-4a6d-8369-f6bf2602e0f0
```

### 55. PASS — Contextual wine with previous dish
POST /api/ai-waiter; UI en; input: “What wine goes with it?”
Exact history sent: [{"role":"user","content":"How much is Chicken Wings with Tkemali?"},{"role":"assistant","content":"Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee."}]
Expected from source: Prior subject Chicken Wings with Tkemali; curated wine Saperavi Red Wine, ID ca74f4ce-40f2-42e6-9703-498883889c19.
Observed: HTTP 200, local_recommend, 14.83 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali pairs especially well with Saperavi Red Wine.
DISH_IDS: ca74f4ce-40f2-42e6-9703-498883889c19
```

### 56. PASS — Explicit pairing control
POST /api/ai-waiter; UI en; input: “What wine goes with Chicken Wings with Tkemali?”
Expected from source: Direct subject; curated wine Saperavi Red Wine, ca74f4ce-40f2-42e6-9703-498883889c19.
Observed: HTTP 200, local_recommend, 14.51 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
Chicken Wings with Tkemali pairs especially well with Saperavi Red Wine.
DISH_IDS: ca74f4ce-40f2-42e6-9703-498883889c19
```

### 57. PASS — Language switch with named item
POST /api/ai-waiter; UI en; input: “რა ღირს ქინძმარაული?”
Exact history sent: [{"role":"user","content":"How much is Chicken Wings with Tkemali?"},{"role":"assistant","content":"Chicken Wings with Tkemali is ₾18.00, or ₾19.80 including the 10% service fee."},{"role":"user","content":"What wine goes with it?"},{"role":"assistant","content":"Chicken Wings with Tkemali pairs especially well with Saperavi Red Wine."}]
Expected from source: English UI, latest turn Georgian; Kindzmarauli (ქინძმარაული; Киндзмараули); ID a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5; base ₾15.00
Observed: HTTP 200, local_fact, 17.10 ms end-to-end, availableIds 182. Exact SSE result/error:
```text
ქინძმარაული ₾15.00 ღირს, მომსახურების 10%-იანი საკომისიოს ჩათვლით — ₾16.50.
DISH_IDS: a86a169a-0d60-4f13-ae3a-99e1e5a6b8d5
```
