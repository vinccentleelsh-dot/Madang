import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { STAGES, fundName, requireMember } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { Badge, Empty, Header } from "@/components/ui";
import { cn, shortDate, won } from "@/lib/util";

const STAGE_COLOR: Record<string, string> = {
  proposed: "bg-sand text-mute", quotes: "bg-sky-100 text-sky-800", voting: "bg-amber-100 text-amber-800",
  decided: "bg-moss-100 text-moss-700", doing: "bg-orange-100 text-orange-800", done: "bg-stone-100 text-stone-700", rejected: "bg-stone-100 text-stone-500",
};

export default async function AgendasPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { complex } = await requireMember();
  const { tab = "open" } = await searchParams;
  const db = await getDb();
  const all = await db.select().from(schema.complexAgendas).where(eq(schema.complexAgendas.complexId, complex.id)).orderBy(desc(schema.complexAgendas.createdAt));
  const open = all.filter((a) => ["proposed", "quotes", "voting", "doing"].includes(a.stage));
  const log = all.filter((a) => a.decidedAt).sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
  return (
    <>
      <Header title="안건·결정" back="/complex" right={<Link href="/complex/agendas/new" className="btn-primary !px-3 !py-2 text-[14px]">안건 올리기</Link>} />
      <div className="grid grid-cols-2 border-b border-line bg-paper text-center text-[15px] font-semibold">
        <Link href="/complex/agendas" className={cn("py-3", tab !== "log" ? "border-b-2 border-moss-600 text-moss-700" : "text-mute")}>진행 중 {open.length}</Link>
        <Link href="/complex/agendas?tab=log" className={cn("py-3", tab === "log" ? "border-b-2 border-moss-600 text-moss-700" : "text-mute")}>결정 기록장 {log.length}</Link>
      </div>
      <main className="space-y-2 p-4">
        {tab === "log" ? (
          log.length === 0 ? <Empty icon="📜" title="아직 결정 기록이 없어요">투표를 마치면 결과가 여기 날짜순으로 쌓여요.</Empty> : (
            <ul className="card divide-y divide-line">
              {log.map((a) => (
                <li key={a.id}>
                  <Link href={`/complex/agendas/${a.id}`} className="block px-4 py-3">
                    <p className="text-[12px] text-mute">{shortDate(a.decidedAt)} · {labelOf(STAGES, a.stage)}</p>
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-[13px] text-mute">
                      {a.votesYes != null ? `찬성 ${a.votesYes} · 반대 ${a.votesNo ?? 0} · ` : ""}{a.decision}
                      {a.finalAmount ? ` · ${won(a.finalAmount)}` : a.budget ? ` · 예상 ${won(a.budget)}` : ""}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : open.length === 0 ? (
          <Empty icon="🗳️" title="진행 중인 안건이 없어요">고칠 곳, 살 것, 정할 것을 안건으로 올려 보세요.</Empty>
        ) : (
          open.map((a) => (
            <Link key={a.id} href={`/complex/agendas/${a.id}`} className="card block space-y-1 p-4">
              <Badge className={STAGE_COLOR[a.stage]}>{labelOf(STAGES, a.stage)}</Badge>
              <p className="text-[16px] font-semibold">{a.title}</p>
              <p className="text-[13px] text-mute">{[a.budget && `예상 ${won(a.budget)}`, a.fundKey && fundName(complex, a.fundKey)].filter(Boolean).join(" · ") || "금액·예산 미정"}</p>
            </Link>
          ))
        )}
      </main>
    </>
  );
}
