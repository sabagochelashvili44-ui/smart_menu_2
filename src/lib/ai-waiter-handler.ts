import { GoogleGenAI } from "@google/genai";
import { AI_QUOTA_REPLY, checkAiQuota } from "@/lib/ai-quota";
import { chefReplyInWrongLanguage, polishGeorgianGrammar } from "@/lib/ai/waiter";
import { combineChefAbortSignals, throwIfAborted } from "@/lib/chef-abort";
import {
  type ChefBudgetPlan,
  chefStatePromptSummary,
  inferChefSelectedTag,
  isClearlyOffTopicQuestion,
  nextChefConversationState,
  offTopicRefusal,
  parseChefConversationState,
  parseDishIdsFromReply,
  type ChefConversationState,
} from "@/lib/chef-chat-state";
import {
  filterDishesForChefConstraints,
  mergeChefConstraints,
} from "@/lib/chef-constraints";
import { recordAiUsage, usageFromGeminiChunks } from "@/lib/ai-usage";
import {
  buildCacheableChefSystemPrompt,
  buildChefTurnPrompt,
  extractHistoryDishIds,
  pickFocusedDishes,
  type AssistantDish,
  type GuestChatConstraints,
} from "@/lib/ai-assistant";
import {
  filterMenuBySelectedTag,
  loadWaiterMenuDishes,
  loadWaiterRestaurant,
} from "@/lib/ai-waiter-menu";
import {
  buildLocalChefBudgetMenuReply,
  buildLocalChefPlanDrinkReply,
  buildLocalChefCategoryReply,
  buildLocalChefConstraintReply,
  buildLocalChefFactReply,
  buildLocalChefPairingReply,
  buildLocalChefRecommendReply,
  hasPairingIntent,
  lastResolvedDishFromHistory,
  matchNamedDishForFact,
  resolvePairingSubject,
} from "@/lib/chef-local-facts";
import { mentionedMenuDishes } from "@/lib/chef-catalog-facts";
import { buildDishRefCodec } from "@/lib/chef-dish-refs";
import {
  routeChefModel,
  isAcceptableChefReply,
  ensureChefDishIdsTrailer,
  scrubChefInstructionLeak,
} from "@/lib/chat-suggestions";
import { enrichDishesWithPopularity } from "@/lib/dish-popularity";
import { enforceCuratedPairingsInChefReply } from "@/lib/recommendations";
import {
  CHEF_SLOW_RESPONSE_MS,
  hashChefMenuCache,
  peekGeminiMenuCache,
  shouldCreateGeminiMenuCache,
  warmGeminiMenuCache,
} from "@/lib/gemini-menu-cache";
import { chefGuestLocale } from "@/lib/chef-guest-copy";
import { ui } from "@/lib/menu-copy";
import {
  insertOffMenuRequest,
  menuCoversQuery,
  offMenuDishQuery,
} from "@/lib/guest-demand";
import { rateLimitPublicApi, rateLimitRestaurant } from "@/lib/public-api-guard";
import { isUuid } from "@/lib/restaurant-brand";
import { ensureRestaurantAiHost } from "@/lib/restaurant-ai-host";
import { NextResponse } from "next/server";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

/** Hard caps on guest input so one request cannot inflate Gemini cost. */
const MAX_MESSAGE_CHARS = 1_000;
const MAX_HISTORY_TURN_CHARS = 2_000;
const MAX_HISTORY_TURNS = 12;
const MAX_PACKED_MESSAGES = 40;

/** Drops malformed entries and clips content; never trusts client shapes. */
function sanitizeChatMessages(raw: unknown, maxChars: number): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatMessage[] = [];
  for (const item of raw.slice(-MAX_PACKED_MESSAGES)) {
    if (!item || typeof item !== "object") continue;
    const row = item as { role?: unknown; content?: unknown };
    if (row.role !== "user" && row.role !== "assistant") continue;
    if (typeof row.content !== "string") continue;
    const content = row.content.trim().slice(0, maxChars);
    if (!content) continue;
    out.push({ role: row.role, content });
  }
  return out;
}

type MenuContext = {
  restaurantId?: string;
  restaurantName?: string;
  locale?: "ka" | "en" | "ru";
  dishes?: AssistantDish[];
  activeFilters?: string[];
  constraints?: GuestChatConstraints;
  selectedTag?: string;
  sessionId?: string;
  tableId?: string;
  cartDishIds?: string[];
  conversationState?: ChefConversationState;
};

function lastUserMessage(messages: ChatMessage[]) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === "user" && messages[i].content.trim()) {
      return { index: i, content: messages[i].content.trim() };
    }
  }
  return null;
}

function inferSelectedTag(
  message: string,
  selectedTag?: string,
  constraints?: GuestChatConstraints,
) {
  return inferChefSelectedTag({
    message,
    selectedTag,
    vegetarian: constraints?.vegetarian,
    vegan: constraints?.vegan,
  });
}

function detectMessageLocale(
  message: string,
  fallback: "ka" | "en" | "ru",
): "ka" | "en" | "ru" {
  return chefGuestLocale(message, fallback);
}

