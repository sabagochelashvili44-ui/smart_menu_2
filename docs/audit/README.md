# AltaTab Chef Assistant — Georgian House audit & fixes

Fixture observation: **190 distinct items, 182 available, 10% service fee** (not application constants). Import reconciliation: [import-reconciliation.md](import-reconciliation.md). Fix report: [fix-report.md](fix-report.md).

## Status after Phases 0–4

Guest route audit **57/57**, Chromium **8/8** (asserting corrected behavior), provider faults **11/11**, chef scenarios **223/223**, QA **61/61**. No new paid calls in this run.

## Highest-impact fixes

1. Allergen and serving/budget facts are computed in application code (localized unknowns; glass vs bottle; mains ≠ sides).
2. Conversation continuity: “What wine goes with it?” resolves the last dish; wine-only asks return wine cards.
3. Failed catalog reads no longer look like an empty menu; stalled chats can be cancelled; Retry-After is respected.

## Cost

Baseline weighted recommend conversation **$0.01908** → candidate **$0.01821** (~4.6%) under the same mix. A factual 6-message conversation is **$0**. Largest remaining paid driver: Flash full-catalog INDEX on open meal planning. Details: [cost-compare.json](cost-compare.json), [cost-compare-monthly.csv](cost-compare-monthly.csv), [cost.md](cost.md).

## Rerun

```powershell
node docs/audit/replay.mjs
node --import tsx docs/audit/cost-compare.ts
```
