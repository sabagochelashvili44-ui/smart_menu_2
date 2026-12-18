import "server-only";

import { formatGel } from "@/lib/menu-copy";
import { isServiceFeeItem } from "@/lib/service-fee";
import { loadRestaurantFeatureState } from "@/lib/restaurant-features-server";
import { sendTelegramMessage, tgEscape } from "@/lib/telegram";

type AlertItem = { dish_id?: string; name?: string; quantity?: number; unit_price?: number; note?: string };

const CALL_TITLES: Record<string, string> = {
  call_waiter: "🔔 მიმტანის გამოძახება",
  clean_table: "🧹 მაგიდის გასუფთავება",
  bill_card: "🧾 ანგარიში — ბარათით",
  bill_cash: "💵 ანგარიში — ნაღდით",
};

export function formatCallAlert(input: {
  restaurantName: string;
  tableNumber: string;
  callType: string;
  items?: AlertItem[];
  appended?: boolean;
}) {
  const title = input.appended ? "➕ დამატებითი შეკვეთა" : (CALL_TITLES[input.callType] ?? CALL_TITLES.call_waiter);
  const lines = [`<b>მაგიდა ${tgEscape(input.tableNumber || "?")}</b> — ${title}`];
  // Only what the waiter brings: the service fee line is not a dish.
  const items = (input.items ?? []).filter(
    (item) => item.name && (item.quantity ?? 0) > 0 && item.unit_price !== 0 && !isServiceFeeItem(item),
  );
  for (const item of items.slice(0, 20)) {
    const note = item.note?.trim() ? ` <i>(${tgEscape(item.note.trim())})</i>` : "";
    lines.push(`• ${item.quantity}× ${tgEscape(String(item.name))}${note}`);
  }
  if (items.length) {
    const sum = items.reduce((total, item) => total + (item.unit_price ?? 0) * (item.quantity ?? 0), 0);
    lines.push(`კერძების ჯამი: ${formatGel(Math.round(sum * 100) / 100)}`);
  }
  if (input.restaurantName) lines.push(`<i>${tgEscape(input.restaurantName)}</i>`);
  return lines.join("\n");
}

export function formatLowRatingAlert(input: {
  restaurantName: string;
  tableNumber: string | null;
  rating: number;
  feedback: string;
}) {
  const where = input.tableNumber ? `მაგიდა ${tgEscape(input.tableNumber)}` : "სტუმარი";
  const stars = "★".repeat(input.rating) + "☆".repeat(Math.max(0, 5 - input.rating));
  const lines = [`⚠️ <b>${where}</b> — დაბალი შეფასება ${stars} (${input.rating}/5)`];
  const note = input.feedback.trim();
  if (note && note !== "—") lines.push(`„${tgEscape(note.slice(0, 600))}“`);
  lines.push("სტუმარი ჯერ კიდევ შეიძლება რესტორანში იყოს — მიდით და დაელაპარაკეთ.");
  if (input.restaurantName) lines.push(`<i>${tgEscape(input.restaurantName)}</i>`);
  return lines.join("\n");
}

export function formatStockOutAlert(input: {
  restaurantName: string;
  dishes: string[];
  ingredients: string[];
}) {
  const lines = ["📦 <b>მარაგი ამოიწურა</b>"];
  if (input.ingredients.length) lines.push(`ინგრედიენტი: ${tgEscape(input.ingredients.slice(0, 10).join(", "))}`);
  lines.push(`მენიუდან დროებით მოიხსნა: ${tgEscape(input.dishes.slice(0, 15).join(", "))}`);
  lines.push("მარაგის შევსების შემდეგ კერძები მენიუში თავისით დაბრუნდება.");
  if (input.restaurantName) lines.push(`<i>${tgEscape(input.restaurantName)}</i>`);
  return lines.join("\n");
}

/** Sends a guest call to the staff chat when the restaurant turned it on. */
export async function notifyWaiterCall(input: {
  restaurantId: string;
  tableNumber: string;
  callType: string;
  items?: AlertItem[];
  appended?: boolean;
}) {
  const state = await loadRestaurantFeatureState(input.restaurantId);
  if (!state.features.telegram_alerts || !state.telegramChatId) return;
  const sent = await sendTelegramMessage(
    state.telegramChatId,
    formatCallAlert({ ...input, restaurantName: state.name }),
  );
  if (!sent.ok) console.error("[staff-alerts] call alert failed", sent.error);
}

export async function notifyLowRating(input: {
  restaurantId: string;
  tableNumber: string | null;
  rating: number;
  feedback: string;
}) {
  const state = await loadRestaurantFeatureState(input.restaurantId);
  if (!state.features.review_alerts || !state.telegramChatId) return;
  const sent = await sendTelegramMessage(
    state.telegramChatId,
    formatLowRatingAlert({ ...input, restaurantName: state.name }),
  );
  if (!sent.ok) console.error("[staff-alerts] rating alert failed", sent.error);
}

export async function notifyStockOut(input: {
  restaurantId: string;
  dishes: string[];
  ingredients: string[];
}) {
  if (!input.dishes.length) return;
  const state = await loadRestaurantFeatureState(input.restaurantId);
  if (!state.features.telegram_alerts || !state.telegramChatId) return;
  const sent = await sendTelegramMessage(
    state.telegramChatId,
    formatStockOutAlert({ ...input, restaurantName: state.name }),
  );
  if (!sent.ok) console.error("[staff-alerts] stock alert failed", sent.error);
}