function waiterPromptContext(body: {
  messages?: ChatMessage[];
  menuContext?: MenuContext;
  activeFilters?: string[];
  message?: string;
  history?: ChatMessage[];
  dishes?: AssistantDish[];
  restaurantId?: string;
  restaurantName?: string;
  locale?: "ka" | "en" | "ru";
  language?: "ka" | "en" | "ru";
  selectedTag?: string;
}) {
  const packedMessages = sanitizeChatMessages(body.messages, MAX_HISTORY_TURN_CHARS);
  const fromMessages = lastUserMessage(packedMessages);
  const localeRaw = body.menuContext?.locale ?? body.locale ?? body.language;
  const uiLocale: "ka" | "en" | "ru" =
    localeRaw === "en" || localeRaw === "ru" ? localeRaw : "ka";
  const history = (
    fromMessages
      ? packedMessages.slice(0, fromMessages.index)
      : sanitizeChatMessages(body.history, MAX_HISTORY_TURN_CHARS)
  ).slice(-MAX_HISTORY_TURNS);
  const message = (
    fromMessages?.content ||
    (typeof body.message === "string" ? body.message.trim() : "")
  ).slice(0, MAX_MESSAGE_CHARS);
  const locale = detectMessageLocale(message, uiLocale);
  const rawActiveFilters = Array.isArray(body.activeFilters)
    ? body.activeFilters
    : Array.isArray(body.menuContext?.activeFilters)
      ? body.menuContext.activeFilters
      : Array.isArray(body.menuContext?.constraints?.activeFilters)
        ? body.menuContext.constraints.activeFilters
        : null;
  const activeFilters = rawActiveFilters
    ? rawActiveFilters.map((f) => String(f).trim()).filter(Boolean)
    : [];
  const rawConstraints = body.menuContext?.constraints;
  const blockedAllergens = rawActiveFilters
    ? activeFilters.filter((tag) =>
        ["gluten", "dairy", "nuts", "eggs", "fish", "shellfish"].includes(tag),
      )
    : (rawConstraints?.blockedAllergens ?? []);
  const cartDishIds = Array.isArray(body.menuContext?.cartDishIds)
    ? body.menuContext.cartDishIds.map((id) => String(id).trim()).filter(Boolean)
    : rawConstraints?.cartDishIds;
  const constraints: GuestChatConstraints = {
    ...rawConstraints,
    cartDishIds,
    activeFilters,
    blockedAllergens,
    vegetarian: rawActiveFilters
      ? activeFilters.includes("vegetarian") || Boolean(rawConstraints?.vegetarian)
      : Boolean(rawConstraints?.vegetarian),
    vegan: rawActiveFilters
      ? activeFilters.includes("vegan") || Boolean(rawConstraints?.vegan)
      : Boolean(rawConstraints?.vegan),
    maxPrice:
      rawActiveFilters && !activeFilters.includes("budget_25")
        ? undefined
        : rawConstraints?.maxPrice,
    partySize:
      rawActiveFilters && !activeFilters.includes("party_2")
        ? undefined
        : rawConstraints?.partySize,
  };
  return {
    message,
    restaurantName:
      body.menuContext?.restaurantName?.trim() ||
      body.restaurantName?.trim() ||
      "",
    locale,
    history,
    constraints,
    restaurantId:
      body.menuContext?.restaurantId?.trim() ||
      body.restaurantId?.trim() ||
      "",
    sessionId: body.menuContext?.sessionId?.trim() || "",
    tableId: body.menuContext?.tableId?.trim() || "",
    selectedTag: inferSelectedTag(
      message,
      body.menuContext?.selectedTag ?? body.selectedTag,
      constraints,
    ),
    conversationState: parseChefConversationState(
      body.menuContext?.conversationState,
    ),
  };
}

const FLASH_MODEL = "gemini-3.6-flash";
const FLASH_FALLBACK_MODEL = "gemini-3.8-flash";
const LITE_MODEL = "gemini-3.5-flash-lite";
const MODEL_TIMEOUT_MS = 22_000;
const GUEST_ERROR = "Failed to generate AI response";

function geminiApiKey() {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ""
  );
}

function guestErrorResponse() {
  return NextResponse.json({ error: GUEST_ERROR }, { status: 200 });
}

type GeminiTurn = {
  role: "user" | "model";
  parts: { text: string }[];
};

type GeminiConfig = {
  systemInstruction?: string;
  cachedContent?: string;
  temperature: number;
  maxOutputTokens: number;
  thinkingConfig?: { thinkingBudget?: number };
  automaticContinuation?: boolean;
  abortSignal?: AbortSignal;
  httpOptions?: {
    timeout?: number;
    retryOptions?: { attempts?: number };
  };
};

type GeminiChunk = {
  text?: string;
  usageMetadata?: unknown;
};

type GeminiModels = {
  generateContentStream?: (args: {
    model: string;
    contents: GeminiTurn[] | string;
    config: GeminiConfig;
  }) => Promise<AsyncIterable<GeminiChunk>>;
  generateContent: (args: {
    model: string;
    contents: GeminiTurn[] | string;
    config: GeminiConfig;
  }) => Promise<GeminiChunk>;
};

function fallbackModelsFor(primary: string) {
  // Cross-model fallback only for hard API failures — never for missing DISH_IDS.
  if (primary === LITE_MODEL) {
    return [FLASH_MODEL, FLASH_FALLBACK_MODEL];
  }
  if (primary === FLASH_MODEL) return [FLASH_FALLBACK_MODEL];
  if (primary === FLASH_FALLBACK_MODEL) return [FLASH_MODEL];
  return [LITE_MODEL, FLASH_MODEL];
}

function maxOutputTokensForRoute(route: "flash" | "lite") {
  // Replies are 2–4 sentences (~150–300 tokens incl. a short-ref DISH_IDS
  // line). The cap stops runaway answers; ensureChefDishIdsTrailer recovers
  // ids if a reply is ever cut, so no second model bill is needed.
  return route === "lite" ? 448 : 512;
}

