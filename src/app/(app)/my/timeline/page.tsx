import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { TIMELINE_KINDS } from "@/lib/constants";
import { Badge, Header, PC_SPLIT } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { cn, shortDate, todayKST } from "@/lib/util";
import { addRecord, deleteRecord } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function TimelinePage() {
  const { home } = await requireHome();
  const db = await getDb();
  const list = await db.select().from(schema.timeline).where(eq(schema.timeline.homeId, home.id)).orderBy(desc(schema.timeline.date), desc(schema.timeline.createdAt));
  const byYear = new Map<string, typeof list>();
  for (const t of list) byYear.set(t.date.slice(0, 4), [...(byYear.get(t.date.slice(0, 4)) ?? []), t]);
  return (
    <>
      <Header title="집 기록 타임라인" back="/my" />
      <main className={cn(PC_SPLIT, "reveal")}>
        <form action={addRecord} className="card mb-5 space-y-2 p-4 pc:sticky pc:top-24 pc:order-last pc:mb-0">
          <p className="font-bold">수리·공사·메모 남기기</p>
          <div className="flex flex-wrap gap-1.5">
            {(["repair", "construction", "garden", "note"] as const).map((k, i) => (
              <label key={k} className="chip cursor-pointer has-[:checked]:lacquer has-[:checked]:text-white">
                <input type="radio" name="kind" value={k} defaultChecked={i === 0} className="hidden" />
                {TIMELINE_KINDS[k].label}
              </label>
            ))}
          </div>
          <input name="title" className="input" placeholder="예: 보일러 순환펌프 교체 (경동 A/S)" required />
          <input name="detail" className="input" placeholder="메모 (비용, 업체 연락처 등)" />
          <div className="flex gap-2">
            <input name="date" type="date" className="input" defaultValue={todayKST()} />
            <SubmitButton className="btn-primary shrink-0">남기기</SubmitButton>
          </div>
        </form>
        <div className="space-y-5">
        {[...byYear.entries()].map(([y, items]) => (
          <section key={y}>
            <h2 className="mb-2 font-bold text-mute">{y}년</h2>
            <ol className="relative space-y-3 border-l-2 border-moss-100 pl-4">
              {items.map((t) => (
                <li key={t.id} className="relative">
                  <span className="absolute -left-[23px] top-1.5 size-3 rounded-full border-2 border-white bg-moss-500" />
                  <div className="flex items-center gap-2">
                    <Badge className={TIMELINE_KINDS[t.kind]?.color}>{TIMELINE_KINDS[t.kind]?.label ?? t.kind}</Badge>
                    <span className="text-[12px] text-mute">{shortDate(t.date)}</span>
                    {["repair", "construction", "note"].includes(t.kind) && (
                      <form action={deleteRecord.bind(null, t.id)} className="ml-auto">
                        <ConfirmButton className="text-[12px] text-mute" message="이 기록을 타임라인에서 지울까요? 되돌릴 수 없어요.">지우기</ConfirmButton>
                      </form>
                    )}
                  </div>
                  <p className="mt-0.5 font-semibold">{t.title}</p>
                  {t.detail && <p className="text-[13px] text-mute">{t.detail}</p>}
                </li>
              ))}
            </ol>
          </section>
        ))}
        </div>
      </main>
    </>
  );
}
