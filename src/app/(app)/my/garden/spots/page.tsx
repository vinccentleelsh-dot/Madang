import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { Header, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { cn, imgSrc, nowKST, shortDate } from "@/lib/util";
import { createSpot } from "./actions";
import { Camera } from "lucide-react";

const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
const IDEAS = ["앞마당 전체", "대문에서 본 집", "뒷마당", "텃밭", "단풍나무 앞", "잔디밭"];

export default async function SpotsPage() {
  const { home } = await requireHome();
  const db = await getDb();
  const spots = await db.select().from(schema.gardenSpots).where(eq(schema.gardenSpots.homeId, home.id)).orderBy(asc(schema.gardenSpots.createdAt));
  const photos = await db.select().from(schema.gardenPhotos).where(eq(schema.gardenPhotos.homeId, home.id)).orderBy(asc(schema.gardenPhotos.takenOn));
  const { year } = nowKST();

  return (
    <>
      <Header title="정원 사진 기록" back="/my/garden" />
      <main className="reveal page-wide space-y-5 p-4">
        <Notice>
          정원에서 자리를 몇 군데 정해 두고, 해마다 같은 자리에서 사진을 올려 보세요. 찍을 때 지난 사진이 반투명하게 겹쳐 보여서 같은 각도로 찍기 쉽고,
          해마다 나무가 자라고 정원이 바뀐 모습을 나란히 볼 수 있어요.
        </Notice>

        {spots.length > 0 && (
          <ul className="space-y-3 pc:grid pc:grid-cols-2 pc:gap-4 pc:space-y-0 xl:grid-cols-3">
            {spots.map((s) => {
              const mine = photos.filter((p) => p.spotId === s.id);
              const last = mine[mine.length - 1];
              const years = [...new Set(mine.map((p) => Number(p.takenOn.slice(0, 4))))];
              const doneThisYear = years.includes(year);
              const lastYearPhoto = mine.filter((p) => Number(p.takenOn.slice(0, 4)) === year - 1).pop();
              return (
                <li key={s.id} className="card overflow-hidden">
                  <Link href={`/my/garden/spots/${s.id}`} className="block">
                    <div className="relative aspect-[4/3] bg-sand">
                      {last ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imgSrc(last.imageId)!} alt={`${s.name} 최근 사진`} className="size-full object-cover" />
                      ) : (
                        <div className="grid size-full place-items-center text-faint"><Camera size={32} strokeWidth={1.4} aria-hidden /></div>
                      )}
                      {years.length > 1 && (
                        <span className="absolute left-2 top-2 rounded-lg bg-black/55 px-2 py-1 text-[12px] font-semibold text-white">
                          {years[0]}~{years[years.length - 1]} · {years.length}년
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">{s.name}</p>
                        <p className="truncate text-[13px] text-mute">
                          {mine.length === 0 ? "아직 사진이 없어요" : `사진 ${mine.length}장 · 최근 ${shortDate(last!.takenOn)}`}
                        </p>
                      </div>
                      <span className={cn("shrink-0 rounded-lg px-2 py-1 text-[12px] font-semibold", doneThisYear ? "bg-sand text-ink" : "bg-sand text-mute")}>
                        {doneThisYear ? `${year}년 찍음` : lastYearPhoto ? `${year}년 아직 · 작년 ${md(lastYearPhoto.takenOn)}` : `${year}년 아직`}
                      </span>
                    </div>
                  </Link>
                  <div className="border-t border-line px-4 py-2.5">
                    <Link href={`/my/garden/spots/${s.id}/shoot`} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink"><Camera size={16} strokeWidth={1.9} aria-hidden />이 자리 사진 올리기</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <form action={createSpot} className="card space-y-3 p-4 pc:max-w-[560px]">
          <p className="font-bold">{spots.length ? "자리 하나 더 정하기" : "첫 자리 정하기"}</p>
          <input name="name" list="spot-ideas" className="input" placeholder="이름 (예: 앞마당 전체)" required maxLength={30} />
          <datalist id="spot-ideas">
            {IDEAS.map((i) => <option key={i} value={i} />)}
          </datalist>
          <input name="memo" className="input" placeholder="찍는 위치 메모 (선택, 예: 현관 계단 맨 위에서)" maxLength={200} />
          <SubmitButton pendingText="만드는 중…">만들고 첫 사진 올리기</SubmitButton>
          <p className="text-[12px] text-mute">예전에 찍어 둔 사진이 있으면 앨범에서 골라 올리세요. 찍은 날짜를 사진에서 읽어 해마다 나눠 둬요.</p>
        </form>
      </main>
    </>
  );
}