/** Model sees only the last 3 guest/chef exchanges; older turns are not resent. */
const MODEL_HISTORY_MESSAGES = 6;

const REPLY_LANGUAGE_TAIL: Record<"ka" | "en" | "ru", string> = {
  ka: "[უპასუხე მხოლოდ ქართულად.]",
  en: "[Reply only in English.]",
  ru: "[Отвечай только на русском.]",
};

const REPLY_LANGUAGE_RETRY: Record<"en" | "ru", string> = {
  en: "[Your draft was not in English. The guest wrote in English: write the whole reply in English, with English dish names from the menu.]",
  ru: "[Черновик был не на русском. Гость пишет по-русски: весь ответ на русском, названия блюд из меню по-русски.]",
};

function finalizeChefReply(raw: string) {
  const withIds = ensureChefDishIdsTrailer(raw);
  if (!isAcceptableChefReply(withIds)) return null;
  return scrubChefInstructionLeak(withIds);
}

async function* streamModel(
  modelsApi: GeminiModels,
  model: string,
  contents: GeminiTurn[],
  systemInstruction: string,
  cachedContent?: string,
  maxOutputTokens = 320,
  requestSignal?: AbortSignal,
) {
  throwIfAborted(requestSignal);
  const signal = combineChefAbortSignals(MODEL_TIMEOUT_MS, requestSignal);
  const config: GeminiConfig = {
    temperature: 0.2,
    maxOutputTokens,
    // Lite rejects thinkingBudget: 0 with INVALID_ARGUMENT. Flash accepts it
    // and a zero budget keeps billed completion tokens off the thinking path.
    ...(/lite/i.test(model) ? {} : { thinkingConfig: { thinkingBudget: 0 } }),
    automaticContinuation: true,
    abortSignal: signal,
    httpOptions: {
      timeout: MODEL_TIMEOUT_MS,
      retryOptions: { attempts: 1 },
    },
  };
  if (cachedContent) {
    // Gemini rejects cachedContent + system_instruction / tools on the same
    // generate call (400 INVALID_ARGUMENT). Turn FULL cards must live in contents.
    config.cachedContent = cachedContent;
  } else {
    config.systemInstruction = systemInstruction;
  }
  if (typeof modelsApi.generateContentStream === "function") {
    const stream = await modelsApi.generateContentStream({
      model,
      contents,
      config,
    });
    for await (const chunk of stream) {
      throwIfAborted(signal);
      yield chunk;
    }
    return;
  }
  yield await modelsApi.generateContent({
    model,
    contents,
    config,
  });
}

async function completeChefReply(
  contents: GeminiTurn[],
  systemInstruction: string,
  apiKey: string,
  restaurantId: string,
  onDelta: (text: string) => void,
  primaryModel: string,
  cachedContent?: string | null,
  maxOutputTokens = 320,
  requestSignal?: AbortSignal,
  expandRefs: (text: string) => string = (text) => text,
  locale: "ka" | "en" | "ru" = "ka",
): Promise<{ text: string; model: string; attempts: number }> {
  throwIfAborted(requestSignal);
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: MODEL_TIMEOUT_MS,
      // Permanent provider failures should not auto-amplify beyond our own chain.
      retryOptions: { attempts: 1 },
    },
  });
  const modelsApi = ai.models as unknown as GeminiModels;
  let assembled = "";
  let lastError: unknown = null;
  let attempts = 0;

  async function runModel(
    model: string,
    useCache: boolean,
    emit: boolean,
    turnContents: GeminiTurn[] = contents,
  ) {
    attempts += 1;
    const chunks: GeminiChunk[] = [];
    let text = "";
    let emitted = "";
    for await (const chunk of streamModel(
      modelsApi,
      model,
      turnContents,
      systemInstruction,
      useCache ? cachedContent || undefined : undefined,
      maxOutputTokens,
      requestSignal,
    )) {
      chunks.push(chunk);
      const delta = chunk.text ?? "";
      if (!delta) continue;
      text += delta;
      if (emit) {
        const clean = scrubChefInstructionLeak(text);
        if (clean.startsWith(emitted)) {
          const next = clean.slice(emitted.length);
          if (next) {
            emitted = clean;
            onDelta(next);
          }
        } else {
          // Scrub removed earlier leaked text — do not append a full
          // rewrite (client concatenates deltas). Final SSE result replaces.
          emitted = clean;
        }
      }
    }
    const usage = usageFromGeminiChunks(chunks);
    if (usage) {
      await recordAiUsage({
        restaurantId,
        feature: "chat",
        provider: "gemini",
        model,
        usage,
      });
    }
    // Prompt used short dish refs; parsers downstream expect full UUIDs.
    return expandRefs(text);
  }

  /** One same-model retry when an EN/RU guest got a Georgian reply. */
  async function inGuestLanguage(ok: string) {
    if (locale === "ka" || !chefReplyInWrongLanguage(ok, locale)) return ok;
    const nudged = contents.map((turn) => ({
      role: turn.role,
      parts: turn.parts.map((part) => ({ text: part.text })),
    }));
    const last = nudged[nudged.length - 1];
    if (last?.role === "user") {
      last.parts[0].text = `${last.parts[0].text}\n${REPLY_LANGUAGE_RETRY[locale]}`;
    }
    try {
      const retried = finalizeChefReply(
        await runModel(primaryModel, Boolean(cachedContent), false, nudged),
      );
      if (retried && !chefReplyInWrongLanguage(retried, locale)) return retried;
    } catch (error) {
      console.error("Gemini Failure Details:", error);
    }
    return ok;
  }

  try {
    assembled = await runModel(primaryModel, Boolean(cachedContent), true);
    const ok = finalizeChefReply(assembled);
    if (ok) return { text: await inGuestLanguage(ok), model: primaryModel, attempts };
    // Incomplete/leaky after DISH_IDS recovery: one same-model uncached retry,
    // then accept recovered prose — do NOT cross-bill Lite/Flash.
    if (cachedContent) {
      assembled = await runModel(primaryModel, false, false);
      const uncachedOk = finalizeChefReply(assembled);
      if (uncachedOk) return { text: uncachedOk, model: primaryModel, attempts };
    }
    const forced = finalizeChefReply(ensureChefDishIdsTrailer(assembled));
    if (forced) return { text: forced, model: primaryModel, attempts };
    lastError = new Error("gemini reply incomplete");
    throw lastError;
  } catch (error) {
    lastError = error;
    console.error("Gemini Failure Details:", error);
    if (cachedContent) {
      try {
        assembled = await runModel(primaryModel, false, false);
        const uncached = finalizeChefReply(assembled);
        if (uncached) return { text: uncached, model: primaryModel, attempts };
      } catch (retryError) {
        lastError = retryError;
        console.error("Gemini Failure Details:", retryError);
      }
    }
    const ok = finalizeChefReply(assembled);
    if (ok) return { text: ok, model: primaryModel, attempts };
  }

  // Retries stay silent on the wire; the final SSE `result` replaces any
  // partial/leaky first stream in the client. Cross-model only on hard failures.
  for (const model of fallbackModelsFor(primaryModel)) {
    try {
      const fallbackText = await runModel(model, false, false);
      const ok = finalizeChefReply(fallbackText);
      if (ok) return { text: ok, model, attempts };
    } catch (error) {
      lastError = error;
      console.error("Gemini Failure Details:", error);
    }
  }
  // Never ship truncated / instruction-leak fragments to guests.
  throw lastError ?? new Error(GUEST_ERROR);
}

