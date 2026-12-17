import Link from "next/link";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMember } from "@/lib/complex";
import { Badge, Empty, Header } from "@/components/ui";
import { cn, shortDate } from "@/lib/util";
import { Megaphone } from "lucide-react";
import { SearchField } from "@/components/SearchField";

export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user, complex, member, officer } = await requireMember();
  const { q = "" } = await searchParams;
  const db = await getDb();
  const audience = member.resident ? ["all", "residents"] : ["all"];
  const list = await db
    .select({
      n: schema.complexNotices,
      read: sql<boolean>`exists(select 1 from ${schema.complexNoticeReads} r where r.notice_id = ${schema.complexNotices.id} and r.user_id = ${user.id})`,
    })
    .from(schema.complexNotices)
    .where(and(
      eq(schema.complexNotices.complexId, complex.id),
      inArray(schema.complexNotices.audience, audience),
      q ? sql`(${schema.complexNotices.title} ilike ${"%" + q + "%"} or ${schema.complexNotices.body} ilike ${"%" + q + "%"})` : undefined,
    ))
    .orderBy(desc(schema.complexNotices.pinned), sql`coalesce(${schema.complexNotices.sourceDate}::timestamptz, ${schema.complexNotices.createdAt}) desc`)
    .limit(200);
  return (
    <>
      <Header title="공지" back="/complex" right={officer ? <Link href="/complex/notices/new" className="btn-sm">공지 쓰기</Link> : undefined} />
      <main className="reveal space-y-3 p-4">
        <form><SearchField defaultValue={q} placeholder="공지 검색 (예: 예초기, 비밀번호, 총회)" /></form>
        {list.length === 0 ? (
          <Empty
            icon={Megaphone}
            title={q ? "찾는 공지가 없어요" : "아직 공지가 없어요"}
            action={!q && officer ? { href: "/complex/notices/new", label: "첫 공지 쓰기" } : undefined}
          >
            {q ? "다른 단어로 찾아보세요." : officer ? "공지를 올리면 모든 세대가 읽었는지 확인할 수 있어요." : "운영진이 공지를 올리면 여기서 보여요."}
          </Empty>
        ) : (
          <ul className="card divide-y divide-line">
            {list.map(({ n, read }) => (
              <li key={n.id}>
                <Link href={`/complex/notices/${n.id}`} className="flex items-center gap-2 px-4 py-3.5">
                  {!read && <span className="size-2 shrink-0 rounded-full bg-warn" aria-label="안 읽음" />}
                  {n.pinned && <Badge>고정</Badge>}
                  {n.audience === "residents" && <Badge className="bg-sand text-mute">입주 세대</Badge>}
                  <span className={cn("flex-1 truncate text-[15px]", !read && "font-semibold")}>{n.title}</span>
                  <span className="shrink-0 text-[12px] text-mute">{shortDate(n.sourceDate ?? n.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
