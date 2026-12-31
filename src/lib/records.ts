import "server-only";
import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "@/lib/auth";
import { parsePlantTask } from "@/lib/plantLog";
import { todayKST } from "@/lib/util";

// 화면과 AI 연결이 함께 쓰는 저장 함수들. 권한 확인은 부르는 쪽에서 끝낸 뒤에 부릅니다.

type NewProduct = Omit<typeof schema.products.$inferInsert, "homeId" | "userId" | "id" | "createdAt">;

/** 제품을 저장하고 집 기록에도 '구매'로 남깁니다. */
export async function insertProduct(home: Home, v: NewProduct) {
  const db = await getDb();
  const purchasedAt = v.purchasedAt ?? todayKST();
  const [p] = await db.insert(schema.products).values({ ...v, purchasedAt, homeId: home.id, userId: home.ownerId }).returning();
  await db.insert(schema.timeline).values({
    homeId: home.id,
    kind: "purchase",
    title: p.name,
    detail: [p.place, p.shop].filter(Boolean).join(" · ") || null,
    refId: p.id,
    date: purchasedAt,
  });
  return p;
}

export async function insertRecord(home: Home, v: { kind: string; title: string; detail: string | null; date: string }) {
  const db = await getDb();
  const [r] = await db.insert(schema.timeline).values({ homeId: home.id, ...v, title: v.title.slice(0, 120) }).returning();
  return r;
}

export async function insertTask(home: Home, v: { title: string; note: string | null; dueDate: string }) {
  const db = await getDb();
  const [t] = await db.insert(schema.customTasks).values({ homeId: home.id, ...v, title: v.title.slice(0, 100) }).returning();
  return t;
}

/** 할 일을 마치고 집 기록에 남깁니다. 식물 할 일은 그 식물의 기록장에도 남습니다. 이미 마친 일이면 false */
export async function finishTask(home: Home, t: { key: string; title: string; area: string }): Promise<boolean> {
  const db = await getDb();
  const rows = await db.insert(schema.taskDone).values({ homeId: home.id, taskKey: t.key }).onConflictDoNothing().returning({ id: schema.taskDone.id });
  if (!rows.length) return false;
  if (await linkPlantLog(home, t.key)) return true;
  await db.insert(schema.timeline).values({ homeId: home.id, kind: t.area === "garden" ? "garden" : "task", title: t.title, refId: t.key, date: todayKST() });
  return true;
}

/** 식물 할 일을 기록장과 잇습니다. 그 달에 이미 적어 둔 같은 일이 있으면 그 기록에 잇고 true (집 기록에 이미 있으니 더 남기지 않음) */
async function linkPlantLog(home: Home, key: string): Promise<boolean> {
  const task = parsePlantTask(key);
  if (!task) return false;
  const db = await getDb();
  const { plants, plantLogs, timeline } = schema;
  const [plant] = await db.select({ id: plants.id }).from(plants).where(and(eq(plants.id, task.plantId), eq(plants.homeId, home.id))).limit(1);
  if (!plant) return false;
  const [y, m] = task.month.split("-").map(Number);
  const last = `${task.month}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}`;
  const [log] = await db
    .select({ id: plantLogs.id })
    .from(plantLogs)
    .where(and(eq(plantLogs.plantId, plant.id), eq(plantLogs.kind, task.kind), isNull(plantLogs.taskKey), gte(plantLogs.date, `${task.month}-01`), lte(plantLogs.date, last)))
    .orderBy(desc(plantLogs.date))
    .limit(1);
  if (!log) {
    await db.insert(plantLogs).values({ plantId: plant.id, homeId: home.id, kind: task.kind, date: todayKST(), taskKey: key }).onConflictDoNothing();
    return false;
  }
  await db.update(plantLogs).set({ taskKey: key }).where(eq(plantLogs.id, log.id));
  const moved = await db.update(timeline).set({ refId: key }).where(and(eq(timeline.homeId, home.id), eq(timeline.refId, log.id))).returning({ id: timeline.id });
  return moved.length > 0;
}

/** 마친 일을 되돌립니다. 기록장에 사진이나 메모를 보탠 기록은 지우지 않고 할 일과의 연결만 끊습니다 */
export async function unfinishTask(home: Home, key: string) {
  const db = await getDb();
  const { plantLogs, taskDone, timeline } = schema;
  await db.delete(taskDone).where(and(eq(taskDone.homeId, home.id), eq(taskDone.taskKey, key)));
  const [log] = await db.select().from(plantLogs).where(and(eq(plantLogs.homeId, home.id), eq(plantLogs.taskKey, key))).limit(1);
  if (log && (log.memo || log.imageIds.length)) {
    await db.update(plantLogs).set({ taskKey: null }).where(eq(plantLogs.id, log.id));
    await db.update(timeline).set({ refId: log.id }).where(and(eq(timeline.homeId, home.id), eq(timeline.refId, key)));
    return;
  }
  if (log) await db.delete(plantLogs).where(eq(plantLogs.id, log.id));
  await db.delete(timeline).where(and(eq(timeline.homeId, home.id), eq(timeline.refId, key)));
}
