import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { Empty, Header } from "@/components/ui";
import { ago, cn } from "@/lib/util";

export default async function NotificationsPage() {
  const user = await requireUser();
  const db = await getDb();
  const list = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, user.id)).orderBy(desc(schema.notifications.createdAt)).limit(50);
  // 열어 보면 읽음 처리
  await db.update(schema.notifications).set({ readAt: new Date() }).where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));
  return (
    <>
      <Header title="알림" back="/home" />
      <main className="space-y-2 p-4">
        {list.length === 0 && <Empty icon="🔔" title="새 알림이 없어요" />}
        {list.map((n) => (
          <Link key={n.id} href={n.href ?? "#"} className={cn("card block p-4", !n.readAt && "border-moss-300 bg-moss-50")}>
            <p className="text-[15px]">{n.title}</p>
            <p className="text-[12px] text-mute">{ago(n.createdAt)}</p>
          </Link>
        ))}
      </main>
    </>
  );
}
