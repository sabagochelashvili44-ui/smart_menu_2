# Chef Assistant fix report — 4 December 2026

Phases 0–4 completed offline against the Georgian House fixture (190 distinct items, 182 available, 10% service fee). No production deploy, menu overwrite, shared DB reset, or new paid model calls.

## Before / after verification

| Suite | Before | After |
|---|---|---|
| Guest route audit | 20 PASS / 15 FAIL / 2 BLOCKED (baseline report) | **57 PASS / 0 FAIL / 0 BLOCKED** |
| Isolated Chromium | 8/8 green while reproducing bugs | **8/8 green asserting fixed guest behavior** |
| Provider fault injection | 11/11 | **11/11** |
| Chef QA | 61/61 | **61/61** |
| Chef chat scenarios | 215/224 | **223/223** |
| Live billing re-measure | N/A | **Pending** (paid calls off by default) |

Guest-visible browser journey now: Pork Ojakhuri → “What wine goes with it?” → ₾30 meal → Russian ₾1 follow-up, with matching cards and localized replies.

## What changed (paths)

- `src/lib/menu-lane.ts` — canonical servings; `0` pours treated as missing
- `src/lib/chef-catalog-facts.ts` — menu-wide min/max/slow/popular rankings; serving/budget math
- `src/lib/chef-local-facts.ts` — allergens, pour quotes, mains-vs-sides budget pairs, pairing continuity, wine-only filter
- `src/lib/chef-guest-copy.ts` — guest locale + stall/rate/cancel copy
- `src/lib/ai-waiter-handler.ts` — empty vs failed reads; history for constraints; attempt counts; spoken prior IDs
- `src/lib/ai-waiter-menu.ts` / loaders — failed reads throw instead of silent empty
- `src/components/menu/ai-chatbot.tsx` — AbortController, 45s timeout, Cancel, Retry-After, card alignment, locale-aware errors
- `src/components/menu/restaurant-menu.tsx` (+ related cart/checkout) — shared serving display
- `tests/chef-browser/chef.spec.ts`, `scripts/guest-audit.cjs`, `scripts/chef-chat-scenarios.ts`
- `docs/audit/import-reconciliation.md`, `docs/audit/cost-compare.ts`

## Guest-visible fixes and proof

1. **Wings ₾18, no ₾0 glass/bottle** — menu card + guest journey assertion
2. **Kindzmarauli glass ₾15 / bottle ₾72; ₾71 bottle over budget** — guest audit serving cases
3. **Lobio + Tarkhuna ₾20.50 / ₾22.55** — guest audit exact named meal
4. **Main+drink never returns cornbread as main** — route + browser (Lobio + water)
5. **Unknown allergens localized; unspecified marker ≠ allergen** — guest audit + browser facts
6. **Failed reads ≠ empty menu** — guest audit conditional false-empty cases
7. **“What wine goes with it?” keeps last dish; wine-only cards** — route + browser
8. **Budget follow-up in Russian stays local** — route + browser
9. **English errors; Retry-After respected; Cancel ends stall; no late overwrite** — Chromium suite

Cancellation aborts the browser `fetch` via `AbortController`. Upstream Gemini cancellation on disconnect was **not** verified in this run.

## Cost and tokens

Official [Gemini Developer API pricing](https://ai.google.dev/gemini-api/docs/pricing), checked **2026-12-03**, **USD**. No new live generations.

### Recommendation-heavy script (same prompts as audit receipts)

| Messages | Baseline calls / USD | Candidate calls / USD |
|---|---|---|
| 1 | 1 / $0.015212 | 1 / $0.015212 |
| 3 | 2 / $0.016564 | 1 / $0.015212 |
| 6 | 3 / $0.031531 | 2 / $0.030179 |

Weighted (35% / 45% / 20%): **$0.019084 → $0.018206 (~4.6% savings)** on this recommendation-heavy mix. Turn 3 (slowest dish) is now a **local full-catalog** answer (Ghomi 34 min), removing the prior Lite call that falsely ranked Elarji.

### Factual script (prices, allergens, wine follow-up, budgets)

All **1 / 3 / 6** messages: **0 model calls, $0**.

Largest remaining paid driver: Flash **full-catalog INDEX (~14,801 tokens)** on open meal-planning turns. Shortlist-only Flash was not enabled without live quality validation.

### 30-day AI fees (candidate weighted recommend mix)

Monthly = restaurants × daily conversations × 30 × **$0.01820565**

| Restaurants | 10/day | 30/day | 100/day |
|---|---|---|---|
| 1 | $5.46 | $16.39 | $54.62 |
| 10 | $54.62 | $163.85 | $546.17 |
| 50 | $273.08 | $819.25 | $2,730.85 |

Assumptions: recommendation-heavy conversation mix above; hosting/DB excluded; December Flash rates; factual-only traffic would be **$0** model fees. Editable: `docs/audit/cost-assumptions.json`. Matrix: `docs/audit/cost-compare-monthly.csv`.

## Commands

```powershell
node docs/audit/replay.mjs
node --require tsx/cjs scripts/guest-audit.cjs
node ./node_modules/@playwright/test/cli.js test -c tests/chef-browser/playwright.config.ts
node --import tsx docs/audit/cost-compare.ts
node docs/audit/cost-calculator.mjs
```

## Remaining blockers

- Exact historical **200→190** import write sequence (CSV reconciliation exists; restaurant mutation history not proven)
- Live billing re-measure of optimized prompts (intentionally not run)
- Deployed end-to-end latency / cache hit rate / SDK continuation frequency
- Flash shortlist-only quality vs full INDEX (kept INDEX for open recommends)
- Server-side abort of in-flight Gemini when the guest cancels
