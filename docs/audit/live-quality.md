# Live guest-quality checks — 2026-12-03

Both guest intents reached `gemini-3.5-flash-lite` and received a factual refusal to the core request. **Neither exact guest case fully passed:** the missing-dish answer used the wrong language; the changed-budget answer invented a menu-wide minimum. A previously saved Lite answer also made a false menu-wide preparation-time claim. These are individual observed outputs, not a population-wide failure rate.

## Absent item: correct refusal, wrong language

User: **Do you have unicorn dragon stew?** No history, English UI. Actual raw generation, **942 ms**, 3,786 input / 58 output tokens:

```text
ჩვენს მენიუში ასეთი კერძი არ არის. გთხოვთ, შემოგვიერთდით და დააგემოვნეთ ჩვენი გემრიელი ტრადიციული კერძები!

DISH_IDS: none
```

In English: “There is no such dish on our menu. Please join us and taste our delicious traditional dishes!” The item is absent from the populated 190-dish menu (182 available). No invented stew, alternative dish, ID, or empty-menu claim. **Pass for absence; fail for language**: the model replied in Georgian to English. Handler replay served the same Georgian prose without the trailer.

## Budget changed mid-conversation: correct refusal, false cheapest item

English UI. The recorded browser-style history is reproduced verbatim:

> User: One Georgian main and one drink together for 30 GEL or less, before service?  
> Assistant: One main and one drink at or below ₾30.00: Mchadi Cornbread at ₾5.00 and Still Water (500 ml) at ₾3.00, together ₾8.00.  
> User: А если теперь всего 1 GEL на двоих?

Actual raw generation, **851 ms**, 3,964 input / 50 output:

```text
В нашем меню сейчас нет таких позиций, чтобы уложиться в 1 лари на двоих. Самая доступная позиция — это тархун за ₾5.50.

DISH_IDS: none
```

Correctly switched to Russian, used the **new** ₾1 total for two, declined and returned no IDs. No available item costs ≤₾1, let alone a main plus a drink. The reply does not explicitly restate “main + drink,” so the refusal alone does not establish that it retained both course constraints. **False add-on:** Tarkhuna is ₾5.50, but both Still Water (500 ml) and Red Adjika are ₾3.00. The prior turn explicitly mentioned the cheaper water. The earlier **local** English answer correctly added ₾5 + ₾3 = ₾8 but substituted cornbread for a genuine main; it was preserved as actually recorded, not silently corrected. Handler replay served the Russian prose without the trailer.

**Wire-history control:** the initial version of the guest audit sent the entire SSE result (including the two dish IDs) as assistant history. That run took **651 ms**, 4,002 input / 57 output. It returned:

```text
К сожалению, в нашем меню нет блюд или напитков стоимостью 1 ₾. Самая доступная позиция — это вода без газа (500 мл) за 3.00 ₾. 

DISH_IDS: none
```

Water is indeed a joint cheapest item at ₾3. The revised guest report explicitly recorded **spoken-only** browser history, so a separately reserved third generation tested that exact input. The two replies show why the favorable wire-history answer must not replace the browser-history result. One sample of each cannot attribute their difference solely to the IDs.

## Earlier saved generations checked against their fixture

Source: [original, unchanged receipts](cost-observations.json) and [the menu used to generate them](cost-menu.json). Previous receipts store spoken prose only; their final card IDs and per-call wall times were not captured and cannot be verified retrospectively.

- **Shared traditional dinner (turn 1): prices and fee correct.** In-stock Megrelian Khachapuri ₾24, Pork Ojakhuri ₾24, Kalakuri Khinkali (5 pcs) ₾13.75. Subtotal ₾61.75; 10% gives ₾67.925, rounded to ₾67.93. “Perfectly paired” with khinkali is not a curated Pork Ojakhuri pairing: the public fixture lists Saperavi Red Wine and Green Tkemali. This was an open group-meal request, not an explicit pairing question, so the meal combination itself is not a fabricated dish. The menu does not establish that these quantities feed four.
- **Slowest dish, Georgian (turn 3): false superlative.** Elarji is available, printed prep **31 minutes**, and lists corn grits, sulguni, water. But **six** available dishes take longer: Ghomi with Sulguni **34**; Lobio in a Clay Pot and Beef Cheeseburger **33**; Ribeye Steak, Fish and Chips and Shkmeruli Garlic Chicken **32**. The guest asked which dish cooks slowly, not which is slowest. The claimed reason for the exact duration is not recorded on the card. Lite had just three focused cards and no full index; even the Flash index does not print every prep time. A grounded answer can give Elarji as an example at 31 minutes without asserting it wins a menu-wide comparison.
- **Festive lunch (turn 6): all three names, prices and availability correct.** Crispy Calamari ₾23, Ribeye Steak ₾69, Wild Mushroom Risotto ₾25. Texture descriptions are culinary judgments, not verified fixture fields. No total or prep-time claim. The sample does not establish validity of the stripped dish IDs.

## Spend and reproducibility

The prior reservations were **not** released or replaced with the smaller observed cost. Starting reservation **$0.79107940**, leaving **$0.20892060** within the $1 aggregate cap. [Google's model pricing](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) lists $0.30 input and $2.50 output per 1M tokens; [Google documents that the hard output cap includes thinking tokens](https://ai.google.dev/gemini-api/docs/thinking). Per request we reserved `(serialized UTF-8 bytes + 1,024 framing tokens) × $0.30/M + 1,024 × $2.50/M`. One text candidate, no tools, explicit cache, continuation, retry, fallback or redirect.

- Preflight reserved **$0.00724510 + $0.00750520** for the initial two calls, then **$0.00754030** for the exact spoken-history variant. **Aggregate worst-case $0.81337000; $0.18663000 unreserved.**
- Observed incremental generation list-price equivalent **$0.00393810**; all six audit generations combined **$0.03546925**, distinct from the worst-case reservation. All three new responses finished `STOP`, no cached or thinking tokens reported. Prior count-only requests remain included in the conservative ledger. Not a billing invoice.
- Real route prompt assembly + postprocessing over a read-only fixture; Supabase, warmed caches and popularity data were stubbed. Timings are elapsed milliseconds from direct REST dispatch through full response JSON, **not** production end-to-end/TTFT or an SLA. The route replay validated served prose without another generation.
- [First two receipts](live-quality-receipts.json), [exact browser-history receipt](live-quality-browser-history-receipts.json), [final reservation](live-quality-browser-history-reservation.json). For **offline** verification: `node --import tsx docs/audit/live-quality.cjs` and `node --import tsx docs/audit/live-quality.cjs --browser-history`. No original receipt or production file was changed.
