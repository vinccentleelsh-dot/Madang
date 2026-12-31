import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { Droplets } from "lucide-react";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { CARE_LABEL, SPECIES } from "@/content/plants";
import { ConfirmButton } from "@/components/ConfirmButton";
import { plantIcon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, Header, Thumb } from "@/components/ui";
import { lastByKind, logLabel, logsByYear, plantedText, sinceText } from "@/lib/plantLog";
import { imgSrc, nowKST, todayKST } from "@/lib/util";
import { addLog, removeLog, removePlant, updatePlant } from "../actions";
import { PlantedFields } from "../PlantedFields";
import { LogForm } from "./LogForm";

const dayText = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

export default async function PlantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { home } = await requireHome();
  const db = await getDb();
  const [plant] = await db.select().from(schema.plants).where(and(eq(schema.plants.id, id), eq(schema.plants.homeId, home.id))).limit(1);
  if (!plant) notFound();
  const logs = await db.select().from(schema.plantLogs).where(eq(schema.plantLogs.plantId, plant.id)).orderBy(desc(schema.plantLogs.date), desc(schema.plantLogs.createdAt));
  const today = todayKST();
  const { month } = nowKST();
  const sp = SPECIES.find((s) => s.key === plant.speciesKey);
  const photos = logs.flatMap((l) => l.imageIds.map((imageId) => ({ imageId, date: l.date })));
  const last = lastByKind(logs);
  const watered = last.find((l) => l.key === "water")?.date === today;
  // 새 기록이 생기면 폼을 비우려고 쓰는 표시
  const newest = logs.reduce((a, l) => Math.max(a, l.createdAt.getTime()), 0);

  async function waterToday() {
    "use server";
    const fd = new FormData();
    fd.set("kind", "water");
    await addLog(id, undefined, fd);
  }

  return (
    <>
      <Header title={plant.name} back="/my/garden/plants" />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] pc:grid-rows-[auto_1fr] pc:items-start pc:gap-x-8 pc:gap-y-5 pc:space-y-0">
        <section className="card overflow-hidden">
          {photos[0] ? (
            <a href={imgSrc(photos[0].imageId)!} target="_blank" rel="noreferrer" className="block bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgSrc(photos[0].imageId)!} alt={`${plant.name} 최근 사진`} className="aspect-[4/3] w-full object-cover" />
            </a>
          ) : (
            <Thumb fallback={plantIcon(plant.speciesKey)} className="h-28 w-full !rounded-none" />
          )}
          <div className="space-y-4 p-4">
            <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-y-2 text-[14px]">
              <dt className="text-mute">심은 때</dt>
              <dd>{plant.plantedOn ? plantedText(plant.plantedOn, today) : <a href="#edit" className="text-mute underline">적어 두기</a>}</dd>
              <dt className="text-mute">위치</dt>
              <dd>{plant.location ?? <a href="#edit" className="text-mute underline">적어 두기</a>}</dd>
              {plant.quantity && (
                <>
                  <dt className="text-mute">수량</dt>
                  <dd>{plant.quantity}</dd>
                </>
              )}
              {plant.memo && (
                <>
                  <dt className="text-mute">메모</dt>
                  <dd className="whitespace-pre-wrap">{plant.memo}</dd>
                </>
              )}
              {last.map((l) => (
                <div key={l.key} className="contents">
                  <dt className="text-mute">{l.label}</dt>
                  <dd>{sinceText(l.date, today)}</dd>
                </div>
              ))}
            </dl>
            <form action={waterToday}>
              <SubmitButton className="btn-ghost w-full" pendingText="기록하는 중…" disabled={watered}>
                <Droplets size={17} strokeWidth={1.9} aria-hidden />
                {watered ? "오늘 물 줬어요" : "오늘 물 준 것으로 기록하기"}
              </SubmitButton>
            </form>
          </div>
        </section>

        <div className="space-y-5 pc:col-start-2 pc:row-span-2 pc:row-start-1">
          <LogForm key={newest} plantId={plant.id} today={today} />

          {photos.length > 1 && (
            <section>
              <h2 className="section-title mb-2">자란 모습</h2>
              <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] pc:mx-0 pc:grid pc:grid-cols-5 pc:px-0">
                {[...photos].reverse().map((p) => (
                  <li key={p.imageId} className="w-28 shrink-0 pc:w-auto">
                    <a href={imgSrc(p.imageId)!} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl bg-sand">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imgSrc(p.imageId)!} alt={`${p.date} 사진`} loading="lazy" className="aspect-square w-full object-cover" />
                    </a>
                    <p className="mt-1 text-[12px] text-mute">{p.date.slice(0, 4)}년 {Number(p.date.slice(5, 7))}월</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="section-title mb-2">지난 기록</h2>
            {logs.length === 0 ? (
              <p className="card p-4 text-[14px] text-mute">아직 기록이 없어요. 물을 주거나 가지를 친 날부터 하나씩 남겨 보세요. 지난 일도 날짜를 바꿔서 적을 수 있어요.</p>
            ) : (
              <div className="space-y-4">
                {logsByYear(logs).map(({ year, items }) => (
                  <div key={year}>
                    <p className="mb-2 text-[14px] font-bold">{year}년 <span className="font-normal text-mute">· {items.length}번</span></p>
                    <ul className="card divide-y divide-line">
                      {items.map((l) => (
                        <li key={l.id} className="space-y-2 px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Badge>{logLabel(l.kind)}</Badge>
                            <span className="flex-1 text-[14px] font-semibold">{dayText(l.date)}</span>
                            <form action={removeLog.bind(null, l.id)}>
                              <ConfirmButton message={`${dayText(l.date)} ${logLabel(l.kind)} 기록을 지울까요?\n${l.imageIds.length ? "사진도 함께 지워지고 " : ""}되돌릴 수 없어요.${l.taskKey ? " 관리에서는 다시 남은 일이 돼요." : ""}`} className="text-[12px] text-mute">지우기</ConfirmButton>
                            </form>
                          </div>
                          {l.memo && <p className="whitespace-pre-wrap text-[14px]">{l.memo}</p>}
                          {l.imageIds.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {l.imageIds.map((i) => (
                                <a key={i} href={imgSrc(i)!} target="_blank" rel="noreferrer" className="block size-20 overflow-hidden rounded-xl bg-sand">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={imgSrc(i)!} alt={`${dayText(l.date)} ${plant.name}`} loading="lazy" className="size-full object-cover" />
                                </a>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5 pc:col-start-1">
          <section>
            <h2 className="section-title mb-2">한 해 돌보기</h2>
            {sp ? (
              <ul className="card divide-y divide-line">
                {[...sp.care].sort((a, b) => ((a[0] - month + 12) % 12) - ((b[0] - month + 12) % 12)).map(([m, k, d]) => (
                  <li key={`${m}${k}${d}`} className="flex items-baseline gap-3 px-4 py-2.5 text-[14px]">
                    <span className="w-9 shrink-0 font-semibold">{m}월</span>
                    <span className="w-16 shrink-0">{CARE_LABEL[k]}</span>
                    <span className="min-w-0 flex-1 text-[13px] text-mute">{d}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="card p-4 text-[14px] text-mute">아직 돌보는 시기를 모르는 식물이에요. 아래에서 비슷한 종류를 골라 두면 그 시기를 알려 드려요.</p>
            )}
            {sp && <p className="mt-2 text-[12px] text-mute">{sp.name} 기준이고, 중부지방 시기예요. 그 달이 되면 관리의 할 일에 나와요.</p>}
          </section>

          <section id="edit" className="card scroll-mt-20 space-y-4 p-4">
            <h2 className="font-bold">식물 정보 고치기</h2>
            <form action={updatePlant.bind(null, plant.id)} className="space-y-3">
              <input name="name" className="input" defaultValue={plant.name} required maxLength={40} aria-label="이름" />
              <label className="block">
                <span className="mb-1.5 block text-[13px] text-mute">돌보는 시기를 따를 종류</span>
                <select name="speciesKey" className="input" defaultValue={plant.speciesKey ?? ""}>
                  <option value="">없음</option>
                  {SPECIES.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2">
                <input name="location" className="input min-w-0" defaultValue={plant.location ?? ""} placeholder="위치 (예: 대문 옆)" maxLength={60} aria-label="위치" />
                <input name="quantity" className="input min-w-0" defaultValue={plant.quantity ?? ""} placeholder="예: 10주" maxLength={20} aria-label="수량" />
              </div>
              <PlantedFields value={plant.plantedOn} />
              <textarea name="memo" className="input min-h-20" defaultValue={plant.memo ?? ""} placeholder="메모 (예: 산 곳, 규격)" maxLength={500} aria-label="메모" />
              <SubmitButton>저장</SubmitButton>
            </form>
            <form action={removePlant.bind(null, plant.id)} className="border-t border-line pt-3">
              <ConfirmButton
                className="text-[13px] font-semibold text-warn"
                message={`이 식물(${plant.name})을 지울까요?\n${logs.length ? `기록 ${logs.length}개${photos.length ? `와 사진 ${photos.length}장` : ""}도 함께 지워지고 ` : ""}되돌릴 수 없어요.`}
              >
                이 식물 지우기
              </ConfirmButton>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}
