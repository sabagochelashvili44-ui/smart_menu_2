import { insertOffMenuRequest, offMenuDishQuery, type OffMenuSource } from "@/lib/guest-demand";
import { rateLimitPublicApi } from "@/lib/public-api-guard";
import { isUuid } from "@/lib/restaurant-brand";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const DEMAND_TIMEOUT_MS = 2_000;

export async function POST(request: Request) {
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as {
      restaurant_id?: string;
      table_id?: string | null;
      session_id?: string;
      source?: string;
      query?: string;
    };

    const restaurantId = body.restaurant_id?.trim() ?? "";
    const limited = await rateLimitPublicApi(request, "demand", restaurantId, 40);
    if (!limited.ok) return limited.response;
    if (!isUuid(restaurantId)) {
      return NextResponse.json({ error: "restaurant_id required" }, { status: 400 });
    }

    const source: OffMenuSource | null =
      body.source === "search" || body.source === "chat" ? body.source : null;
    if (!source) {
      return NextResponse.json({ error: "Invalid source" }, { status: 400 });
    }

    const query = offMenuDishQuery(String(body.query ?? ""));
    if (!query) return NextResponse.json({ ok: true, skipped: true });

    const tableId = body.table_id?.trim() || "";
    if (tableId && !isUuid(tableId)) {
      return NextResponse.json({ error: "Invalid table." }, { status: 400 });
    }

    const saved = await insertOffMenuRequest(
      {
        restaurantId,
        tableId: tableId || null,
        sessionId: body.session_id,
        source,
        query,
      },
      { dedupe: false, timeoutMs: DEMAND_TIMEOUT_MS },
    );
    if (saved && "status" in saved) {
      return NextResponse.json({ error: saved.error }, { status: saved.status });
    }
    return NextResponse.json(saved ?? { ok: true });
  } catch (error) {
    console.error("[demand] request failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Demand could not be saved." }, { status: 503 });
  }
}
