import Link from "next/link";
import { requireHome } from "@/lib/auth";
import { Art } from "@/components/art";
import { SpotStrip } from "@/components/Garden";
import { plantIcon } from "@/components/icons";
import { Header } from "@/components/ui";
import { getGarden } from "@/lib/garden";
import { nowKST } from "@/lib/util";

export default async function GardenPage() {
  const { home } = await requireHome();
  const { spots, plants } = await getGarden(home.id, nowKST().month);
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
            <Link href="/my/garden/plants" className="text-[13px] font-semibold text-ink">{plants.length ? "식물 추가 · 빼기 ›" : "식물 적기 ›"}</Link>
          </div>
          {plants.length === 0 ? (
            <Link href="/my/garden/plants" className="card tap flex items-start gap-3.5 p-4 text-[14px] text-mute">
              <Art name="leaf" size={44} />
              <span className="flex-1">소나무, 배롱나무, 잔디처럼 이름만 적으면 가지치기·방제·비료 시기를 할 일에 넣어 드려요.</span>
            </Link>
          ) : (
            <ul className="card divide-y divide-line">
              {plants.map((p) => {
                const Icon = plantIcon(p.speciesKey ?? undefined);
                return (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="icon-tile size-10"><Icon size={20} strokeWidth={1.8} aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-[13px] text-mute">{p.location ?? "위치 미정"}</p>
                    </div>
                    {p.next && <span className="shrink-0 text-[12px] text-ink">다음: {p.next.month}월 {p.next.label}</span>}
                  </li>
                );
              })}
            </ul>
          )}
          {plants.length > 0 && <p className="mt-2 text-[12px] text-mute">때가 되면 &lsquo;관리&rsquo;의 할 일에 나와요.</p>}
        </section>
      </main>
    </>
  );
}
