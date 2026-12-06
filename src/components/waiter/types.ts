import type { Jsonify } from "@/lib/jsonify";
import type { getTableDetail, getWaiterOverview } from "@/server/services/waiter.service";

export type WaiterOverview = Jsonify<Awaited<ReturnType<typeof getWaiterOverview>>>;
export type WaiterTable = WaiterOverview["tables"][number];
export type WaiterAlertData = WaiterOverview["alerts"][number];
export type TableDetail = Jsonify<Awaited<ReturnType<typeof getTableDetail>>>;
export type TableOrder = NonNullable<TableDetail["session"]>["orders"][number];

export const WAITER_KEYS = {
  overview: ["waiter", "overview"] as const,
  table: (id: string) => ["waiter", "table", id] as const,
};
