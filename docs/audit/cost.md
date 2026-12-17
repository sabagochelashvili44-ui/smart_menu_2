# Guest AI waiter: token and cost audit

Verified 2026-12-03. A six-message conversation against a public **Georgian House** menu snapshot used **3 generation calls, 41,442 input tokens, 570 output tokens and $0.03153115** at paid list prices. Three messages cost nothing in model fees. This is a measurement of one scripted conversation, not an average invoice.

## What ran

- Next development environment resolution loaded `.env.local`; the selected credential was present (`GEMINI_API_KEY`, higher priority than `GOOGLE_API_KEY`). No key value was printed or stored. `CHEF_DIAGNOSTICS` was not enabled explicitly; development mode also enables timing metadata. No configured model override on this route. OpenAI is not used by guest chat. Local config does not establish a deployed environment, paid account tier, free allowance, billing credits or tax.
- `src/app/api/{ai-waiter,chat}/route.ts` share `ai-waiter-handler.ts`. Code pins Gemini Developer API: Flash `gemini-3.6-flash` for complex requests, Lite `gemini-3.5-flash-lite` for other non-local turns; `gemini-3.8-flash` is a fallback. Temperature 0.2; output caps 1,280 Flash / 1,024 Lite, passed through on fallbacks; thinking budget 0 on non-Lite, unspecified on Lite. No grounding, audio, tools or second grammar-generation pass.
- Read-only public snapshot: 190 dishes, 182 available, service fee 10%; fixed ID sort, no order/popularity history. Not the five-dish SQL seed. Used actual prompt builders, focus, route and local-reply functions; no cart/filters. Client-side pairing uses the public pairing list; the server's fallback when `wine_pairing` is absent omits both pairing columns. Fixture selection/order/popularity and guest history can differ in production.
- Exact per-request totals came from Gemini `usageMetadata`: one direct REST `generateContent` per non-local turn, no application writes, cache creation, SDK continuation or retries. Subsequent history used the returned spoken text without the ID trailer. It is an assembly-and-billing probe, not an end-to-end route test or an endorsement of the generated menu advice. The three local responses used code, not mocks. Counts of each block were measured separately with `countTokens`; sums omit role framing, separators and boundaries. Use the generation receipts, not an English characters-per-token heuristic, for totals.
- Audit traffic **3 generations + 14 count-only requests**, 0 explicit cache creates/reads, 0 returned implicit cached tokens, 0 retry/fallback/continuation requests. Conservative aggregate reservation **$0.79107940**: $0.72002335 for generation (serialized UTF-8 bytes + 1,024 framing tokens per request, charging even the entire 65,536-token output window) plus $0.07105605 valuing count-only inputs at normal input rates. No SDK, redirects, automatic replays, tools or storage. The $0.03153115 is the measured generation list-price equivalent, not a Google billing export. Do not treat the extra count-only diagnostics as production requests.

## Standard text prices

