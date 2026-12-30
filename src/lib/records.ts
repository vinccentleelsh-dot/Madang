import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "@/lib/auth";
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

/** 할 일을 마치고 집 기록에 남깁니다. 이미 마친 일이면 false */
export async function finishTask(home: Home, t: { key: string; title: string; area: string }): Promise<boolean> {
  const db = await getDb();
  const rows = await db.insert(schema.taskDone).values({ homeId: home.id, taskKey: t.key }).onConflictDoNothing().returning({ id: schema.taskDone.id });
  if (!rows.length) return false;
  await db.insert(schema.timeline).values({ homeId: home.id, kind: t.area === "garden" ? "garden" : "task", title: t.title, refId: t.key, date: todayKST() });
  return true;
}

export async function unfinishTask(home: Home, key: string) {
  const db = await getDb();
  await db.delete(schema.taskDone).where(and(eq(schema.taskDone.homeId, home.id), eq(schema.taskDone.taskKey, key)));
  await db.delete(schema.timeline).where(and(eq(schema.timeline.homeId, home.id), eq(schema.timeline.refId, key)));
}
