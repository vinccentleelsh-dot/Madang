import Link from "next/link";
import { and, asc, desc, eq, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { tasksForMonth } from "@/lib/tasks";
import { CHECKLISTS, seasonOf } from "@/content/season";
import { CARE_LABEL, SPECIES } from "@/content/plants";
import { Header } from "@/components/ui";
import { TaskRow } from "@/components/TaskRow";
import { cn, imgSrc, nowKST, todayKST } from "@/lib/util";
import { addCustomTask, toggleCheck } from "./actions";
import { Camera, Check, TreeDeciduous } from "lucide-react";
import { plantIcon } from "@/components/icons";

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
  const plants = await db.select().from(schema.plants).where(eq(schema.plants.homeId, home.id));
  const spots = await db.select().from(schema.gardenSpots).where(eq(schema.gardenSpots.homeId, home.id)).orderBy(asc(schema.gardenSpots.createdAt));
  const spotPhotos = spots.length
    ? await db
        .select({ spotId: schema.gardenPhotos.spotId, imageId: schema.gardenPhotos.imageId, takenOn: schema.gardenPhotos.takenOn })
        .from(schema.gardenPhotos)
        .where(eq(schema.gardenPhotos.homeId, home.id))
        .orderBy(desc(schema.gardenPhotos.takenOn))
    : [];
  const months = [-1, 0, 1, 2].map((d) => {
    const dt = new Date(Date.UTC(now.year, now.month - 1 + d, 1));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1 };
  });
  const left = tasks.filter((t) => !t.done).length;

  return (
    <>
      <Header title="집 관리" />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-2 pc:grid-rows-[auto_auto_1fr_auto] pc:items-start pc:gap-x-8 pc:gap-y-10 pc:space-y-0">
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
          <div className="card divide-y divide-line">
            {tasks.map((t) => <TaskRow key={t.key} t={t} today={today} />)}
            {tasks.length === 0 && <p className="p-4 text-[14px] text-mute">이 달엔 할 일이 없어요.</p>}
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-[14px] font-semibold text-moss-700">+ 할 일 직접 추가</summary>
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
            <span className="text-[13px] font-semibold text-moss-700">{doneCount} / {items.length}</span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-sand shadow-[inset_0_1px_2px_rgb(30_28_22/0.08)]">
            <div className="lacquer h-full rounded-full transition-[width] duration-500" style={{ width: `${(doneCount / items.length) * 100}%` }} />
          </div>
          <div className="card divide-y divide-line">
            {items.map((i) => {
              const on = checked.has(prefix + i.key);
              return (
                <form key={i.key} action={toggleCheck.bind(null, prefix + i.key)} className="flex gap-3 px-4 py-3">
                  <button className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border-2 text-white transition-colors", on ? "border-transparent lacquer" : "border-line bg-white")} aria-label={on ? `${i.title} 점검 취소` : `${i.title} 점검 완료`}>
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

        <section>
          <div className="mb-2 flex items-end justify-between">
            <h2 className="section-title">내 정원</h2>
            <Link href="/care/plants" className="text-[13px] font-semibold text-moss-700">식물 관리 ›</Link>
          </div>
          {plants.length === 0 ? (
            <Link href="/care/plants" className="card tap flex items-start gap-3 p-4 text-[14px] text-mute">
              <span className="icon-tile size-10"><TreeDeciduous size={20} strokeWidth={1.8} aria-hidden /></span>
              <span className="flex-1">소나무, 배롱나무, 잔디처럼 이름만 적으면 가지치기·방제·비료 시기를 할 일에 넣어 드려요.</span>
            </Link>
          ) : (
            <ul className="card divide-y divide-line">
              {plants.map((p) => {
                const sp = SPECIES.find((s) => s.key === p.speciesKey);
                const next = sp?.care
                  .map(([cm, k]) => ({ m: cm, k, d: (cm - month + 12) % 12 }))
                  .sort((a, b) => a.d - b.d)[0];
                return (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                    {(() => { const Icon = plantIcon(sp?.key); return <span className="icon-tile size-10"><Icon size={20} strokeWidth={1.8} aria-hidden /></span>; })()}
                    <div className="flex-1">
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-[13px] text-mute">{p.location ?? "위치 미정"}</p>
                    </div>
                    {next && <span className="text-[12px] text-moss-700">다음: {next.m}월 {CARE_LABEL[next.k]}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="pc:col-span-2">
          <div className="mb-2 flex items-end justify-between">
            <h2 className="section-title">정원 사진 기록</h2>
            <Link href="/care/spots" className="text-[13px] font-semibold text-moss-700">전체 보기 ›</Link>
          </div>
          {spots.length === 0 ? (
            <Link href="/care/spots" className="card tap flex items-start gap-3 p-4 text-[14px] text-mute">
              <span className="icon-tile size-10"><Camera size={20} strokeWidth={1.8} aria-hidden /></span>
              <span className="flex-1">앞마당, 단풍나무 앞처럼 자리를 정해 두고 해마다 같은 자리에서 찍어 보세요. 지난 사진을 겹쳐 보며 같은 각도로 찍고, 해마다 바뀐 모습을 나란히 비교해요.</span>
            </Link>
          ) : (
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pc:mx-0 pc:grid pc:grid-cols-4 pc:gap-3 pc:px-0">
              {spots.map((sp) => {
                const mine = spotPhotos.filter((p) => p.spotId === sp.id);
                const years = new Set(mine.map((p) => p.takenOn.slice(0, 4))).size;
                return (
                  <li key={sp.id} className="w-36 shrink-0 pc:w-auto">
                    <Link href={`/care/spots/${sp.id}`} className="card tap block overflow-hidden">
                      <div className="grid aspect-[4/3] place-items-center bg-sand text-faint">
                        {mine[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={imgSrc(mine[0].imageId)!} alt="" className="size-full object-cover" />
                        ) : (
                          <Camera size={22} strokeWidth={1.6} aria-hidden />
                        )}
                      </div>
                      <div className="px-2.5 py-2">
                        <p className="truncate text-[14px] font-semibold">{sp.name}</p>
                        <p className="text-[12px] text-mute">{mine.length ? `${years}년 · ${mine.length}장` : "사진 없음"}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
