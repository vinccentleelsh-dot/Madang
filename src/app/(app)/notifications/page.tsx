import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { Empty, Header } from "@/components/ui";
import { ago, cn } from "@/lib/util";
import { Bell, Settings } from "lucide-react";
import { PushInvite } from "./PushInvite";

export default async function NotificationsPage() {
  const user = await requireUser();
  const db = await getDb();
  const list = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, user.id)).orderBy(desc(schema.notifications.createdAt)).limit(50);
  // 열어 보면 읽음 처리
  await db.update(schema.notifications).set({ readAt: new Date() }).where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));
  return (
    <>
      <Header
        title="알림"
        back="/home"
        right={
          <Link href="/notifications/settings" className="grid size-10 place-items-center rounded-full transition-colors hover:bg-sand active:bg-sand" aria-label="알림 설정">
            <Settings size={21} strokeWidth={2} aria-hidden />
          </Link>
        }
      />
      <main className="reveal space-y-2 p-4">
        <PushInvite userId={user.id} />
        {list.length === 0 && <Empty icon={Bell} title="아직 알림이 없어요">내 글에 달린 댓글, 공구 대여 요청과 반납, 단지 공지와 가입 승인, 한파와 기한이 다 된 할 일을 여기서 알려 드려요.</Empty>}
        {list.map((n) => (
          <Link key={n.id} href={n.href ?? "#"} className={cn("card tap block p-4", !n.readAt && "bg-sand ring-1 ring-line")}>
            <p className="text-[15px]">{n.title}</p>
            <p className="text-[12px] text-mute">{ago(n.createdAt)}</p>
          </Link>
        ))}
      </main>
    </>
  );
}
