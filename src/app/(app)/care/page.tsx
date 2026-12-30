import Link from "next/link";
import { and, eq, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { tasksForMonth } from "@/lib/tasks";
import { CHECKLISTS, seasonOf } from "@/content/season";
import { Art } from "@/components/art";
import { Header } from "@/components/ui";
import { TaskRow } from "@/components/TaskRow";
import { cn, nowKST, todayKST } from "@/lib/util";
import { addCustomTask, toggleCheck } from "./actions";
import { Check, ChevronRight } from "lucide-react";

export default async function CarePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { home } = await requireHome();
  const now = nowKST();
  const { m } = await searchParams;
  const [year, month] = m && /^\d{4}-\d{2}$/.test(m) ? m.split("-").map(Number) : [now.year, now.month];
  const tasks = await tasksForMonth(home, year, month);
  const today = todayKST();
  const season = seasonOf(month);
  const checkYear = month <= 2 ? year - 1 : year; // 겨울(12~2월)은 시작 연도로 묶음
  const prefix = `${season.key}-${checkYear}:`;
  const db = await getDb();
  const checked = new Set(
    (await db.select({ k: schema.checkDone.itemKey }).from(schema.checkDone).where(and(eq(schema.checkDone.homeId, home.id), like(schema.checkDone.itemKey, `${prefix}%`)))).map((r) => r.k),
  );
  const items = CHECKLISTS[season.key];
  const doneCount = items.filter((i) => checked.has(prefix + i.key)).length;
  const months = [-1, 0, 1, 2].map((d) => {
    const dt = new Date(Date.UTC(now.year, now.month - 1 + d, 1));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1 };
  });
  const left = tasks.filter((t) => !t.done).length;

  return (
    <>
      <Header title="집 관리" />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-2 pc:grid-rows-[auto_auto_1fr] pc:items-start pc:gap-x-8 pc:gap-y-10 pc:space-y-0">
        <div className="flex gap-2 pc:col-span-2">
          {months.map((x) => {
            const on = x.y === year && x.m === month;
            return (
              <Link key={`${x.y}-${x.m}`} href={`/care?m=${x.y}-${String(x.m).padStart(2, "0")}`} className={cn(on ? "chip-on" : "chip", "flex-1 justify-center pc:flex-none pc:px-5")}>
                {x.m}월{x.y === now.year && x.m === now.month && " · 이번 달"}
              </Link>
            );
          })}
        </div>

        <section>
          <div className="mb-2 flex items-end justify-between">
            <h2 className="section-title">{month}월 · {season.label} 할 일</h2>
            <span className="text-[13px] text-mute">남은 일 {left}개</span>
          </div>
          <div>
            {tasks.map((t) => <TaskRow key={t.key} t={t} today={today} />)}
            {tasks.length === 0 && <p className="p-4 text-[14px] text-mute">이 달엔 할 일이 없어요.</p>}
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-[14px] font-semibold text-ink">+ 할 일 직접 추가</summary>
            <form action={addCustomTask} className="card mt-2 space-y-2 p-3">
              <input name="title" className="input" placeholder="예: 데크 난간 나사 조이기" required />
              <div className="flex gap-2">
                <input name="dueDate" type="date" className="input" defaultValue={today} />
                <button className="btn-primary shrink-0">추가</button>
              </div>
            </form>
          </details>
          <p className="mt-2 text-[12px] text-mute">완료하면 집 기록 타임라인에 자동으로 남아요. 중부지방 기준이에요.</p>
        </section>

        <section className="pc:col-start-2 pc:row-span-2 pc:row-start-2">
          <div className="mb-2 flex items-end justify-between">
            <h2 className="section-title">{season.label} 점검표</h2>
            <span className="text-[13px] font-semibold text-ink">{doneCount} / {items.length}</span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-sand">
            <div className="solid h-full rounded-full transition-[width] duration-500" style={{ width: `${(doneCount / items.length) * 100}%` }} />
          </div>
          <div className="card divide-y divide-line">
            {items.map((i) => {
              const on = checked.has(prefix + i.key);
              return (
                <form key={i.key} action={toggleCheck.bind(null, prefix + i.key)} className="flex gap-3 px-4 py-3">
                  <button className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border-2 text-white transition-colors", on ? "border-transparent solid" : "border-line bg-white")} aria-label={on ? `${i.title} 점검 취소` : `${i.title} 점검 완료`}>
                    {on && <Check size={15} strokeWidth={3} aria-hidden />}
                  </button>
                  <div className={cn(on && "opacity-60")}>
                    <p className="font-semibold">{i.title}</p>
                    <p className="text-[13px] text-mute">{i.note}</p>
                  </div>
                </form>
              );
            })}
          </div>
        </section>

        <Link href="/my/garden" className="card tap flex items-center gap-3.5 p-5">
          <Art name="leaf" size={44} />
          <span className="flex-1">
            <span className="block font-bold">우리 집 정원</span>
            <span className="text-[13px] text-mute">정원 사진과 심은 식물을 모아 둬요. 식물 돌볼 때가 되면 할 일에 나와요</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
        </Link>
      </main>
    </>
  );
}
