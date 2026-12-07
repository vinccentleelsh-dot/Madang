import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "@/lib/auth";
import { nearbyHomes } from "@/lib/neighbors";

/** 내가 볼 수 있는 공구: 동네 모드는 이웃 범위, 단지 모드는 같은 단지 코드 */
export async function visibleTools(home: Home, opts: { kind?: string } = {}) {
  const db = await getDb();
  const near = await nearbyHomes(home);
  const byHome = new Map(near.map((n) => [n.homeId, n]));
  if (!near.length) return [];
  const rows = await db
    .select({
      tool: schema.tools,
      nickname: schema.users.nickname,
      count: sql<number>`(select count(*)::int from ${schema.rentals} r where r.tool_id = ${schema.tools.id} and r.status = 'completed')`,
      late: sql<number>`(select count(*)::int from ${schema.rentals} r where r.tool_id = ${schema.tools.id} and r.returned_at::date > r.end_date)`,
      busy: sql<boolean>`exists(select 1 from ${schema.rentals} r where r.tool_id = ${schema.tools.id} and r.status in ('accepted','active'))`,
    })
    .from(schema.tools)
    .innerJoin(schema.users, eq(schema.users.id, schema.tools.ownerId))
    .where(and(eq(schema.tools.active, true), inArray(schema.tools.homeId, [...byHome.keys()]), opts.kind ? eq(schema.tools.kind, opts.kind) : undefined));
  return rows
    .filter((r) => r.tool.scope !== "complex" || (home.complexCode && byHome.get(r.tool.homeId)?.complexCode === home.complexCode))
    .map((r) => ({ ...r, km: byHome.get(r.tool.homeId)?.km ?? null, village: byHome.get(r.tool.homeId)?.village ?? "", mine: r.tool.homeId === home.id }))
    .sort((a, b) => Number(a.mine) - Number(b.mine) || (a.km ?? 99) - (b.km ?? 99));
}
