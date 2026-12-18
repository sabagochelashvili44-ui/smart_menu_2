import { getPublicAppUrl } from "@/lib/app-url";
import { isSuperAdminUser } from "@/lib/super-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureTelegramWebhook, telegramBotToken, telegramWebhookSecret } from "@/lib/telegram";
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
  const result = await ensureTelegramWebhook(getPublicAppUrl());
  return NextResponse.json({ ok: result.ok, error: result.error });
}