Official [Gemini Developer API pricing](https://ai.google.dev/gemini-api/docs/pricing), checked 2026-12-03; USD per **1,000,000** tokens, not GEL. Prices below are standard paid-tier rates, not Batch/Flex or AI Studio subscription prices. Output includes thinking.

- `gemini-3.6-flash` **and** `gemini-3.8-flash`: through **2026-12-31**, $0.75 input / $0.075 cached input / $3.75 output, explicit storage $0.50 per million token-hours. Starting **2027-01-01**, $1.50 / $0.15 / $7.50, storage $1.00.
- `gemini-3.5-flash-lite`: $0.30 input / $0.03 cached input / $2.50 output; explicit storage $1.00 per million token-hours. No dated price change listed. The provider lists free-tier generation; eligibility and quotas are account-specific.
- [Token accounting](https://ai.google.dev/gemini-api/docs/tokens) and [cache behavior](https://ai.google.dev/gemini-api/docs/caching). Implicit caching can discount a matching prefix without storage. Explicit cache storage is separately priced. Charge uncached input = prompt minus cached tokens, never both full prompt and cached tokens at full price.

## Per guest message

These are nested prefixes of one conversation, not 10 independent generations. The component order below is **rules / index (Lite: short no-index notice) / focused cards & constraints / prior chat / guest text**. Actual provider input includes formatting in addition. Raw questions, model IDs, component bytes/tokens, paid input/output dollars and local classifications are in [cost-turns.csv](cost-turns.csv).

1. EN, plan a shared traditional dinner: **Flash**. 2,590 / 14,801 / 1,639 / 0 / 13. Actual **19,048 in, 247 out; $0.01521225** (input $0.01428600, output $0.00092625).
2. EN, price of duck breast: **local named-dish fact**. No model prompt, calls or tokens; **$0**.
3. KA, which dish cooks slowly and why: **Lite**. 2,600 / 36 / 517 / 195 / 19. Actual **3,373 in, 136 out; $0.00135190** (input $0.00101190, output $0.00034000).
4. EN, show desserts: **local category**; **$0**.
5. EN, what goes with the duck: **client-side curated pairing**; **$0**.
6. EN, recommend a festive lunch: **Flash**. 2,590 / 14,801 / 1,549 / 64 / 11. Actual **19,021 in, 187 out; $0.01496700** (input $0.01426575, output $0.00070125).

In all six rows returned thinking tokens, cached tokens and retries were zero. First **1 / 3 / 6** guest turns: **1 / 2 / 3** paid generation attempts; **0 / 1 / 3** local turns; **19,048 / 22,421 / 41,442** input; **247 / 383 / 570** output. Session dollars: **$0.01521225 / $0.01656415 / $0.03153115**. Per guest message: **$0.01521225 / $0.00552138 / $0.00525519**. A one-message local-only conversation instead costs $0 in AI fees.

## Monthly planning (30 days, December rates)

Two distinct denominators:

- **Guest messages/day:** illustrative 60% local / 30% Lite / 10% Flash turn mix. Uses measured Lite and mean Flash token costs. **$0.0019145325 per message; 400 generations per 1,000 messages.** Not a measured traffic distribution. Food facts, simple categories, pairing and some budget/diet questions have zero-call paths; open-ended requests reach Gemini.
- **Conversations/day:** assume 35% one-message / 45% three-message / 20% six-message sessions with the exact script prefixes above. Mean 2.9 guest messages, 1.85 generations, **$0.019084385 per conversation**. This population is deliberately recommendation-heavy: every session opens with a Flash planning request. Its routing mix is not equivalent to the independent message population above.

For **10 / 30 / 100 daily units per restaurant**, monthly dollars in that order:

- **1 restaurant:** guest messages **$0.57 / $1.72 / $5.74**; conversations **$5.73 / $17.18 / $57.25**.
- **10 restaurants:** guest messages **$5.74 / $17.23 / $57.44**; conversations **$57.25 / $171.76 / $572.53**.
- **50 restaurants:** guest messages **$28.72 / $86.15 / $287.18**; conversations **$286.27 / $858.80 / $2,862.66**.

The [full 9-cell matrix](cost-monthly.csv) also gives independent **all-one**, **all-three**, and **all-six** message-session projections at every scale. Example: 50 restaurants × 100 sessions/day × 30 days = 150,000 conversations; **$2,281.84 / $2,484.62 / $4,729.67** at 1 / 3 / 6 guest turns. All scenarios exclude hosting, network, Supabase, tax, admin/import/translation features, credits and non-chat workloads. This is a fixed-rate 30-day scenario, not a calendar forecast spanning the January price change.

## What changes the bill

- **Menu index and routing dominate here.** Flash's 190-dish index alone was 14,801 tokens, 77.7% of first-turn input; the guest question was 13. The full rules and index repeat even for a short follow-up if not cached. Lite leaves out the index; deterministic facts, category replies, budget/vegetarian paths, pairings and empty-menu handling can avoid generation altogether. Headline sensitivity per 1,000 messages: all local $0; all Lite $1.3519; all Flash $15.089625. The app forwards just four prior chat entries into the provider contents; six messages do not imply six full histories are replayed. Cart details, focus cards, language and menu size change the split.
- **Explicit cache is not deterministic in production.** A ≥4,000-character static prompt triggers background warming for restaurant × model × locale × hash. TTL 1,800 s; entries live in each process; cold start/menu edits/instance fan-out and concurrent creates reduce reuse. Some quota/minimum-size errors suppress warming for 6 h. A storage-bearing warm can happen without any subsequent hit. Cacheable prefix approximation 17,391 Flash tokens: reserving it for 30 min costs ~$0.00435, and one matching Flash hit saves ~$0.01174 at December rates (before any implicit discounts). Lite prefix ~2,636: ~$0.00132 storage/half-hour vs ~$0.00071 saved per matching read. No guaranteed hit rate. The default matrix assumes no explicit storage or discounts; enter actual creates/day and hit shares before applying savings.
- **Failure amplification matters.** App HTTP `attempts:1`, 22s per call, is *not* “one charge per guest turn.” On cache/incomplete errors it can issue uncached retries, then model fallback. A pathological cached Lite run can invoke the app-level model function **5 times** (cached primary, up to 2 uncached same-model attempts, Flash 3.6 and Flash 3.8); cached Flash up to **4**; without explicit cache Lite up to **3**, Flash up to **2**. A failed HTTP response need not incur a full bill, but partly produced output can. SDK `automaticContinuation:true` may add transport hops beyond those function counts. In the cache-hit retry branch the retained contents already contain the focused cards, and the uncached system adds them again. Calculator models expected retries as additional fully billed same-route attempts, with card duplication for assumed cached primaries; cross-model failure storms require actual fallback rates.
- App usage logging includes candidate + thought tokens and cached metadata, but generation metadata from interrupted streams, storage, and unlogged local turns are not a complete invoice/traffic denominator. Compare billing export + SDK request/continuation counts + outcome counters by restaurant/model/locale. Retries with no usage receipt are unknown, not automatically free.
- **January sensitivity:** holding mix fixed and switching only Flash list prices gives **$0.003423495 per guest message** and **$0.037290035 per weighted conversation**; e.g., at 50 × 100/day, **$513.52** or **$5,593.51** for a full 30-day month, before cache/storage. For periods crossing January 1, compute each part separately.

## Reproduce or change assumptions

From the repository root, offline and unbilled:

```powershell
node --import tsx docs/audit/cost-measure.ts
node docs/audit/cost-calculator.mjs
```

The first command reconstructs prompt payloads and checks their SHA-256 against saved receipts (`cost-observations.json`). `cost-components.json` contains separate provider counts. The second reads [editable assumptions](cost-assumptions.json) and regenerates [per-turn](cost-turns.csv), [session](cost-sessions.csv) and [monthly](cost-monthly.csv) outputs. Change rates for January. Use `fullUncachedRetryPerPrimary` as an expected additional-attempt count, not the fraction of all turns. `billedOutputMultiplier` models longer responses/thinking. For explicit caching set **both** `explicitHitShareOfPrimary` and `cacheCreatesPerRestaurantPerDay`; storage is independent of request count. Prefix approximations are capped at actual prompt tokens. No raw credentials are in these artifacts. `cost-fixture.mjs` optionally refreshes **public menu data only**; a changed fixture invalidates recorded payload hashes. The paid probe has run-once guards; retain its reservation files.
