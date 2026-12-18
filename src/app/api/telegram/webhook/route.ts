import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { sendTelegramMessage, telegramWebhookSecret, tgEscape } from "@/lib/telegram";
import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TelegramUpdate = {
  message?: {
    text?: string;
    chat?: { id?: number | string; type?: string; title?: string };
  };
};

const LINK_CODE_RE = /^[a-f0-9]{24}$/;

function secretMatches(given: string | null, expected: string) {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Telegram calls this for messages the bot sees. The only command it acts on
 * is "/start <code>" (sent automatically when the owner opens the link from
 * Settings): it links that chat to the restaurant that issued the code.
 */
export async function POST(request: Request) {
  const secret = telegramWebhookSecret();
  if (!secret || !secretMatches(request.headers.get("x-telegram-bot-api-secret-token"), secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const update = (await request.json().catch(() => null)) as TelegramUpdate | null;
  const text = String(update?.message?.text ?? "").trim();
  const chatId = update?.message?.chat?.id;
  const start = text.match(/^\/start(?:@\w+)?\s+(\S+)/i);
  if (!start || chatId == null) return NextResponse.json({ ok: true });

  const code = start[1].toLowerCase();
  if (!LINK_CODE_RE.test(code)) {
    await sendTelegramMessage(String(chatId), "ბმული არასწორია. AltaTab-ის პარამეტრებიდან ახალი ბმული გახსენით.");
    return NextResponse.json({ ok: true });
  }

  const supabase = createSupabaseAdminClient();
  const linked = await supabase
    .from("restaurants")
    .update({ telegram_chat_id: String(chatId), telegram_link_code: null })
    .eq("telegram_link_code", code)
    .select("name")
    .maybeSingle();

  if (linked.error || !linked.data) {
    await sendTelegramMessage(
      String(chatId),
      "ბმულს ვადა გაუვიდა ან უკვე გამოყენებულია. AltaTab-ის პარამეტრებიდან ახალი ბმული გახსენით.",
    );
    return NextResponse.json({ ok: true });
  }

  const name = String((linked.data as { name?: string }).name ?? "");
  await sendTelegramMessage(
    String(chatId),
    `✅ ეს ჩატი დაუკავშირდა რესტორანს <b>${tgEscape(name)}</b>.\nაქ მოვა მიმტანის გამოძახებები, ანგარიშის მოთხოვნები და სხვა შეტყობინებები, რომლებიც პარამეტრებში ჩართეთ.`,
  );
  return NextResponse.json({ ok: true });
}
