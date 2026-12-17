import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { Empty, Header } from "@/components/ui";
import { ago, cn } from "@/lib/util";
import { Bell } from "lucide-react";

export default async function NotificationsPage() {
  const user = await requireUser();
  const db = await getDb();
  const list = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, user.id)).orderBy(desc(schema.notifications.createdAt)).limit(50);
  // 열어 보면 읽음 처리
  await db.update(schema.notifications).set({ readAt: new Date() }).where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));
  return (
    <>
      <Header title="알림" back="/home" />
      <main className="reveal space-y-2 p-4">
        {list.length === 0 && <Empty icon={Bell} title="아직 알림이 없어요">내 글에 달린 댓글, 공구 대여 요청과 반납, 단지 공지와 가입 승인을 여기서 알려 드려요.</Empty>}
        {list.map((n) => (
          <Link key={n.id} href={n.href ?? "#"} className={cn("card tap block p-4", !n.readAt && "bg-moss-50 ring-1 ring-moss-200")}>
            <p className="text-[15px]">{n.title}</p>
            <p className="text-[12px] text-mute">{ago(n.createdAt)}</p>
          </Link>
        ))}
      </main>
    </>
  );
}
