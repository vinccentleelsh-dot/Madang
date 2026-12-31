import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { CARE_LABEL, SPECIES } from "@/content/plants";

/** 우리 집 정원: 해마다 찍는 자리(가장 최근 사진, 햇수, 장수)와 식물(다음에 할 일, 기록장의 최근 사진과 마지막 기록) */
export async function getGarden(homeId: string, month: number) {
  const db = await getDb();
  const [spots, photos, plants, logs] = await Promise.all([
    db.select({ id: schema.gardenSpots.id, name: schema.gardenSpots.name }).from(schema.gardenSpots).where(eq(schema.gardenSpots.homeId, homeId)).orderBy(asc(schema.gardenSpots.createdAt)),
    db
      .select({ spotId: schema.gardenPhotos.spotId, imageId: schema.gardenPhotos.imageId, takenOn: schema.gardenPhotos.takenOn })
      .from(schema.gardenPhotos)
      .where(eq(schema.gardenPhotos.homeId, homeId))
      .orderBy(desc(schema.gardenPhotos.takenOn)),
    db.select().from(schema.plants).where(eq(schema.plants.homeId, homeId)).orderBy(asc(schema.plants.createdAt)),
    db
      .select({ plantId: schema.plantLogs.plantId, kind: schema.plantLogs.kind, date: schema.plantLogs.date, imageIds: schema.plantLogs.imageIds })
      .from(schema.plantLogs)
      .where(eq(schema.plantLogs.homeId, homeId))
      .orderBy(desc(schema.plantLogs.date), desc(schema.plantLogs.createdAt)),
  ]);
  return {
    spots: spots.map((s) => {
      const mine = photos.filter((p) => p.spotId === s.id);
      return { ...s, imageId: mine[0]?.imageId ?? null, photos: mine.length, years: new Set(mine.map((p) => p.takenOn.slice(0, 4))).size };
    }),
    plants: plants.map((p) => {
      const mine = logs.filter((l) => l.plantId === p.id);
      const next = SPECIES.find((s) => s.key === p.speciesKey)
        ?.care.map(([m, kind]) => ({ month: m, label: CARE_LABEL[kind], wait: (m - month + 12) % 12 }))
        .sort((a, b) => a.wait - b.wait)[0];
      return { id: p.id, name: p.name, speciesKey: p.speciesKey, location: p.location, quantity: p.quantity, plantedOn: p.plantedOn, next: next ?? null, imageId: mine.find((l) => l.imageIds.length)?.imageIds[0] ?? null, last: mine[0] ? { kind: mine[0].kind, date: mine[0].date } : null };
    }),
  };
}

export type Garden = Awaited<ReturnType<typeof getGarden>>;

/** 이웃 글에 함께 올린 사진은 남기고, 나머지 사진 파일만 지웁니다. */
export async function dropImages(db: Awaited<ReturnType<typeof getDb>>, userId: string, ids: string[]) {
  for (const id of ids) {
    const [used] = await db
      .select({ id: schema.posts.id })
      .from(schema.posts)
      .where(sql`${schema.posts.imageIds} @> ${JSON.stringify([id])}::jsonb`)
      .limit(1);
    if (!used) await db.delete(schema.images).where(and(eq(schema.images.id, id), eq(schema.images.userId, userId)));
  }
}
