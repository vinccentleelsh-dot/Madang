import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { CARE_LABEL, SPECIES } from "@/content/plants";

/** 우리 집 정원: 해마다 찍는 자리(가장 최근 사진, 햇수, 장수)와 식물(다음에 할 일) */
export async function getGarden(homeId: string, month: number) {
  const db = await getDb();
  const [spots, photos, plants] = await Promise.all([
    db.select({ id: schema.gardenSpots.id, name: schema.gardenSpots.name }).from(schema.gardenSpots).where(eq(schema.gardenSpots.homeId, homeId)).orderBy(asc(schema.gardenSpots.createdAt)),
    db
      .select({ spotId: schema.gardenPhotos.spotId, imageId: schema.gardenPhotos.imageId, takenOn: schema.gardenPhotos.takenOn })
      .from(schema.gardenPhotos)
      .where(eq(schema.gardenPhotos.homeId, homeId))
      .orderBy(desc(schema.gardenPhotos.takenOn)),
    db.select().from(schema.plants).where(eq(schema.plants.homeId, homeId)).orderBy(asc(schema.plants.createdAt)),
  ]);
  return {
    spots: spots.map((s) => {
      const mine = photos.filter((p) => p.spotId === s.id);
      return { ...s, imageId: mine[0]?.imageId ?? null, photos: mine.length, years: new Set(mine.map((p) => p.takenOn.slice(0, 4))).size };
    }),
    plants: plants.map((p) => {
      const next = SPECIES.find((s) => s.key === p.speciesKey)
        ?.care.map(([m, kind]) => ({ month: m, label: CARE_LABEL[kind], wait: (m - month + 12) % 12 }))
        .sort((a, b) => a.wait - b.wait)[0];
      return { id: p.id, name: p.name, speciesKey: p.speciesKey, location: p.location, next: next ?? null };
    }),
  };
}

export type Garden = Awaited<ReturnType<typeof getGarden>>;
