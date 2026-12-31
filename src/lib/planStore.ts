import "server-only";
import { and, asc, eq, ne, sql, sum } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { LOCK_OVERHEAD } from "./drawings";
import { getVault, totalCap } from "./drawingStore";
import type { GardenPlant } from "./gardenPlan";
import { MAX_PLAN, MAX_TRACE } from "./housePlan";

const t = schema.housePlanParts;
type Result<T> = ({ ok: true } & T) | { ok: false; status: number; error: string };
const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export const isPlanPart = (s: string) => /^(plan|trace-[a-z0-9]{1,40})$/.test(s);
/** 한글은 한 글자가 3바이트라 넉넉하게 */
export const partLimit = (part: string) => (part === "plan" ? MAX_PLAN * 2 : MAX_TRACE) + LOCK_OVERHEAD;
/** 층마다 하나씩, 집마다 이만큼까지 */
const MAX_TRACES = 8;

const mine = (homeId: string, part: string) => and(eq(t.homeId, homeId), eq(t.part, part));

/** 그려 둔 그림의 번호. 없으면 0 */
export async function planRev(homeId: string) {
  const db = await getDb();
  const [r] = await db.select({ rev: t.rev }).from(t).where(mine(homeId, "plan")).limit(1);
  return r?.rev ?? 0;
}

/** 그림의 땅에 세울 식물: 기록장에서 이름, 종류, 위치, 수량만 */
export async function plantsForPlan(homeId: string): Promise<GardenPlant[]> {
  const db = await getDb(), p = schema.plants;
  return db.select({ id: p.id, name: p.name, speciesKey: p.speciesKey, location: p.location, quantity: p.quantity }).from(p).where(eq(p.homeId, homeId)).orderBy(asc(p.createdAt)).limit(200);
}

export async function getPlanPart(homeId: string, part: string) {
  const db = await getDb();
  const [r] = await db.select({ data: t.data, rev: t.rev }).from(t).where(mine(homeId, part)).limit(1);
  return r ?? null;
}

/** rev: 고치기 전에 읽은 번호 (처음이면 0). 그 사이 다른 기기에서 고쳤으면 덮어쓰지 않아요. */
export async function savePlanPart(homeId: string, part: string, rev: number, data: Buffer): Promise<Result<{ rev: number }>> {
  if (data.length <= LOCK_OVERHEAD || data.length > partLimit(part)) return fail(413, part === "plan" ? "그림이 너무 커요." : "도면 사진이 너무 커요.");
  if (!(await getVault(homeId))) return fail(409, "도면 암호를 먼저 정해 주세요.");
  const db = await getDb();
  if (part !== "plan") {
    const [all] = await db.select({ plans: sql<number>`coalesce(sum(octet_length(${t.data})), 0)`.mapWith(Number) }).from(t);
    const [files] = await db.select({ n: sum(schema.drawings.size).mapWith(Number) }).from(schema.drawings);
    if (all.plans + (files?.n ?? 0) + data.length > totalCap()) return fail(507, "지금은 서비스의 도면 저장 공간이 가득 찼어요. 나중에 다시 올려 주세요.");
    const rest = await db.select({ part: t.part }).from(t).where(and(eq(t.homeId, homeId), ne(t.part, "plan"), ne(t.part, part)));
    if (rest.length >= MAX_TRACES) return fail(400, `밑그림은 ${MAX_TRACES}개까지 둘 수 있어요.`);
    // 밑에 까는 사진은 통째로 바꾸는 것이라 번호를 따지지 않아요
    const [r] = await db.insert(t).values({ homeId, part, data }).onConflictDoUpdate({ target: [t.homeId, t.part], set: { data, rev: sql`${t.rev} + 1`, updatedAt: new Date() } }).returning({ rev: t.rev });
    return { ok: true, rev: r.rev };
  }
  const [r] = rev
    ? await db.update(t).set({ data, rev: rev + 1, updatedAt: new Date() }).where(and(mine(homeId, part), eq(t.rev, rev))).returning({ rev: t.rev })
    : await db.insert(t).values({ homeId, part, data }).onConflictDoNothing().returning({ rev: t.rev });
  return r ? { ok: true, rev: r.rev } : fail(412, "다른 기기나 창에서 고친 그림이 있어요.");
}

export async function deletePlanPart(homeId: string, part: string) {
  const db = await getDb();
  // 그림을 지우면 밑에 깐 도면도 함께
  await db.delete(t).where(part === "plan" ? eq(t.homeId, homeId) : mine(homeId, part));
}
