export type WaiterStreamHandlers = {
  onDelta?: (fullText: string) => void;
};

type WaiterStreamState = {
  full: string;
  failed: boolean;
  done: boolean;
  code?: string;
  resolvedDishIds?: string[];
  availableIds?: string[];
  conversationState?: unknown;
};

function asAvailableIds(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  return value.map((id) => String(id).trim()).filter(Boolean);
}

function parseSseEvent(
  part: string,
  state: WaiterStreamState,
  handlers: WaiterStreamHandlers,
) {
  const line = part
    .split("\n")
    .find((row) => row.startsWith("data:"));
  if (!line) return;
  try {
    const json = JSON.parse(line.slice(5).trim()) as {
      text?: string;
      result?: string;
      error?: string;
      done?: boolean;
      code?: string;
      resolvedDishIds?: unknown;
      availableIds?: unknown;
      conversationState?: unknown;
    };
    if (state.failed) return;
    if (json.error) {
      state.failed = true;
      state.code = json.code;
      return;
    }
    if (json.done === true) state.done = true;
    if (Array.isArray(json.resolvedDishIds)) state.resolvedDishIds = asAvailableIds(json.resolvedDishIds);
    const availableIds = asAvailableIds(json.availableIds);
    if (availableIds !== undefined) {
      state.availableIds = availableIds;
    }
    if (json.conversationState) {
      state.conversationState = json.conversationState;
    }
    if (json.text) {
      state.failed = false;
      state.full += json.text;
      handlers.onDelta?.(state.full);
    }
    if (json.result) {
      state.failed = false;
      state.full = json.result;
      handlers.onDelta?.(state.full);
    }
  } catch {
    // Ignore malformed partial frame
  }
}

export async function readAiWaiterReply(
  res: Response,
  handlers: WaiterStreamHandlers = {},
) {
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream") && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const state: WaiterStreamState = { full: "", failed: false, done: false };
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        parseSseEvent(part, state, handlers);
      }
    }
    if (buffer.trim()) {
      for (const part of buffer.split("\n\n")) {
        parseSseEvent(part, state, handlers);
      }
    }
    const result = state.full.trim();
    return {
      ok: Boolean(result) && state.done && !state.failed && res.ok,
      result,
      code: state.code,
      resolvedDishIds: state.resolvedDishIds,
      availableIds: state.availableIds,
      conversationState: state.conversationState,
    };
  }

  const json = (await res.json().catch(() => null)) as {
    result?: string;
    message?: string;
    error?: string;
    code?: string;
    resolvedDishIds?: unknown;
    availableIds?: unknown;
    conversationState?: unknown;
  } | null;
  const result = json?.result?.trim() || json?.message?.trim() || "";
  if (!res.ok || json?.error || !result) {
    return { ok: false, result: "", code: json?.code, availableIds: asAvailableIds(json?.availableIds) };
  }
  handlers.onDelta?.(result);
  return {
    ok: true,
    result,
    resolvedDishIds: asAvailableIds(json?.resolvedDishIds),
    availableIds: asAvailableIds(json?.availableIds),
    conversationState: json?.conversationState,
  };
}
