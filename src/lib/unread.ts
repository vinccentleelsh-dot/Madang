import "server-only";
import { cache } from "react";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** 안 읽은 알림 수와 가장 최근 것의 id (위쪽 메뉴와 홈의 종 모양 단추). 한 번 여는 동안은 한 번만 물어요 */
export const unreadNotifications = cache(async (userId: string) => {
  const db = await getDb();
  const rows = await db
    .select({ id: schema.notifications.id, n: sql<number>`(count(*) over ())::int` })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt)))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(1);
  return { count: rows[0]?.n ?? 0, latest: rows[0]?.id ?? null };
});
