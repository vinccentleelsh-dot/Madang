import Link from "next/link";
import { desc, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { TOOL_ART } from "@/components/art";
import { Empty, Header, Thumb } from "@/components/ui";
import { cn, imgSrc, shortDate } from "@/lib/util";

const STATUS: Record<string, string> = { requested: "수락 기다림", accepted: "수락됨 · 건네받기 전", active: "대여 중", returned: "반납 확인 대기", completed: "완료", declined: "거절됨", cancelled: "취소" };

export default async function RentalsPage() {
  const { user } = await requireHome();
  const db = await getDb();
  const rows = await db
    .select({ r: schema.rentals, tool: schema.tools })
    .from(schema.rentals)
    .innerJoin(schema.tools, eq(schema.tools.id, schema.rentals.toolId))
    .where(or(eq(schema.rentals.borrowerId, user.id), eq(schema.tools.ownerId, user.id)))
    .orderBy(desc(schema.rentals.createdAt));
  return (
    <>
      <Header title="내 대여" back="/neighbors?tab=tools" />
      <main className={cn("reveal space-y-2 p-4", rows.length > 0 && "page-wide pc:grid pc:grid-cols-2 pc:gap-3 pc:space-y-0")}>
        {rows.length === 0 && <Empty art="toolbox" title="아직 대여 기록이 없어요" action={{ href: "/neighbors?tab=tools", label: "근처 장비 보기" }}>이웃 장비를 빌리거나 내 장비를 빌려주면 여기 모여요.</Empty>}
        {rows.map(({ r, tool }) => (
          <Link key={r.id} href={`/neighbors/rentals/${r.id}`} className="card tap flex items-center gap-3 p-3">
            <Thumb src={imgSrc(tool.imageId)} art={TOOL_ART[tool.kind] ?? TOOL_ART.etc} />
            <div className="flex-1">
              <p className="font-semibold">{tool.name}</p>
              <p className="text-[13px] text-mute">
                {r.borrowerId === user.id ? "빌림" : "빌려줌"} · {shortDate(r.startDate)}~{shortDate(r.endDate)}
              </p>
            </div>
            <span className="text-[12px] font-semibold text-ink">{STATUS[r.status]}</span>
          </Link>
        ))}
      </main>
    </>
  );
}
