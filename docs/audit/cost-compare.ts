/**
 * Offline before/after cost comparison. No paid calls.
 * Baseline = saved provider receipts for the recommendation-heavy script.
 * Candidate = current local/route classification + estimated tokens for any
 * remaining model turns (UTF-8 bytes / 3.6), labeled as estimates.
 *
 * Also builds a factual conversation that should stay $0 after Phase 1–3.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  buildCacheableChefSystemPrompt,
  buildChefTurnPrompt,
  extractHistoryDishIds,
  pickFocusedDishes,
  type AssistantDish,
} from "../../src/lib/ai-assistant";
import {
  buildLocalChefCategoryReply,
  buildLocalChefConstraintReply,
  buildLocalChefFactReply,
  buildLocalChefPairingReply,
  buildLocalChefRecommendReply,
  lastResolvedDishFromHistory,
  matchNamedDishForFact,
} from "../../src/lib/chef-local-facts";
import { routeChefModel } from "../../src/lib/chat-suggestions";
import { normalizeMenuTextList } from "../../src/lib/menu-list-normalize";

const root = "docs/audit/";
const fixture = JSON.parse(readFileSync(root + "cost-menu.json", "utf8"));
const observations = JSON.parse(readFileSync(root + "cost-observations.json", "utf8"));
const rates = JSON.parse(readFileSync(root + "cost-assumptions.json", "utf8")).rateUSDperM;
const fee = Number(fixture.restaurant.service_fee_percent);
const all: AssistantDish[] = fixture.dishes.map((d: AssistantDish) => ({
  ...d,
  ingredients: normalizeMenuTextList(d.ingredients),
  allergens: normalizeMenuTextList(d.allergens),
  ...(!Object.hasOwn(d, "wine_pairing") ? { pairing_dish_ids: null } : {}),
}));
const dishes = all.filter((d) => d.is_available !== false);
const estimate = (s: string) => Math.ceil(Buffer.byteLength(s) / 3.6);
const usd = (input: number, output: number, lite: boolean) => {
  const r = lite ? rates.lite : rates.flash;
  return (input * r.input + output * r.output) / 1e6;
};

type Turn = { role: "user" | "assistant"; content: string };
type Row = {
  label: string;
  turn: number;
  message: string;
  path: string;
  source: string;
  model: string;
  calls: number;
  input: number;
  output: number;
  usd: number;
};

function classify(message: string, history: Turn[]) {
  const locale = /[ა-ჰ]/.test(message) ? "ka" : /[а-яё]/i.test(message) ? "ru" : "en";
  const prior = lastResolvedDishFromHistory(dishes, history);
  const priorIds = prior?.id
    ? [String(prior.id)]
    : extractHistoryDishIds(history);
  const input = {
    message,
    dishes: all,
    locale: locale as "ka" | "en" | "ru",
    history,
    serviceFeePercent: fee,
  };
  const local =
    buildLocalChefPairingReply({ ...input, dishes }) ||
    buildLocalChefFactReply(input) ||
    buildLocalChefConstraintReply({ ...input, dishes }) ||
    buildLocalChefCategoryReply(input) ||
    buildLocalChefRecommendReply(input);
  if (local) {
    return {
      locale,
      path: "local",
      spoken: local.split(/DISH_IDS:/i)[0].trim(),
      calls: 0,
      input: 0,
      output: 0,
      model: "",
      usd: 0,
      source: "local",
    };
  }
  const route = routeChefModel(message);
  const lite = route === "lite";
  const fact = lite ? matchNamedDishForFact(dishes, message) : null;
  const focused = fact ? [fact] : pickFocusedDishes(dishes, message, priorIds);
  const system = buildCacheableChefSystemPrompt(
    fixture.restaurant.name,
    all,
    locale as "ka" | "en" | "ru",
    {
      hostId: fixture.restaurant.id,
      serviceFeePercent: fee,
      includeIndex: !lite,
    },
  );
  const turn = buildChefTurnPrompt(
    dishes,
    locale as "ka" | "en" | "ru",
    { serviceFeePercent: fee, activeFilters: [], blockedAllergens: [], cartDishIds: [], noAlcohol: false },
    focused,
    {
      includeCartPairing: !lite,
      includeFilters: !lite,
      guestMessage: message,
    },
  );
  const historyText = history.slice(-4).map((h) => h.content).join("\n");
  const inputTokens = estimate([system, turn, historyText, message].join("\n"));
  const outputTokens = lite ? 120 : 200;
  return {
    locale,
    path: route,
    spoken: "(model — estimated; no live call)",
    calls: 1,
    input: inputTokens,
    output: outputTokens,
    model: lite ? "gemini-3.5-flash-lite" : "gemini-3.6-flash",
    usd: usd(inputTokens, outputTokens, lite),
    source: "estimated",
  };
}

function runScript(label: string, prompts: string[], baselineObs?: Record<string, { input: number; output: number; spoken: string }>) {
  const history: Turn[] = [];
  const rows: Row[] = [];
  prompts.forEach((message, idx) => {
    const result = classify(message, history);
    let row: Row = {
      label,
      turn: idx + 1,
      message,
      path: result.path,
      source: result.source,
      model: result.model,
      calls: result.calls,
      input: result.input,
      output: result.output,
      usd: result.usd,
    };
    if (baselineObs?.[String(idx + 1)] && result.calls) {
      // Keep measured baseline tokens for the recommendation-heavy script's
      // still-paid turns; candidate may change path to local.
      const obs = baselineObs[String(idx + 1)]!;
      if (result.path !== "local") {
        row = {
          ...row,
          source: "baseline_receipt_replay",
          input: obs.input,
          output: obs.output,
          usd: usd(obs.input, obs.output, result.path === "lite"),
        };
      }
    }
    rows.push(row);
    history.push(
      { role: "user", content: message },
      { role: "assistant", content: result.spoken },
    );
  });
  return rows;
}

const recommend = [
  "Plan a dinner for four who want to share a traditional meal.",
  "How much is Duck Breast with Cherry Sauce?",
  "რომელი კერძი მზადდება ნელა და რატომ?",
  "Show me desserts.",
  "What goes with Duck Breast with Cherry Sauce?",
  "Recommend a festive lunch for friends who want contrasting textures.",
];

const factual = [
  "How much is Chicken Wings with Tkemali?",
  "What allergens are in Tarkhuna Lemonade?",
  "What wine goes with it?",
  "One Georgian main and one drink together for 30 GEL or less, before service?",
  "А если теперь всего 1 GEL на двоих?",
  "How much is a bottle of Kindzmarauli? My limit before service is 71 GEL.",
];

const baselineRecommend = [
  { turn: 1, path: "flash", calls: 1, input: 19048, output: 247, usd: 0.01521225, source: "provider_usage" },
  { turn: 2, path: "local", calls: 0, input: 0, output: 0, usd: 0, source: "local" },
  { turn: 3, path: "lite", calls: 1, input: 3373, output: 136, usd: 0.0013519, source: "provider_usage" },
  { turn: 4, path: "local", calls: 0, input: 0, output: 0, usd: 0, source: "local" },
  { turn: 5, path: "local", calls: 0, input: 0, output: 0, usd: 0, source: "local" },
  { turn: 6, path: "flash", calls: 1, input: 19021, output: 187, usd: 0.014967, source: "provider_usage" },
];

const candidateRecommend = runScript("recommend-candidate", recommend, observations);
const candidateFactual = runScript("factual-candidate", factual);

function session(rows: Array<{ calls: number; input: number; output: number; usd: number }>, n: number) {
  const slice = rows.slice(0, n);
  return {
    messages: n,
    calls: slice.reduce((s, r) => s + r.calls, 0),
    input: slice.reduce((s, r) => s + r.input, 0),
    output: slice.reduce((s, r) => s + r.output, 0),
    usd: slice.reduce((s, r) => s + r.usd, 0),
  };
}

const baselineSessions = [1, 3, 6].map((n) => ({ kind: "recommend-baseline", ...session(baselineRecommend, n) }));
const candidateSessions = [1, 3, 6].map((n) => ({ kind: "recommend-candidate", ...session(candidateRecommend, n) }));
const factualSessions = [1, 3, 6].map((n) => ({ kind: "factual-candidate", ...session(candidateFactual, n) }));

const weighted = (sessions: Array<{ messages: number; usd: number; calls: number }>) =>
  0.35 * sessions[0]!.usd + 0.45 * sessions[1]!.usd + 0.2 * sessions[2]!.usd;

const baselineWeighted = weighted(baselineSessions);
const candidateWeighted = weighted(candidateSessions);
const savingsPct =
  baselineWeighted > 0
    ? ((baselineWeighted - candidateWeighted) / baselineWeighted) * 100
    : 0;

// Monthly matrix uses candidate recommendation-heavy mix + factual zero-share note.
const monthDays = 30;
const matrix = [1, 10, 50].flatMap((restaurants) =>
  [10, 30, 100].map((daily) => ({
    restaurants,
    daily,
    monthlyConversations: restaurants * daily * monthDays,
    baselineUSD: restaurants * daily * monthDays * baselineWeighted,
    candidateUSD: restaurants * daily * monthDays * candidateWeighted,
    factualOnlyUSD: 0,
  })),
);

const report = {
  pricing: {
    source: "https://ai.google.dev/gemini-api/docs/pricing",
    checked: "2026-12-03",
    currency: "USD",
    note: "December standard paid rates. Flash doubles on 2027-01-01. No live calls in this comparison.",
  },
  largestDriver:
    "Flash full-catalog INDEX (~14,801 tokens in the baseline receipt) remains the largest paid-input driver for open meal-planning turns. Local fact/budget/pairing/global paths now avoid that call entirely.",
  baselineWeightedUSD: baselineWeighted,
  candidateWeightedUSD: candidateWeighted,
  savingsPct,
  sessions: [...baselineSessions, ...candidateSessions, ...factualSessions],
  turns: [...candidateRecommend, ...candidateFactual],
  monthly: matrix,
};

writeFileSync(root + "cost-compare.json", JSON.stringify(report, null, 2) + "\n");

const csv = [
  "restaurants,daily,monthlyConversations,baselineUSD,candidateUSD,savingsUSD,savingsPct",
  ...matrix.map(
    (row) =>
      `${row.restaurants},${row.daily},${row.monthlyConversations},${row.baselineUSD.toFixed(4)},${row.candidateUSD.toFixed(4)},${(row.baselineUSD - row.candidateUSD).toFixed(4)},${baselineWeighted ? (((row.baselineUSD - row.candidateUSD) / row.baselineUSD) * 100).toFixed(2) : "0"}`,
  ),
].join("\n");
writeFileSync(root + "cost-compare-monthly.csv", csv + "\n");

console.log(
  JSON.stringify(
    {
      baselineWeightedUSD: baselineWeighted,
      candidateWeightedUSD: candidateWeighted,
      savingsPct,
      factualSixUSD: factualSessions[2]?.usd,
      recommendCandidateSix: candidateSessions[2],
    },
    null,
    2,
  ),
);
