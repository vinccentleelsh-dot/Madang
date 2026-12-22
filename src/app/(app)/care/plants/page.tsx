import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { CARE_LABEL, SPECIES } from "@/content/plants";
import { Header } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addPlant, removePlant } from "../actions";
import { plantIcon } from "@/components/icons";

export default async function PlantsPage() {
  const { home } = await requireHome();
  const db = await getDb();
  const plants = await db.select().from(schema.plants).where(eq(schema.plants.homeId, home.id));
  return (
    <>
      <Header title="내 정원 식물" back="/care" />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-[320px_minmax(0,1fr)] pc:items-start pc:gap-8 pc:space-y-0">
        <form action={addPlant} className="card space-y-3 p-4">
          <p className="font-bold">식물 추가</p>
          <input name="name" list="species" className="input" placeholder="이름만 적어도 돼요 (예: 배롱나무)" required />
          <datalist id="species">
            {SPECIES.map((s) => <option key={s.key} value={s.name} />)}
          </datalist>
          <input name="location" className="input" placeholder="위치 (선택, 예: 대문 옆)" />
          <SubmitButton pendingText="추가 중…">추가하고 일정 받기</SubmitButton>
          <p className="text-[12px] text-mute">아는 이름이면 가지치기·방제·비료 시기가 관리 캘린더에 자동으로 들어가요. 지원 {SPECIES.length}종.</p>
        </form>
        <ul className="space-y-2">
          {plants.map((p) => {
            const sp = SPECIES.find((s) => s.key === p.speciesKey);
            return (
              <li key={p.id} className="card p-4">
                <div className="flex items-center gap-3">
                  {(() => { const Icon = plantIcon(sp?.key); return <span className="icon-tile size-11"><Icon size={22} strokeWidth={1.8} aria-hidden /></span>; })()}
                  <div className="flex-1">
                    <p className="font-bold">{p.name}</p>
                    <p className="text-[13px] text-mute">{p.location ?? "위치 미정"}{!sp && " · 일정 정보가 없는 식물이에요"}</p>
                  </div>
                  <form action={removePlant.bind(null, p.id)}>
                    <button className="text-[13px] text-mute">빼기</button>
                  </form>
                </div>
                {sp && (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {[...sp.care].sort((a, b) => a[0] - b[0]).map(([m, k, d]) => (
                      <li key={`${m}${k}${d}`} className="rounded-lg bg-moss-50 px-2 py-1 text-[12px] text-moss-800" title={d}>
                        {m}월 {CARE_LABEL[k]}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