function sseChunk(payload: unknown) {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

function chefDiagnosticsEnabled() {
  return (
    process.env.CHEF_DIAGNOSTICS === "1" ||
    process.env.NODE_ENV === "development"
  );
}

function logChefTiming(event: {
  path: "local_fact" | "local_recommend" | "gemini" | "empty_menu" | "none_available" | "menu_unavailable";
  duration_ms: number;
  restaurantId: string;
  route?: "flash" | "lite";
  model?: string;
  cached?: boolean;
  attempts?: number;
}) {
  const payload = {
    ...event,
    slow: event.duration_ms >= CHEF_SLOW_RESPONSE_MS,
  };
  if (payload.slow) {
    console.warn("[chef-timing:slow]", JSON.stringify(payload));
  } else {
    console.info("[chef-timing]", JSON.stringify(payload));
  }
}

function emptyMenuReply(locale: "ka" | "en" | "ru") {
  return `${ui[locale].menuEmptyChat}\nDISH_IDS: none`;
}

const menuReadError = {
  en: "I couldn’t load the current menu. Please try again.",
  ru: "Не удалось загрузить актуальное меню. Пожалуйста, попробуйте ещё раз.",
  ka: "მენიუს ჩატვირთვა ვერ მოხერხდა. გთხოვთ, სცადოთ ხელახლა.",
};
const noneAvailable = {
  en: "There are dishes on the menu, but none are currently available to order.",
  ru: "В меню есть блюда, но сейчас ни одно из них нельзя заказать.",
  ka: "მენიუში კერძები არის, მაგრამ ამჟამად ვერცერთს ვერ შეუკვეთავთ.",
};

function buildConversationTurns(
  history: ChatMessage[],
  message: string,
): GeminiTurn[] {
  const turns: GeminiTurn[] = [];
  for (const item of history.slice(-MODEL_HISTORY_MESSAGES)) {
    const text = item.content.trim();
    if (!text) continue;
    const role: "user" | "model" =
      item.role === "assistant" ? "model" : "user";
    const prev = turns[turns.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${text}`;
    } else {
      turns.push({ role, parts: [{ text }] });
    }
  }
  while (turns.length && turns[0].role === "model") {
    turns.shift();
  }
  const prev = turns[turns.length - 1];
  if (prev && prev.role === "user") {
    prev.parts[0].text = `${prev.parts[0].text}\n${message}`;
  } else {
    turns.push({ role: "user", parts: [{ text: message }] });
  }
  return turns;
}

/** When explicit cache holds rules+INDEX, attach turn FULL cards in contents. */
function withCachedTurnCards(
  contents: GeminiTurn[],
  turnPrompt: string,
): GeminiTurn[] {
  const block = turnPrompt.trim();
  if (!block) return contents;
  const cloned = contents.map((turn) => ({
    role: turn.role,
    parts: turn.parts.map((part) => ({ text: part.text })),
  }));
  const last = cloned[cloned.length - 1];
  if (last?.role === "user") {
    last.parts[0].text = `${block}\n\nGUEST:\n${last.parts[0].text}`;
    return cloned;
  }
  cloned.push({ role: "user", parts: [{ text: `${block}\n\nGUEST:` }] });
  return cloned;
}

export async function handleAiWaiterPost(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  try {
    const ctx = waiterPromptContext(
      (body ?? {}) as {
        messages?: ChatMessage[];
        menuContext?: MenuContext;
        activeFilters?: string[];
        message?: string;
        history?: ChatMessage[];
        dishes?: AssistantDish[];
        restaurantName?: string;
        locale?: "ka" | "en" | "ru";
        selectedTag?: string;
      },
    );
    if (!ctx.message) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 },
      );
    }
    if (!ctx.restaurantId || !isUuid(ctx.restaurantId)) {
      return NextResponse.json(
        { error: "Restaurant is required." },
        { status: 400 },
      );
    }
    if (ctx.tableId && !isUuid(ctx.tableId)) {
      return NextResponse.json({ error: "Invalid table." }, { status: 400 });
    }

    // Per table (guests share the venue's NAT IP) plus a venue-wide ceiling
    // so rotating table ids cannot multiply Gemini spend.
    const limited = await rateLimitPublicApi(
      request,
      "ai-waiter",
      ctx.restaurantId,
      12,
      { scope: ctx.tableId || ctx.sessionId.slice(0, 64) || null },
    );
    if (!limited.ok) return limited.response;
    const venueLimited = await rateLimitRestaurant("ai-waiter", ctx.restaurantId, 120);
    if (!venueLimited.ok) return venueLimited.response;

    // Unknown restaurant: a plain 404 before the stream opens (once streaming,
    // the status is already 200). A read failure still goes to the stream's
    // retryable MENU_UNAVAILABLE path.
    const knownRestaurant = await loadWaiterRestaurant(ctx.restaurantId).catch(() => null);
    if (knownRestaurant && !knownRestaurant.name) {
      return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        controller.enqueue(encoder.encode(": connected\n\n"));
        const turnStartedAt = Date.now();
        const requestSignal = request.signal;
        requestSignal.addEventListener(
          "abort",
          () => {
            try {
              controller.close();
            } catch {
              // Stream already closed.
            }
          },
          { once: true },
        );
        try {
          throwIfAborted(requestSignal);
          const host = await ensureRestaurantAiHost(ctx.restaurantId);
          const hostId = host?.restaurantId || ctx.restaurantId;
          let restaurant: Awaited<ReturnType<typeof loadWaiterRestaurant>>;
          let dishes: AssistantDish[];
          try {
            [restaurant, dishes] = await Promise.all([
              knownRestaurant ?? loadWaiterRestaurant(ctx.restaurantId),
              loadWaiterMenuDishes(ctx.restaurantId),
            ]);
          } catch (error) {
            console.error("[ai-waiter] menu fetch failed", error);
            logChefTiming({ path: "menu_unavailable", duration_ms: Date.now() - turnStartedAt, restaurantId: ctx.restaurantId });
            controller.enqueue(encoder.encode(sseChunk({
              error: menuReadError[ctx.locale], code: "MENU_UNAVAILABLE", retryable: true, done: true,
            })));
            return;
          }
          const available = dishes.filter((dish) => dish.is_available !== false);
          const availableIds = available
            .map((dish) => dish.id?.trim() ?? "")
            .filter(Boolean);
          if (available.length) {
            const miss = offMenuDishQuery(ctx.message, { requireAsk: true });
            if (miss && !menuCoversQuery(available, miss)) {
              void insertOffMenuRequest({
                restaurantId: ctx.restaurantId,
                tableId: ctx.tableId,
                sessionId: ctx.sessionId,
                source: "chat",
                query: miss,
              });
            }
          }
          if (!available.length) {
            const path = dishes.length ? "none_available" : "empty_menu";
            const empty = dishes.length
              ? `${noneAvailable[ctx.locale]}\nDISH_IDS: none`
              : emptyMenuReply(ctx.locale);
            const duration_ms = Date.now() - turnStartedAt;
            logChefTiming({
              path,
              duration_ms,
              restaurantId: ctx.restaurantId,
            });
            controller.enqueue(encoder.encode(sseChunk({ text: empty })));
            controller.enqueue(
              encoder.encode(
                sseChunk({
                  result: empty,
                  menuState: path,
                  done: true,
                  availableIds: [],
                  ...(chefDiagnosticsEnabled()
                    ? {
                        meta: {
                          path,
                          duration_ms,
                        },
                      }
                    : {}),
                }),
              ),
            );
            return;
          }

          dishes = await enrichDishesWithPopularity(ctx.restaurantId, dishes);
          const orderable = dishes.filter((dish) => dish.is_available !== false);
          const tagged = filterMenuBySelectedTag(orderable, ctx.selectedTag);

          const serviceFeePercent = restaurant.percent;
          const restaurantName = restaurant.name || "this restaurant";
          const merged = mergeChefConstraints({
            message: ctx.message,
            previous: {
              blockedAllergens: [
                ...(ctx.conversationState.activeAllergens ?? []),
                ...(ctx.constraints?.blockedAllergens ?? []),
              ],
              vegetarian:
                ctx.conversationState.activeDiet === "vegetarian" ||
                ctx.conversationState.activeDiet === "vegan" ||
                ctx.conversationState.activeDiet === "fasting" ||
                Boolean(ctx.constraints?.vegetarian),
              vegan:
                ctx.conversationState.activeDiet === "vegan" ||
                Boolean(ctx.constraints?.vegan),
              maxPrice:
                ctx.constraints?.maxPrice ??
                ctx.conversationState.activeMaxPrice ??
                undefined,
              partySize:
                ctx.constraints?.partySize ??
                ctx.conversationState.activePartySize ??
                undefined,
              noAlcohol: ctx.constraints?.noAlcohol,
              serviceFeePercent,
            },
            blockedAllergens: ctx.constraints?.blockedAllergens,
            vegetarian: ctx.constraints?.vegetarian,
            vegan: ctx.constraints?.vegan,
            maxPrice: ctx.constraints?.maxPrice,
            partySize: ctx.constraints?.partySize,
            noAlcohol: ctx.constraints?.noAlcohol,
            serviceFeePercent,
          });
          const constrainedTagged = filterDishesForChefConstraints(
            tagged,
            merged,
          );
          const constrainedOrderable = filterDishesForChefConstraints(
            orderable,
            merged,
          );
          const emitLocal = (
            reply: string,
            path: "local_fact" | "local_recommend",
            extra?: Record<string, unknown>,
            budgetPlan?: ChefBudgetPlan | null,
          ) => {
            const duration_ms = Date.now() - turnStartedAt;
            logChefTiming({
              path,
              duration_ms,
              restaurantId: ctx.restaurantId,
              route: path === "local_fact" ? "lite" : "flash",
              cached: false,
            });
            const conversationState = nextChefConversationState({
              previous: ctx.conversationState,
              constraints: merged,
              reply,
              message: ctx.message,
              subjectDishId: parseDishIdsFromReply(reply)[0] ?? null,
              budgetPlan,
            });
            controller.enqueue(encoder.encode(sseChunk({ text: reply })));
            controller.enqueue(
              encoder.encode(
                sseChunk({
                  result: reply,
                  done: true,
                  availableIds,
                  conversationState,
                  ...(chefDiagnosticsEnabled()
                    ? {
                        meta: {
                          path,
                          duration_ms,
                          route: path === "local_fact" ? "lite" : "flash",
                          model: null,
                          cached: false,
                          ...extra,
                        },
                      }
                    : {}),
                }),
              ),
            );
          };

          if (isClearlyOffTopicQuestion(ctx.message)) {
            emitLocal(offTopicRefusal(ctx.locale), "local_fact", {
              offTopic: true,
            });
            return;
          }

          const priorIds = ctx.conversationState.lastReturnedDishIds.length
            ? ctx.conversationState.lastReturnedDishIds
            : (() => {
                const fromTrailers = extractHistoryDishIds(ctx.history);
                if (fromTrailers.length) return fromTrailers;
                const spoken = lastResolvedDishFromHistory(tagged, ctx.history);
                return spoken?.id ? [String(spoken.id)] : [];
              })();
          // The client sends spoken text only (no DISH_IDS), so recover the
          // dishes named earlier in the chat. Newest turns first; this keeps
          // "why does it pair?" follow-ups on the dishes actually discussed.
          const focusPriorIds = (() => {
            const ids = priorIds.map((id) => String(id).toLowerCase());
            const nameKey = (dish?: AssistantDish) =>
              String(dish?.name ?? "").trim().toLowerCase();
            const byId = new Map(
              tagged.map((dish) => [String(dish.id ?? "").toLowerCase(), dish] as const),
            );
            // Same-named items (two "საფერავი" pours) are ambiguous in text:
            // keep the one the chat already resolved, skip its namesakes.
            const names = new Set(ids.map((id) => nameKey(byId.get(id))).filter(Boolean));
            for (let i = ctx.history.length - 1; i >= 0 && i >= ctx.history.length - 8; i -= 1) {
              for (const dish of mentionedMenuDishes(tagged, ctx.history[i]?.content ?? "")) {
                const id = String(dish.id ?? "").toLowerCase();
                const key = nameKey(dish);
                if (!id || ids.includes(id) || (key && names.has(key))) continue;
                ids.push(id);
                if (key) names.add(key);
              }
            }
            return ids;
          })();
          // Pairing before facts/Gemini — never stream an invented companion answer.
          const localPairing = buildLocalChefPairingReply({
            message: ctx.message,
            // Full menu: "ღვინო მირჩიე მწვადს" infers the meat tag, which would
            // drop the curated wine from a tag-filtered list.
            dishes: orderable,
            locale: ctx.locale,
            history: ctx.history,
            constraints: merged,
            state: ctx.conversationState,
          });
          if (localPairing) {
            emitLocal(localPairing, "local_recommend", { pairing: true });
            return;
          }

          // Guest picked a drink type after a budget plan's offer.
          const planDrink = buildLocalChefPlanDrinkReply({
            message: ctx.message,
            dishes: constrainedOrderable,
            locale: ctx.locale,
            state: ctx.conversationState,
            constraints: merged,
          });
          if (planDrink) {
            emitLocal(planDrink.reply, "local_recommend", { planDrink: true }, planDrink.plan);
            return;
          }
          const localFact = buildLocalChefFactReply({
            message: ctx.message,
            dishes,
            locale: ctx.locale,
            serviceFeePercent,
            constraints: merged,
            state: ctx.conversationState,
          });
          if (localFact) {
            emitLocal(localFact, "local_fact");
            return;
          }
          const localConstraint = buildLocalChefConstraintReply({
            message: ctx.message,
            dishes: constrainedOrderable,
            locale: ctx.locale,
            history: ctx.history,
            serviceFeePercent,
            constraints: merged,
            state: ctx.conversationState,
          });
          if (localConstraint) {
            emitLocal(localConstraint, "local_fact", { constraint: true });
            return;
          }
          let budgetPlan: ChefBudgetPlan | null = null;
          const localBudgetMenu = buildLocalChefBudgetMenuReply({
            message: ctx.message,
            dishes: constrainedOrderable,
            locale: ctx.locale,
            serviceFeePercent,
            constraints: merged,
            state: ctx.conversationState,
            onPlan: (plan) => {
              budgetPlan = plan;
            },
          });
          if (localBudgetMenu) {
            emitLocal(localBudgetMenu, "local_recommend", { budgetMenu: true }, budgetPlan);
            return;
          }
          const localCategory = buildLocalChefCategoryReply({
            message: ctx.message,
            dishes: constrainedTagged,
            locale: ctx.locale,
            constraints: merged,
          });
          if (localCategory) {
            emitLocal(localCategory, "local_recommend", { category: true });
            return;
          }
          const localRecommend = buildLocalChefRecommendReply({
            message: ctx.message,
            dishes: constrainedTagged,
            locale: ctx.locale,
            priorIds,
            constraints: merged,
          });
          if (localRecommend) {
            emitLocal(localRecommend, "local_recommend");
            return;
          }

          const apiKey = geminiApiKey();
          if (!apiKey) {
            console.error(
              "Gemini Failure Details:",
              new Error("GEMINI_API_KEY is missing"),
            );
            controller.enqueue(
              encoder.encode(sseChunk({ error: GUEST_ERROR })),
            );
            return;
          }

          // Super admin token limits: local answers above stay free and keep
          // working; only questions that need Gemini get a polite fallback.
          const quota = await checkAiQuota(ctx.restaurantId);
          if (!quota.allowed) {
            console.warn("[ai-quota] limit reached", {
              restaurantId: ctx.restaurantId,
              reason: quota.reason,
              usedToday: quota.usedToday,
              usedWeek: quota.usedWeek,
            });
            emitLocal(AI_QUOTA_REPLY[ctx.locale] ?? AI_QUOTA_REPLY.ka, "local_fact", {
              quota: quota.reason,
            });
            return;
          }

          const route = routeChefModel(ctx.message);
          const primaryModel = route === "lite" ? LITE_MODEL : FLASH_MODEL;
          const factDish =
            route === "lite"
              ? matchNamedDishForFact(constrainedTagged, ctx.message)
              : null;
          const focusedBase =
            factDish != null
              ? [factDish]
              : pickFocusedDishes(constrainedTagged, ctx.message, focusPriorIds);
          // Always keep cart dishes in FULL cards so pairs_with companions are visible.
          const cartFocusIds = new Set(
            (ctx.constraints?.cartDishIds ?? [])
              .map((id) => String(id).trim().toLowerCase())
              .filter(Boolean),
          );
          const focused = (() => {
            if (!cartFocusIds.size) return focusedBase;
            const byId = new Map(
              constrainedTagged
                .filter((dish) => dish.id)
                .map((dish) => [String(dish.id).toLowerCase(), dish] as const),
            );
            const merged = [...focusedBase];
            const used = new Set(
              merged
                .map((dish) => String(dish.id ?? "").toLowerCase())
                .filter(Boolean),
            );
            for (const id of cartFocusIds) {
              const dish = byId.get(id);
              if (!dish || used.has(id)) continue;
              merged.unshift(dish);
              used.add(id);
            }
            return merged;
          })();
          const wantsVegOrFasting =
            /ვეგეტარ|სამარხვ|მარხვ|vegetarian|vegan|fasting|вегетариан|постн|постан|веган/i.test(
              ctx.message,
            );
          const wantsVegetarianWord =
            /ვეგეტარ|vegetarian|вегетариан/i.test(ctx.message);
          const wantsVeganOnly =
            /ვეგან|vegan|სამარხვ|მარხვ|fasting|постн|постан/i.test(
              ctx.message,
            ) && !wantsVegetarianWord;
          const constraints = {
            ...ctx.constraints,
            serviceFeePercent,
            blockedAllergens: merged.blockedAllergens,
            maxPrice: merged.maxPrice,
            partySize: merged.partySize,
            vegetarian:
              Boolean(merged.vegetarian) || wantsVegOrFasting,
            // "სამარხვო ან ვეგეტარიანული" must not force vegan (excludes cream soups).
            vegan: Boolean(merged.vegan) || wantsVeganOnly,
            noAlcohol:
              Boolean(merged.noAlcohol) || wantsVegOrFasting,
          };
          // Both routes share one cached system prompt with the grouped INDEX.
          // (Lite used to get a second, per-line compact index in the turn
          // prompt as well: ~15k duplicate tokens on every lite call.)
          const includeIndex = true;
          const refs = buildDishRefCodec(dishes.map((dish) => dish.id));
          const stateSummary = chefStatePromptSummary(
            ctx.conversationState,
            merged,
          );
          const cacheable = refs.compress(buildCacheableChefSystemPrompt(
            restaurantName,
            dishes,
            ctx.locale,
            {
              hostId,
              serviceFeePercent,
              includeIndex,
            },
          ));
          const turnPrompt = refs.compress(buildChefTurnPrompt(
            constrainedTagged,
            ctx.locale,
            constraints,
            focused,
            route === "lite"
              ? {
                  includeCartPairing: false,
                  includeFilters: true,
                  conversationState: stateSummary,
                  guestMessage: ctx.message,
                }
              : {
                  guestMessage: ctx.message,
                  conversationState: stateSummary,
                },
          ));
          const menuHash = hashChefMenuCache({
            restaurantName,
            serviceFeePercent,
            dishes,
          });
          const cachedName = peekGeminiMenuCache({
            restaurantId: ctx.restaurantId,
            locale: ctx.locale,
            model: primaryModel,
            hash: menuHash,
          });
          // Warm remote cache in background when large enough; never block reply.
          if (shouldCreateGeminiMenuCache(cacheable)) {
            warmGeminiMenuCache({
              restaurantId: ctx.restaurantId,
              locale: ctx.locale,
              model: primaryModel,
              hash: menuHash,
              systemInstruction: cacheable,
            });
          }
          // The language reminder goes after the guest's words, where the
          // model weighs it most; the long cached prompt has Georgian examples.
          const turnContents = buildConversationTurns(
            ctx.history,
            `${ctx.message}\n\n${REPLY_LANGUAGE_TAIL[ctx.locale]}`,
          );
          // Always keep full system text for uncached retries. When the
          // generate call uses cachedContent, streamModel omits
          // system_instruction (Gemini 400 otherwise) and FULL cards ride in
          // contents via withCachedTurnCards.
          const systemForGenerate = `${cacheable}\n${turnPrompt}`;
          const generateContents = cachedName
            ? withCachedTurnCards(turnContents, turnPrompt)
            : turnContents;

          const completed = await completeChefReply(
            generateContents,
            systemForGenerate,
            apiKey,
            ctx.restaurantId,
            (delta) => {
              controller.enqueue(encoder.encode(sseChunk({ text: delta })));
            },
            primaryModel,
            cachedName,
            maxOutputTokensForRoute(route),
            requestSignal,
            refs.expand,
            ctx.locale,
          );
          const duration_ms = Date.now() - turnStartedAt;
          logChefTiming({
            path: "gemini",
            duration_ms,
            restaurantId: ctx.restaurantId,
            route,
            model: completed.model,
            cached: Boolean(cachedName),
            attempts: completed.attempts,
          });
          if (!completed.text.trim()) {
            controller.enqueue(
              encoder.encode(sseChunk({ error: GUEST_ERROR })),
            );
          } else {
            const cartIds = ctx.constraints?.cartDishIds ?? [];
            const pairingTurn = hasPairingIntent(ctx.message, ctx.history);
            const pairingSubject = pairingTurn
              ? resolvePairingSubject(
                  tagged,
                  ctx.message,
                  ctx.history,
                  ctx.conversationState,
                )
              : null;
            const recommendTurn =
              pairingTurn ||
              /recommend|suggest|მირჩი|посовет|what else|სხვა/i.test(ctx.message);
            let replyText = completed.text;
            if (pairingTurn && pairingSubject) {
              replyText = enforceCuratedPairingsInChefReply({
                text: completed.text,
                cartIds,
                subjectDishId: String(pairingSubject.id ?? ""),
                clearWhenEmpty: true,
                noAlcohol: Boolean(constraints.noAlcohol),
                locale: ctx.locale,
                allowRewrite: true,
                dishes: dishes.map((dish) => ({
                  id: String(dish.id ?? ""),
                  category_id: "",
                  name: dish.name,
                  price: Number(dish.price) || 0,
                  image_url: null,
                  is_available: dish.is_available !== false,
                  description: dish.description,
                  ingredients: dish.ingredients,
                  wine_pairing: dish.wine_pairing,
                  pairing_dish_ids: dish.pairing_dish_ids,
                  category: dish.category ?? "",
                })),
              });
            } else if (recommendTurn) {
              replyText = enforceCuratedPairingsInChefReply({
                text: completed.text,
                cartIds,
                lastAddedId: cartIds[cartIds.length - 1] ?? null,
                noAlcohol: Boolean(constraints.noAlcohol),
                locale: ctx.locale,
                allowRewrite: true,
                dishes: dishes.map((dish) => ({
                  id: String(dish.id ?? ""),
                  category_id: "",
                  name: dish.name,
                  price: Number(dish.price) || 0,
                  image_url: null,
                  is_available: dish.is_available !== false,
                  description: dish.description,
                  ingredients: dish.ingredients,
                  wine_pairing: dish.wine_pairing,
                  pairing_dish_ids: dish.pairing_dish_ids,
                  category: dish.category ?? "",
                })),
              });
            }
            const polished = polishGeorgianGrammar(replyText, ctx.locale);
            const conversationState = nextChefConversationState({
              previous: ctx.conversationState,
              constraints: merged,
              reply: polished,
              message: ctx.message,
              subjectDishId:
                pairingSubject?.id ??
                parseDishIdsFromReply(polished)[0] ??
                null,
            });
            controller.enqueue(
              encoder.encode(
                sseChunk({
                  result: polished,
                  done: true,
                  availableIds,
                  conversationState,
                  ...(chefDiagnosticsEnabled()
                    ? {
                        meta: {
                          path: "gemini",
                          duration_ms,
                          route,
                          model: completed.model,
                          cached: Boolean(cachedName),
                          attempts: completed.attempts,
                          maxOutputTokens: maxOutputTokensForRoute(route),
                        },
                      }
                    : {}),
                }),
              ),
            );
          }
        } catch (error) {
          if (requestSignal.aborted) return;
          console.error("Gemini Failure Details:", error);
          controller.enqueue(encoder.encode(sseChunk({ error: GUEST_ERROR })));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    console.error("Gemini Failure Details:", error);
    return guestErrorResponse();
  }
}
