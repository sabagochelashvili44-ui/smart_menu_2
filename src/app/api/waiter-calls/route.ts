import { priceWaiterCallItems } from "@/lib/price-waiter-call-items";
import {
  assertGuestTable,
  rateLimitPublicApi,
} from "@/lib/public-api-guard";
import { canSeeLowRatingAlerts } from "@/lib/staff-role-shared";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import {
  closeCartsForWaiterCalls,
  closeOpenTableCart,
  sendSharedFoodOrder,
} from "@/lib/table-cart";
import { requireTenantApi } from "@/lib/tenant";
import { sanitizeWaiterCallItems } from "@/lib/waiter-call-items";
import {
  archiveAcknowledgedWaiterCalls,
  insertWaiterCall,
  isMissingArchivedAtColumn,
  selectWaiterCalls,
} from "@/lib/waiter-calls-query";
import {
  filterLowRatingCalls,
  isGuestWaiterCallType,
  isWaiterCallType,
  parseWaiterCallType,
  type WaiterCallType,
} from "@/lib/waiter-call-types";
import { serverErrorResponse } from "@/lib/http-error";
import { notifyWaiterCall } from "@/lib/staff-alerts";
import { after, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type WaiterCallItem = {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  note?: string;
};

export type WaiterCall = {
  id: string;
  restaurant_id: string;
  table_id: string;
  table_number: string;
  items: WaiterCallItem[];
  status: string;
  call_type: WaiterCallType;
  created_at: string;
  ready_at?: string | null;
};

/** Lines of the newest batch: what was just added to an open ticket. */
function latestBatch(raw: unknown) {
  const lines = sanitizeWaiterCallItems(raw) ?? [];
  const newest = Math.max(1, ...lines.map((line) => line.batch ?? 1));
  return lines.filter((line) => (line.batch ?? 1) === newest);
}

function toItems(raw: unknown): WaiterCallItem[] {
  return sanitizeWaiterCallItems(raw) ?? [];
}

function toCall(row: Record<string, unknown>): WaiterCall {
  return {
    id: String(row.id),
    restaurant_id: String(row.restaurant_id),
    table_id: String(row.table_id),
    table_number: String(row.table_number ?? ""),
    items: toItems(row.items),
    status: String(row.status ?? "open"),
    call_type: parseWaiterCallType(row.call_type),
    created_at: String(row.created_at),
    ready_at: row.ready_at ? String(row.ready_at) : null,
  };
}

export async function GET() {
  const tenant = await requireTenantApi();
  if (!tenant.ok) return tenant.response;
  const restaurantId = tenant.restaurant.id;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await selectWaiterCalls(supabase, restaurantId);

  if (error) {
    return serverErrorResponse("waiter-calls:list", error, "Could not load calls.");
  }

  const calls = filterLowRatingCalls(
    (data ?? []).map((row) => toCall(row as Record<string, unknown>)),
    canSeeLowRatingAlerts(tenant.staffRole, tenant.isSuperAdmin),
  );


  return NextResponse.json(
    { calls },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    restaurant_id?: string;
    table_id?: string;
    items?: unknown;
    call_type?: unknown;
  } | null;

  const restaurantId = String(body?.restaurant_id ?? "").trim();
  const tableId = String(body?.table_id ?? "").trim();
  const limited = await rateLimitPublicApi(
    request,
    `waiter-calls:${tableId || "-"}`,
    restaurantId,
    30,
  );
  if (!limited.ok) {
    return limited.response;
  }

  const table = await assertGuestTable(restaurantId, tableId);
  if (!table) {
    return NextResponse.json({ error: "Invalid waiter call" }, { status: 400 });
  }

  // A missing type means "call the waiter" (older clients send none); an
  // unknown one is a bad request, not a silent call_waiter.
  const rawType = String(body?.call_type ?? "").trim();
  if (rawType && !isWaiterCallType(rawType)) {
    return NextResponse.json({ error: "Invalid call type." }, { status: 400 });
  }
  const callType = parseWaiterCallType(body?.call_type);
  if (!isGuestWaiterCallType(callType)) {
    return NextResponse.json({ error: "Invalid waiter call" }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();

  // A guest with nothing to order may still just want the waiter.
  let plainCall = false;
  if (callType === "call_waiter") {
    const sent = await sendSharedFoodOrder(table, body?.items);
    if (!sent.missing && sent.error === "Cart is empty.") {
      plainCall = true;
    } else if (!sent.missing) {
      if (sent.error || !sent.call) {
        return NextResponse.json(
          { error: sent.error ?? "Could not call the waiter" },
          {
            status:
              sent.error === "Those dishes are sold out." ||
              sent.error === "Cart is empty."
                ? 400
                : 500,
          },
        );
      }
      const sentCall = toCall(sent.call as Record<string, unknown>);
      const appended = sent.appended === true;
      after(() =>
        notifyWaiterCall({
          restaurantId: table.restaurant_id,
          tableNumber: table.table_number,
          callType,
          // On an appended batch only the new lines are news for the waiter.
          items: appended ? latestBatch((sent.call as Record<string, unknown>).items) : sentCall.items,
          appended,
        }),
      );
      return NextResponse.json({ call: sentCall, appended });
    }
  }

  const items =
    callType === "call_waiter" && !plainCall
      ? await priceWaiterCallItems(table.restaurant_id, body?.items, {
          allowUnavailable: false,
        })
      : [];

  const { data, error } = await insertWaiterCall(supabase, {
    restaurant_id: table.restaurant_id,
    table_id: table.id,
    table_number: table.table_number,
    items,
    status: "open",
    call_type: callType,
  });

  if (error || !data) {
    return serverErrorResponse("waiter-calls:create", error, "Could not call the waiter");
  }

  if (callType === "bill_card" || callType === "bill_cash") {
    await closeOpenTableCart(supabase, table.restaurant_id, table.id);
  }

  const call = toCall(data as Record<string, unknown>);
  after(() =>
    notifyWaiterCall({
      restaurantId: table.restaurant_id,
      tableNumber: table.table_number,
      callType,
      items: call.items,
    }),
  );
  return NextResponse.json({ call });
}

export async function DELETE() {
  const tenant = await requireTenantApi();
  if (!tenant.ok) return tenant.response;
  const restaurantId = tenant.restaurant.id;

  const supabase = createSupabaseAdminClient();

  const archived = await archiveAcknowledgedWaiterCalls(
    supabase,
    restaurantId,
  );

  if (archived.error) {
    if (isMissingArchivedAtColumn(archived.error)) {
      return NextResponse.json({ ok: true, archived: false });
    }
    return serverErrorResponse("waiter-calls:archive", archived.error, "Could not clear calls.");
  }

  await closeCartsForWaiterCalls(
    supabase,
    restaurantId,
    ((archived.data ?? []) as { id: string }[]).map((row) => String(row.id)),
  );

  return NextResponse.json({ ok: true, archived: true });
}
