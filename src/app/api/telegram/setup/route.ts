import { getPublicAppUrl } from "@/lib/app-url";
import { isSuperAdminUser } from "@/lib/super-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { telegramBotToken, telegramWebhookSecret } from "@/lib/telegram";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One-time step after the bot's env vars are set: points Telegram at this
 * deployment's webhook. Super admin only; the token never leaves the server.
 */
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !(await isSuperAdminUser(data.user))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const token = telegramBotToken();
  const secret = telegramWebhookSecret();
  if (!token || !secret) {
    return NextResponse.json(
      { error: "Set TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME and TELEGRAM_WEBHOOK_SECRET first." },
      { status: 400 },
    );
  }
  const url = `${getPublicAppUrl()}/api/telegram/webhook`;
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, secret_token: secret, allowed_updates: ["message"] }),
    signal: AbortSignal.timeout(10000),
  });
  const json = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
  return NextResponse.json({ ok: Boolean(json?.ok), webhook: url, telegram: json?.description ?? null });
}
