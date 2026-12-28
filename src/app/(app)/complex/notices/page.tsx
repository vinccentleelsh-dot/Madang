import Link from "next/link";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMember } from "@/lib/complex";
import { Badge, Empty, Header } from "@/components/ui";
import { cn, hasText, shortDate } from "@/lib/util";
import { Megaphone } from "lucide-react";
import { SearchField } from "@/components/SearchField";

export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user, complex, member, officer } = await requireMember();
  const { q = "" } = await searchParams;
  const db = await getDb();
  const audience = member.resident ? ["all", "residents"] : ["all"];
  const rows = await db
    .select({
      n: schema.complexNotices,
      read: sql<boolean>`exists(select 1 from ${schema.complexNoticeReads} r where r.notice_id = ${schema.complexNotices.id} and r.user_id = ${user.id})`,
    })
    .from(schema.complexNotices)
    .where(and(
      eq(schema.complexNotices.complexId, complex.id),
      inArray(schema.complexNotices.audience, audience),
    ))
    .orderBy(desc(schema.complexNotices.pinned), sql`coalesce(${schema.complexNotices.sourceDate}::timestamptz, ${schema.complexNotices.createdAt}) desc`)
    .limit(1000);
  const list = (q ? rows.filter(({ n }) => hasText(q, n.title, n.body)) : rows).slice(0, 200);
  return (
    <>
      <Header title="공지" back="/complex" right={officer ? <Link href="/complex/notices/new" className="btn-sm">공지 쓰기</Link> : undefined} />
      <main className="reveal page-wide space-y-3 p-4">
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
                <Link href={`/complex/notices/${n.id}`} className="flex items-center gap-2 px-4 py-3.5 transition-colors hover:bg-sand/50 pc:px-6 pc:py-4">
                  {!read && <span className="size-2 shrink-0 rounded-full bg-warn" aria-label="안 읽음" />}
                  {n.pinned && <Badge>고정</Badge>}
                  {n.audience === "residents" && <Badge className="bg-sand text-mute">입주 세대</Badge>}
                  <span className={cn("min-w-0 flex-1 truncate text-[15px] pc:flex-none pc:basis-2/5", !read && "font-semibold")}>{n.title}</span>
                  {/* PC에서는 내용 첫머리도 함께 */}
                  <span className="hidden min-w-0 flex-1 truncate text-[14px] text-mute pc:block">{n.body.replace(/\s+/g, " ").slice(0, 120)}</span>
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
