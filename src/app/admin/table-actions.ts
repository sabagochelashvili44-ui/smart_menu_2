"use server";

import { loadTableSessions, releaseTable, type TableSession } from "@/lib/table-release";
import { requireTenantRestaurant } from "@/lib/tenant";
import { revalidatePath } from "next/cache";

export async function loadTableSessionsAction(): Promise<TableSession[]> {
  const access = await requireTenantRestaurant();
  if (!access.user || !access.restaurant) return [];
  return loadTableSessions(access.restaurant.id);
}

/** Any staff member of the restaurant may free a table once the guests leave. */
export async function freeTable(tableId: string) {
  const access = await requireTenantRestaurant();
  if (!access.user || !access.restaurant) return { error: "Unauthorized." };
  const result = await releaseTable(access.restaurant.id, String(tableId ?? "").trim());
  if (result.error) return { error: result.error };
  revalidatePath("/admin/kitchen");
  revalidatePath("/admin");
  return { error: null, tickets: result.tickets };
}
