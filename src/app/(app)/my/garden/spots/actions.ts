"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { optStr, str, todayKST } from "@/lib/util";

/** 이웃 글에 함께 올린 사진은 남기고, 나머지 사진 파일만 지웁니다. */
async function dropImages(db: Awaited<ReturnType<typeof getDb>>, userId: string, ids: string[]) {
  for (const id of ids) {
    const [used] = await db
      .select({ id: schema.posts.id })
      .from(schema.posts)
      .where(sql`${schema.posts.imageIds} @> ${JSON.stringify([id])}::jsonb`)
      .limit(1);
    if (!used) await db.delete(schema.images).where(and(eq(schema.images.id, id), eq(schema.images.userId, userId)));
  }
}

function refresh(spotId?: string) {
  revalidatePath("/my");
  revalidatePath("/my/garden");
  revalidatePath("/care");
  revalidatePath("/my/garden/spots");
  revalidatePath("/home");
  if (spotId) revalidatePath(`/my/garden/spots/${spotId}`);
}

async function ownSpot(id: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [spot] = await db
    .select()
    .from(schema.gardenSpots)
    .where(and(eq(schema.gardenSpots.id, id), eq(schema.gardenSpots.homeId, home.id)))
    .limit(1);
  if (!spot) redirect("/my/garden/spots");
  return { user, home, spot, db };
}

export async function createSpot(fd: FormData) {
  const { home } = await requireHome();
  const name = str(fd, "name").slice(0, 30);
  if (!name) return;
  const db = await getDb();
  const [row] = await db
    .insert(schema.gardenSpots)
    .values({ homeId: home.id, name, memo: optStr(fd, "memo")?.slice(0, 200) ?? null })
    .returning({ id: schema.gardenSpots.id });
  refresh();
  redirect(`/my/garden/spots/${row.id}/shoot?first=1`);
}

export async function updateSpot(id: string, fd: FormData) {
  const { spot, db } = await ownSpot(id);
  const name = str(fd, "name").slice(0, 30);
  if (!name) return;
  await db.update(schema.gardenSpots).set({ name, memo: optStr(fd, "memo")?.slice(0, 200) ?? null }).where(eq(schema.gardenSpots.id, spot.id));
  refresh(spot.id);
}

export async function deleteSpot(id: string) {
  const { user, home, spot, db } = await ownSpot(id);
  const photos = await db.select().from(schema.gardenPhotos).where(eq(schema.gardenPhotos.spotId, spot.id));
  if (photos.length) {
    await db.delete(schema.timeline).where(and(eq(schema.timeline.homeId, home.id), inArray(schema.timeline.refId, photos.map((p) => p.id))));
    await dropImages(db, user.id, photos.map((p) => p.imageId));
  }
  await db.delete(schema.gardenSpots).where(eq(schema.gardenSpots.id, spot.id));
  refresh();
  redirect("/my/garden/spots");
}

export type PhotoState = { error?: string } | undefined;

export async function addSpotPhoto(id: string, _prev: PhotoState, fd: FormData): Promise<PhotoState> {
  const { user, home, spot, db } = await ownSpot(id);
  const imageId = str(fd, "imageId");
  const takenOn = str(fd, "takenOn") || todayKST();
  if (!imageId) return { error: "사진을 먼저 찍거나 골라 주세요." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(takenOn) || takenOn > todayKST()) return { error: "찍은 날짜를 확인해 주세요." };
  const [img] = await db
    .select({ id: schema.images.id })
    .from(schema.images)
    .where(and(eq(schema.images.id, imageId), eq(schema.images.userId, user.id)))
    .limit(1);
  if (!img) return { error: "사진을 다시 올려 주세요." };
  const [row] = await db
    .insert(schema.gardenPhotos)
    .values({ spotId: spot.id, homeId: home.id, imageId, takenOn, memo: optStr(fd, "memo")?.slice(0, 200) ?? null })
    .returning({ id: schema.gardenPhotos.id });
  await db.insert(schema.timeline).values({ homeId: home.id, kind: "garden", title: `${spot.name} 사진 기록`, detail: optStr(fd, "memo"), refId: row.id, date: takenOn });
  refresh(spot.id);
  redirect(`/my/garden/spots/${spot.id}?saved=${row.id}`);
}

export async function deleteSpotPhoto(photoId: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [p] = await db
    .select()
    .from(schema.gardenPhotos)
    .where(and(eq(schema.gardenPhotos.id, photoId), eq(schema.gardenPhotos.homeId, home.id)))
    .limit(1);
  if (!p) return;
  await db.delete(schema.gardenPhotos).where(eq(schema.gardenPhotos.id, p.id));
  await db.delete(schema.timeline).where(and(eq(schema.timeline.homeId, home.id), eq(schema.timeline.refId, p.id)));
  await dropImages(db, user.id, [p.imageId]);
  refresh(p.spotId);
}
