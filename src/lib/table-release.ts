import "server-only";

import { isServiceFeeItem } from "@/lib/service-fee";
import { closeOpenTableCart } from "@/lib/table-cart";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { isMissingArchivedAtColumn } from "@/lib/waiter-calls-query";

/** Same window the guest cart uses: older activity is already a past visit. */
const IDLE_MS = 3 * 60 * 60 * 1000;

export type TableSession = {
  tableId: string;
  /** Dishes in the shared cart (sent and not yet sent). */
  items: number;
  /** Dishes subtotal of the shared cart, service fee excluded. */
  subtotal: number;
  /** Tickets on the kitchen board for this table. */
  tickets: number;
  /** Tickets the kitchen has not accepted yet. */
  unconfirmed: number;
};

type CartLine = { quantity?: number; unit_price?: number; dish_id?: string };

/** Who is sitting where right now, from open carts and live tickets. */
export async function loadTableSessions(restaurantId: string): Promise<TableSession[]> {
  const supabase = createSupabaseAdminClient();
  const since = new Date(Date.now() - IDLE_MS).toISOString();
  const [carts, calls] = await Promise.all([
    supabase
      .from("table_carts")
      .select("table_id, lines, updated_at")
      .eq("restaurant_id", restaurantId)
      .is("closed_at", null)
      .gte("updated_at", since),
    supabase
      .from("waiter_calls")
      .select("table_id, status, archived_at, created_at")
      .eq("restaurant_id", restaurantId)
      .in("status", ["open", "acknowledged"])
      .is("archived_at", null)
      .gte("created_at", since),
  ]);

  const byTable = new Map<string, TableSession>();
  const session = (tableId: string) => {
    let row = byTable.get(tableId);
    if (!row) {
      row = { tableId, items: 0, subtotal: 0, tickets: 0, unconfirmed: 0 };
      byTable.set(tableId, row);
    }
    return row;
  };

  for (const cart of carts.error ? [] : (carts.data ?? [])) {
    const lines = Array.isArray(cart.lines) ? (cart.lines as CartLine[]) : [];
    const dishes = lines.filter((line) => !isServiceFeeItem(line) && Number(line.quantity) > 0);
    if (!dishes.length) continue;
    const row = session(String(cart.table_id));
    for (const line of dishes) {
      row.items += Number(line.quantity) || 0;
      row.subtotal += (Number(line.quantity) || 0) * (Number(line.unit_price) || 0);
    }
    row.subtotal = Math.round(row.subtotal * 100) / 100;
  }
  for (const call of calls.error ? [] : (calls.data ?? [])) {
    if (!call.table_id) continue;
    const row = session(String(call.table_id));
    row.tickets += 1;
    if (call.status === "open") row.unconfirmed += 1;
  }
  return [...byTable.values()];
}

/**
 * The guests left: close the table's shared cart and take its tickets off the
 * board, so the next guests start a new cart and a new kitchen ticket.
 * Accepted orders stay in sales; unaccepted ones were never counted.
 */
export async function releaseTable(restaurantId: string, tableId: string) {
  const supabase = createSupabaseAdminClient();
  const table = await supabase
    .from("tables")
    .select("id")
    .eq("id", tableId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (table.error || !table.data) return { error: "Table not found.", tickets: 0 };

  const archived = await supabase
    .from("waiter_calls")
    .update({ archived_at: new Date().toISOString() })
    .eq("restaurant_id", restaurantId)
    .eq("table_id", tableId)
    .in("status", ["open", "acknowledged"])
    .is("archived_at", null)
    .select("id");
  if (archived.error && !isMissingArchivedAtColumn(archived.error)) {
    return { error: archived.error.message, tickets: 0 };
  }
  await closeOpenTableCart(supabase, restaurantId, tableId);
  return { error: null, tickets: (archived.data ?? []).length };
}
