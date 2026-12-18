import "server-only";

/**
 * Minimal Telegram Bot API client. One bot serves every restaurant; each
 * restaurant links its own staff chat. Without TELEGRAM_BOT_TOKEN the
 * feature reports "not configured" and sends nothing.
 */

export function telegramBotToken() {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
}

export function telegramBotUsername() {
  return process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "") || null;
}

export function telegramWebhookSecret() {
  return process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || null;
}

export function isTelegramConfigured() {
  return Boolean(telegramBotToken() && telegramBotUsername());
}

/** Escapes text for Telegram's HTML parse mode. */
export function tgEscape(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function sendTelegramMessage(chatId: string, html: string) {
  const token = telegramBotToken();
  if (!token || !chatId) return { ok: false as const, error: "Telegram is not configured." };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: html.slice(0, 4000),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
    if (!res.ok || !json?.ok) {
      return { ok: false as const, error: json?.description ?? `Telegram ${res.status}` };
    }
    return { ok: true as const, error: null };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Telegram request failed." };
  }
}

let webhookReady = false;

/**
 * Makes sure Telegram sends updates to this deployment. Runs on the server,
 * where the real token lives; cheap after the first success.
 */
export async function ensureTelegramWebhook(appUrl: string) {
  const token = telegramBotToken();
  const secret = telegramWebhookSecret();
  if (!token || !secret) return { ok: false as const, error: "Telegram is not configured." };
  if (webhookReady) return { ok: true as const, error: null };
  const url = `${appUrl.replace(/\/$/, "")}/api/telegram/webhook`;
  const call = async (method: string, body: unknown) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    return (await res.json().catch(() => null)) as
      | { ok?: boolean; description?: string; result?: { url?: string } }
      | null;
  };
  try {
    const info = await call("getWebhookInfo", {});
    if (info?.ok && info.result?.url === url) {
      webhookReady = true;
      return { ok: true as const, error: null };
    }
    const set = await call("setWebhook", { url, secret_token: secret, allowed_updates: ["message"] });
    if (!set?.ok) return { ok: false as const, error: set?.description ?? "setWebhook failed" };
    webhookReady = true;
    return { ok: true as const, error: null };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Telegram request failed." };
  }
}

let cachedBotUsername: string | null = null;

/** The bot's real username, asked from Telegram with the token (env value is only a fallback). */
export async function resolveTelegramBotUsername() {
  if (cachedBotUsername) return cachedBotUsername;
  const token = telegramBotToken();
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(6000) });
    const json = (await res.json().catch(() => null)) as { ok?: boolean; result?: { username?: string } } | null;
    if (json?.ok && json.result?.username) {
      cachedBotUsername = json.result.username;
      return cachedBotUsername;
    }
  } catch {
    // fall through to env
  }
  return telegramBotUsername();
}

export type TelegramStatus = {
  tokenValid: boolean;
  botUsername: string | null;
  envUsernameMatches: boolean;
  webhookUrl: string | null;
  lastError: string | null;
  pending: number;
};

/** What Telegram itself reports about the bot and its webhook. */
export async function telegramStatus(): Promise<TelegramStatus | null> {
  const token = telegramBotToken();
  if (!token) return null;
  const get = async (method: string) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { signal: AbortSignal.timeout(6000) });
    return (await res.json().catch(() => null)) as { ok?: boolean; result?: Record<string, unknown> } | null;
  };
  try {
    const [me, hook] = await Promise.all([get("getMe"), get("getWebhookInfo")]);
    const username = me?.ok ? String(me.result?.username ?? "") || null : null;
    if (username) cachedBotUsername = username;
    const env = (telegramBotUsername() ?? "").toLowerCase();
    const lastErrorDate = Number(hook?.result?.last_error_date ?? 0);
    const recentError = lastErrorDate > 0 && Date.now() / 1000 - lastErrorDate < 24 * 3600;
    return {
      tokenValid: Boolean(me?.ok),
      botUsername: username,
      envUsernameMatches: Boolean(username) && env === username!.toLowerCase(),
      webhookUrl: hook?.ok ? String(hook.result?.url ?? "") || null : null,
      lastError: recentError ? String(hook?.result?.last_error_message ?? "") || null : null,
      pending: Number(hook?.result?.pending_update_count ?? 0),
    };
  } catch {
    return null;
  }
}
