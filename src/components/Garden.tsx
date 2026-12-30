import Link from "next/link";
import { Camera, ChevronRight } from "lucide-react";
import { Art } from "@/components/art";
import { getGarden, type Garden } from "@/lib/garden";
import { cn, imgSrc, nowKST } from "@/lib/util";

/** 정원 사진을 찍는 자리들. 휴대폰은 옆으로 밀고, PC는 여러 줄로 */
export function SpotStrip({ spots, className }: { spots: Garden["spots"]; className?: string }) {
  return (
    <ul className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] pc:mx-0 pc:grid pc:gap-3 pc:px-0", className ?? "pc:grid-cols-4")}>
      {spots.map((s) => (
        <li key={s.id} className="w-36 shrink-0 pc:w-auto">
          <Link href={`/my/garden/spots/${s.id}`} className="card tap block overflow-hidden">
            <div className="grid aspect-[4/3] place-items-center bg-sand text-faint">
              {s.imageId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imgSrc(s.imageId)!} alt="" className="size-full object-cover" />
              ) : (
                <Camera size={22} strokeWidth={1.6} aria-hidden />
              )}
            </div>
            <div className="px-2.5 py-2">
              <p className="truncate text-[14px] font-semibold">{s.name}</p>
              <p className="text-[12px] text-mute">{s.photos ? `${s.years}년 · ${s.photos}장` : "사진 없음"}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** '내 집' 화면의 정원 칸: 사진 자리와 식물 한 줄 */
export async function GardenSummary({ homeId }: { homeId: string }) {
  const { spots, plants } = await getGarden(homeId, nowKST().month);
  const next = plants.flatMap((p) => (p.next ? [{ name: p.name, ...p.next }] : [])).sort((a, b) => a.wait - b.wait)[0];
  return (
    <section>
      <div className="mb-2 flex items-end justify-between">
        <h3 className="section-title">우리 집 정원</h3>
        <Link href="/my/garden" className="text-[13px] font-semibold text-ink">전체 보기 ›</Link>
      </div>
      <div className="space-y-3">
        {spots.length > 0 && <SpotStrip spots={spots.slice(0, 8)} />}
        <Link href={plants.length || !spots.length ? "/my/garden" : "/my/garden/plants"} className="card tap flex items-center gap-3.5 p-4">
          <Art name="leaf" size={40} />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{plants.length ? `식물 ${plants.length}가지` : spots.length ? "정원 식물 적기" : "정원 기록 시작하기"}</span>
            <span className="block text-[13px] text-mute">
              {next
                ? `다음 할 일: ${next.month}월 ${next.name} ${next.label}`
                : plants.length
                  ? "어디에 무엇을 심었는지 볼 수 있어요"
                  : spots.length
                    ? "이름만 적으면 가지치기·방제·비료 시기를 알려 드려요"
                    : "해마다 같은 자리에서 사진을 찍고, 심은 식물을 적어 두세요"}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
