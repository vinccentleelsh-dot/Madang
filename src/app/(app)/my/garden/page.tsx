import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireHome } from "@/lib/auth";
import { Art } from "@/components/art";
import { SpotStrip } from "@/components/Garden";
import { plantIcon } from "@/components/icons";
import { Header, Thumb } from "@/components/ui";
import { getGarden } from "@/lib/garden";
import { logLabel, sinceText } from "@/lib/plantLog";
import { imgSrc, nowKST, todayKST } from "@/lib/util";

export default async function GardenPage() {
  const { home } = await requireHome();
  const { spots, plants } = await getGarden(home.id, nowKST().month);
  const today = todayKST();
  return (
    <>
      <Header title="우리 집 정원" back="/my" />
      <main className="reveal page-wide space-y-8 p-4 pc:grid pc:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] pc:items-start pc:gap-8 pc:space-y-0">
        <section>
          <div className="mb-2 flex items-end justify-between">
            <h2 className="section-title">정원 사진 기록</h2>
            <Link href="/my/garden/spots" className="text-[13px] font-semibold text-ink">{spots.length ? "전체 · 자리 추가 ›" : "자리 정하기 ›"}</Link>
          </div>
          {spots.length === 0 ? (
            <Link href="/my/garden/spots" className="card tap flex items-start gap-3.5 p-4 text-[14px] text-mute">
              <Art name="camera" size={44} />
              <span className="flex-1">앞마당, 단풍나무 앞처럼 자리를 정해 두고 해마다 같은 자리에서 찍어 보세요. 지난 사진을 겹쳐 보며 같은 각도로 찍고, 해마다 바뀐 모습을 나란히 비교해요.</span>
            </Link>
          ) : (
            <SpotStrip spots={spots} className="pc:grid-cols-3" />
          )}
        </section>

        <section>
          <div className="mb-2 flex items-end justify-between">
            <h2 className="section-title">심은 식물</h2>
            <Link href="/my/garden/plants" className="text-[13px] font-semibold text-ink">{plants.length ? "전체 · 식물 추가 ›" : "식물 적기 ›"}</Link>
          </div>
          {plants.length === 0 ? (
            <Link href="/my/garden/plants" className="card tap flex items-start gap-3.5 p-4 text-[14px] text-mute">
              <Art name="leaf" size={44} />
              <span className="flex-1">심은 식물을 적어 두면 식물마다 기록장이 생겨요. 심은 날과 사진, 물·비료 준 날을 모아 보고, 가지치기 시기도 알려 드려요.</span>
            </Link>
          ) : (
            <ul className="card divide-y divide-line">
              {plants.map((p) => {
                return (
                  <li key={p.id}>
                    <Link href={`/my/garden/plants/${p.id}`} className="flex items-center gap-3 px-4 py-3">
                      <Thumb src={imgSrc(p.imageId)} fallback={plantIcon(p.speciesKey)} className="size-12" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        <span className="block truncate text-[13px] text-mute">
                          {[p.location, p.quantity, p.last && `${logLabel(p.last.kind)} ${sinceText(p.last.date, today)}`].filter(Boolean).join(" · ") || "첫 기록을 남겨 보세요"}
                        </span>
                      </span>
                      {p.next && <span className="shrink-0 text-[12px] text-ink">다음: {p.next.month}월 {p.next.label}</span>}
                      <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {plants.length > 0 && <p className="mt-2 text-[12px] text-mute">식물을 누르면 기록장이 열려요. 돌볼 때가 되면 &lsquo;관리&rsquo;의 할 일에 나와요.</p>}
        </section>
      </main>
    </>
  );
}
