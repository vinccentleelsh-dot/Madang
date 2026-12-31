import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireHome } from "@/lib/auth";
import { SPECIES } from "@/content/plants";
import { plantIcon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Empty, Header, Thumb } from "@/components/ui";
import { getGarden } from "@/lib/garden";
import { logLabel, plantedText, sinceText } from "@/lib/plantLog";
import { imgSrc, nowKST, todayKST } from "@/lib/util";
import { addPlant, addPlants } from "./actions";
import { PlantedFields } from "./PlantedFields";

/** ?list= 로 열면 '여러 식물 한 번에 적기'에 그 목록을 미리 채워 둡니다. 저장은 단추를 눌러야 됩니다 */
export default async function PlantsPage({ searchParams }: { searchParams: Promise<{ list?: string | string[] }> }) {
  const { list } = await searchParams;
  const filled = typeof list === "string" ? list.slice(0, 5000) : "";
  const { home } = await requireHome();
  const { plants } = await getGarden(home.id, nowKST().month);
  const today = todayKST();
  return (
    <>
      <Header title="심은 식물" back="/my/garden" />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-[340px_minmax(0,1fr)] pc:items-start pc:gap-8 pc:space-y-0">
        <div className="space-y-3">
          <form action={addPlant} key={plants.length} className="card space-y-3 p-4">
            <p className="font-bold">식물 추가</p>
            <input name="name" list="species" className="input" placeholder="이름만 적어도 돼요 (예: 배롱나무)" required maxLength={40} />
            <datalist id="species">
              {SPECIES.map((s) => <option key={s.key} value={s.name} />)}
            </datalist>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2">
              <input name="location" className="input min-w-0" placeholder="위치 (예: 대문 옆)" maxLength={60} aria-label="위치" />
              <input name="quantity" className="input min-w-0" placeholder="예: 10주" maxLength={20} aria-label="수량" />
            </div>
            <PlantedFields />
            <SubmitButton pendingText="추가 중…">추가하기</SubmitButton>
            <p className="text-[12px] text-mute">아는 이름이면 가지치기·방제·비료 시기가 관리의 할 일에 나와요. 지원 {SPECIES.length}종.</p>
          </form>
          <details className="card p-4" open={Boolean(filled)}>
            <summary className="cursor-pointer text-[14px] font-semibold">여러 식물 한 번에 적기</summary>
            <form action={addPlants} key={plants.length} className="mt-3 space-y-3">
              <p className="text-[13px] text-mute">한 줄에 하나씩, 이름, 위치, 수량, 심은 때를 쉼표로 나눠 적어 주세요. 이름만 적어도 돼요. 이름과 위치가 같은 식물이 이미 있으면 비어 있는 칸만 채워요.</p>
              <textarea name="list" className={filled ? "input min-h-80" : "input min-h-32"} defaultValue={filled} required maxLength={5000} placeholder={"배롱나무, 앞마당, 1주, 2021년 3월\n장미, 대문 옆, 10주\n잔디"} aria-label="식물 목록" />
              <SubmitButton pendingText="추가 중…">모두 추가하기</SubmitButton>
            </form>
          </details>
        </div>
        {plants.length === 0 ? (
          <Empty art="leaf" title="아직 적은 식물이 없어요">식물을 추가하면 하나마다 기록장이 생겨요. 심은 날, 사진, 물과 비료 준 날을 모아 볼 수 있어요.</Empty>
        ) : (
          <ul className="space-y-2 pc:grid pc:grid-cols-2 pc:gap-3 pc:space-y-0">
            {plants.map((p) => (
              <li key={p.id}>
                <Link href={`/my/garden/plants/${p.id}`} className="card tap flex items-center gap-3.5 p-3.5">
                  <Thumb src={imgSrc(p.imageId)} fallback={plantIcon(p.speciesKey)} className="size-16" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{p.name}</span>
                    <span className="block truncate text-[13px] text-mute">{[p.location, p.quantity, p.plantedOn && plantedText(p.plantedOn, today)].filter(Boolean).join(" · ") || "위치와 심은 때를 적어 두세요"}</span>
                    <span className="block truncate text-[13px] text-mute">{p.last ? `${logLabel(p.last.kind)} ${sinceText(p.last.date, today)}` : "아직 기록이 없어요"}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
