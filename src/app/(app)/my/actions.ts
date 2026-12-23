"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { tokenHash } from "@/lib/seal";
import { requireHome } from "@/lib/auth";
import { HEATING, TIMELINE_KINDS } from "@/lib/constants";
import { optInt, optNum, optStr, str, todayKST } from "@/lib/util";

export async function saveDetails(fd: FormData) {
  const { home } = await requireHome();
  const heating = str(fd, "heating");
  const db = await getDb();
  await db
    .update(schema.homes)
    .set({
      builtYear: optInt(fd, "builtYear"),
      areaM2: optNum(fd, "areaM2"),
      heating: HEATING.some((h) => h.value === heating) ? heating : null,
    })
    .where(eq(schema.homes.id, home.id));
  revalidatePath("/my");
  redirect("/my");
}

export async function addRecord(fd: FormData) {
  const { home } = await requireHome();
  const kind = str(fd, "kind");
  const title = str(fd, "title");
  if (!title) return;
  const db = await getDb();
  await db.insert(schema.timeline).values({
    homeId: home.id,
    kind: kind in TIMELINE_KINDS ? kind : "note",
    title: title.slice(0, 120),
    detail: optStr(fd, "detail"),
    date: str(fd, "date") || todayKST(),
  });
  revalidatePath("/my/timeline");
}

export async function deleteRecord(id: string) {
  const { home } = await requireHome();
  const db = await getDb();
  await db.delete(schema.timeline).where(and(eq(schema.timeline.id, id), eq(schema.timeline.homeId, home.id)));
  revalidatePath("/my/timeline");
}

/** 기사님용 집 정보 카드: 로그인 없이 볼 수 있는 7일짜리 링크 */
export async function createCard(fd: FormData) {
  const { home } = await requireHome();
  const ids = fd.getAll("productIds").map(String);
  const db = await getDb();
  const own = ids.length
    ? (await db.select({ id: schema.products.id }).from(schema.products).where(and(inArray(schema.products.id, ids), eq(schema.products.homeId, home.id)))).map((r) => r.id)
    : [];
  const token = randomBytes(16).toString("base64url");
  await db.insert(schema.shareCards).values({
    token,
    tokenHash: tokenHash(token),
    homeId: home.id,
    productIds: own,
    showAddress: fd.get("showAddress") === "on",
    note: optStr(fd, "note"),
    expiresAt: new Date(Date.now() + 7 * 864e5),
  });
  redirect(`/my/card?token=${token}`);
}

export async function revokeCard(id: string) {
  const { home } = await requireHome();
  const db = await getDb();
  await db.update(schema.shareCards).set({ expiresAt: new Date() }).where(and(eq(schema.shareCards.id, id), eq(schema.shareCards.homeId, home.id)));
  revalidatePath("/my/card");
}
