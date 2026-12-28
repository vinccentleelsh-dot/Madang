import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { approvedMembers, requireMember, unitLabel } from "@/lib/complex";
import { Badge, Header, PC_COL, PC_SPLIT } from "@/components/ui";
import { CopyButton } from "@/components/CopyButton";
import { cn, shortDate, siteBase } from "@/lib/util";
import { deleteNotice, toggleNoticeShare } from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function NoticePage({ params }: { params: Promise<{ id: string }> }) {
  const { user, complex, member, officer } = await requireMember();
  const { id } = await params;
  const db = await getDb();
  const [n] = await db.select().from(schema.complexNotices).where(and(eq(schema.complexNotices.id, id), eq(schema.complexNotices.complexId, complex.id))).limit(1);
  if (!n || (n.audience === "residents" && !member.resident)) notFound();
  await db.insert(schema.complexNoticeReads).values({ noticeId: id, userId: user.id }).onConflictDoNothing();

  let unread: string[] = [];
  let total = 0;
  if (officer) {
    const members = await approvedMembers(complex.id, { residentsOnly: n.audience === "residents" });
    const reads = new Set((await db.select().from(schema.complexNoticeReads).where(eq(schema.complexNoticeReads.noticeId, id))).map((r) => r.userId));
    const units = await db.select().from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complex.id));
    total = members.length;
    unread = members.filter((x) => !reads.has(x.m.userId)).map((x) => unitLabel(units.find((u) => u.id === x.m.unitId)) || x.nickname);
  }
  const base = siteBase();

  return (
    <>
      <Header title="공지" back="/complex/notices" right={officer ? <Link href={`/complex/notices/${id}/edit`} className="text-[14px] font-semibold text-moss-700">고치기</Link> : undefined} />
      <main className={officer ? PC_SPLIT : "p-4"}>
        <article className={cn(PC_COL, "space-y-3")}>
          <div className="flex gap-1.5">
            {n.pinned && <Badge>고정</Badge>}
            {n.audience === "residents" && <Badge className="bg-sand text-mute">입주 세대</Badge>}
          </div>
          <h2 className="text-[22px] font-display font-semibold leading-snug">{n.title}</h2>
          <p className="text-[13px] text-mute">{shortDate(n.sourceDate ?? n.createdAt)}</p>
          <p className="whitespace-pre-wrap text-[17px] leading-relaxed">{n.body}</p>
        </article>

        {officer && (
          <section className="card space-y-3 p-4 pc:sticky pc:top-24">
            <p className="font-bold">읽음 {total - unread.length} / {total}</p>
            {unread.length > 0 && <p className="text-[14px] text-mute">아직 안 읽음: {unread.join(", ")}</p>}
            <div className="border-t border-line pt-3">
              {n.shareToken ? (
                <>
                  <p className="mb-2 text-[13px] text-mute">로그인 없이 이 공지만 볼 수 있는 링크예요. 단톡방에 붙여 넣으세요.</p>
                  <p className="mb-2 break-all rounded-lg bg-sand px-3 py-2 font-mono text-[12px]">{`${base}/s/n/${n.shareToken}`}</p>
                  <CopyButton text={`${base}/s/n/${n.shareToken}`} label="단톡방 공유 링크 복사" />
                  <form action={toggleNoticeShare.bind(null, id)} className="mt-2 text-center"><button className="text-[13px] text-mute underline">공유 링크 끄기</button></form>
                </>
              ) : (
                <form action={toggleNoticeShare.bind(null, id)}>
                  <button className="btn-soft w-full">단톡방에 공유할 링크 만들기</button>
                  <p className="mt-1 text-[12px] text-mute">링크를 받은 사람은 누구나 이 공지를 볼 수 있어요. 관리비·연락처가 든 공지는 공유하지 마세요.</p>
                </form>
              )}
            </div>
            <form action={deleteNotice.bind(null, id)} className="text-right"><ConfirmButton message={"이 공지를 지울까요?\n모든 세대에서 사라지고 되돌릴 수 없어요."}>공지 지우기</ConfirmButton></form>
          </section>
        )}
      </main>
    </>
  );
}
