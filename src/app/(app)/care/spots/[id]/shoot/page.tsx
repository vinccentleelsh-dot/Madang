import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { Header } from "@/components/ui";
import { seasonGap } from "@/lib/gardenPhoto";
import { todayKST } from "@/lib/util";
import { ShootForm } from "./ShootForm";
import { MapPin } from "lucide-react";

export default async function ShootPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { home } = await requireHome();
  const db = await getDb();
  const [spot] = await db
    .select()
    .from(schema.gardenSpots)
    .where(and(eq(schema.gardenSpots.id, id), eq(schema.gardenSpots.homeId, home.id)))
    .limit(1);
  if (!spot) notFound();
  const refs = await db
    .select({ id: schema.gardenPhotos.id, imageId: schema.gardenPhotos.imageId, takenOn: schema.gardenPhotos.takenOn })
    .from(schema.gardenPhotos)
    .where(eq(schema.gardenPhotos.spotId, spot.id))
    .orderBy(desc(schema.gardenPhotos.takenOn));
  const today = todayKST();
  // 기본으로 겹칠 사진: 지난해들 가운데 가장 최근 해에서 지금 계절과 가장 가까운 사진
  const thisYear = today.slice(0, 4);
  const past = refs.filter((r) => r.takenOn.slice(0, 4) < thisYear);
  const pool = past.length ? past.filter((r) => r.takenOn.slice(0, 4) === past[0].takenOn.slice(0, 4)) : refs;
  const def = pool.reduce<(typeof refs)[number] | null>((b, r) => (!b || seasonGap(r.takenOn, today) < seasonGap(b.takenOn, today) ? r : b), null);

  return (
    <>
      <Header title={`${spot.name} 사진 올리기`} back={`/care/spots/${spot.id}`} />
      <main className="reveal space-y-4 p-4">
        {spot.memo && <p className="flex items-center gap-1.5 rounded-2xl bg-moss-50 px-4 py-3 text-[13px] text-moss-800"><MapPin size={14} strokeWidth={1.8} aria-hidden />찍는 자리: {spot.memo}</p>}
        <ShootForm spotId={spot.id} refs={refs} defaultRefId={def?.id ?? null} today={today} />
      </main>
    </>
  );
}
