import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { Header } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { defaultPair, groupByYear } from "@/lib/gardenPhoto";
import { imgSrc } from "@/lib/util";
import { deleteSpot, deleteSpotPhoto, updateSpot } from "../actions";
import { Compare } from "./Compare";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Camera, MapPin } from "lucide-react";

const label = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

export default async function SpotPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const { saved } = await searchParams;
  const { home } = await requireHome();
  const db = await getDb();
  const [spot] = await db
    .select()
    .from(schema.gardenSpots)
    .where(and(eq(schema.gardenSpots.id, id), eq(schema.gardenSpots.homeId, home.id)))
    .limit(1);
  if (!spot) notFound();
  const photos = await db
    .select({ id: schema.gardenPhotos.id, imageId: schema.gardenPhotos.imageId, takenOn: schema.gardenPhotos.takenOn, memo: schema.gardenPhotos.memo })
    .from(schema.gardenPhotos)
    .where(eq(schema.gardenPhotos.spotId, spot.id))
    .orderBy(asc(schema.gardenPhotos.takenOn), asc(schema.gardenPhotos.createdAt));
  const pair = defaultPair(photos);
  const years = groupByYear(photos);
  const just = saved ? photos.find((p) => p.id === saved) : undefined;
  const shoot = `/care/spots/${spot.id}/shoot`;

  return (
    <>
      <Header
        title={spot.name}
        back="/care/spots"
        right={<Link href={shoot} className="inline-flex items-center gap-1 rounded-full bg-moss-600 px-3.5 py-2 text-[13px] font-semibold text-white transition active:scale-95"><Camera size={15} strokeWidth={2} aria-hidden />올리기</Link>}
      />
      <main className="reveal space-y-5 p-4">
        {just && (
          <div className="rounded-2xl bg-moss-50 px-4 py-3.5 text-[14px] text-moss-800">
            <p className="font-semibold">{just.takenOn.slice(0, 4)}년 {label(just.takenOn)} 사진을 저장했어요.</p>
            <Link
              href={`/neighbors/posts/new?board=brag&img=${just.imageId}&title=${encodeURIComponent(`${spot.name} ${just.takenOn.slice(0, 4)}년`)}`}
              className="mt-1 inline-block text-[13px] font-semibold underline"
            >
              이웃 자랑 게시판에도 올리기 ›
            </Link>
          </div>
        )}
        {spot.memo && <p className="flex items-center gap-1.5 text-[13px] text-mute"><MapPin size={14} strokeWidth={1.8} aria-hidden />찍는 자리: {spot.memo}</p>}

        {pair ? (
          <Compare photos={photos} initial={[pair[0].id, pair[1].id]} />
        ) : photos.length === 1 ? (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgSrc(photos[0].imageId)!} alt={`${spot.name} 사진`} className="w-full rounded-2xl" />
            <p className="rounded-xl bg-sand px-3.5 py-3 text-[13px] text-mute">
              내년 이맘때 같은 자리에서 한 장 더 올리면 나란히 비교할 수 있어요. 그 달이 되면 관리 캘린더에 알려 드려요.
              예전에 찍어 둔 사진이 있다면 지금 앨범에서 올려도 돼요.
            </p>
          </div>
        ) : (
          <Link href={shoot} className="card tap grid aspect-[4/3] place-items-center p-6 text-center text-[14px] text-mute">
            <span className="flex flex-col items-center gap-2"><Camera size={28} strokeWidth={1.5} aria-hidden />첫 사진을 올려 주세요</span>
          </Link>
        )}

        {years.length > 0 && (
          <section className="space-y-4">
            <h2 className="section-title">해마다 기록</h2>
            {years.map(({ year, items }) => (
              <div key={year}>
                <p className="mb-2 text-[14px] font-bold">{year}년 <span className="font-normal text-mute">· {items.length}장</span></p>
                <ul className="grid grid-cols-3 gap-2 pc:grid-cols-4">
                  {items.map((p) => (
                    <li key={p.id}>
                      <a href={imgSrc(p.imageId)!} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl bg-sand">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={imgSrc(p.imageId)!} alt={`${year}년 ${label(p.takenOn)}`} className="aspect-square w-full object-cover" />
                      </a>
                      <p className="mt-1 text-[12px] font-semibold">{label(p.takenOn)}</p>
                      {p.memo && <p className="line-clamp-2 text-[12px] text-mute">{p.memo}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        <details className="card p-4">
          <summary className="cursor-pointer text-[14px] font-semibold">자리 이름·사진 정리</summary>
          <form action={updateSpot.bind(null, spot.id)} className="mt-3 space-y-2">
            <input name="name" className="input" defaultValue={spot.name} required maxLength={30} />
            <input name="memo" className="input" defaultValue={spot.memo ?? ""} placeholder="찍는 위치 메모" maxLength={200} />
            <SubmitButton pendingText="저장 중…">저장</SubmitButton>
          </form>
          {photos.length > 0 && (
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {[...photos].reverse().map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imgSrc(p.imageId)!} alt="" className="size-10 rounded-lg object-cover" />
                  <span className="flex-1 text-[13px]">{p.takenOn.replaceAll("-", ".")}</span>
                  <form action={deleteSpotPhoto.bind(null, p.id)}>
                    <ConfirmButton className="text-[13px] text-warn" message="이 사진을 지울까요? 되돌릴 수 없어요.">사진 지우기</ConfirmButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={deleteSpot.bind(null, spot.id)} className="mt-4 space-y-2 border-t border-line pt-3">
            <label className="flex items-center gap-2 text-[13px] text-mute">
              <input type="checkbox" name="sure" required className="accent-warn" />
              사진 {photos.length}장도 함께 지워지고 되돌릴 수 없어요.
            </label>
            <button className="text-[13px] font-semibold text-warn">이 자리 지우기</button>
          </form>
        </details>
      </main>
    </>
  );
}
