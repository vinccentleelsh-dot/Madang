"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { findSpecies, SPECIES } from "@/content/plants";
import { optStr, str, todayKST } from "@/lib/util";

function refresh() {
  revalidatePath("/care");
  revalidatePath("/home");
}

export async function toggleTask(key: string, title: string, area: string) {
  const { home } = await requireHome();
  const db = await getDb();
  const [row] = await db.select().from(schema.taskDone).where(and(eq(schema.taskDone.homeId, home.id), eq(schema.taskDone.taskKey, key))).limit(1);
  if (row) {
    await db.delete(schema.taskDone).where(eq(schema.taskDone.id, row.id));
    await db.delete(schema.timeline).where(and(eq(schema.timeline.homeId, home.id), eq(schema.timeline.refId, key)));
  } else {
    await db.insert(schema.taskDone).values({ homeId: home.id, taskKey: key });
    // 완료하면 집 기록에 자동 저장
    await db.insert(schema.timeline).values({ homeId: home.id, kind: area === "garden" ? "garden" : "task", title, refId: key, date: todayKST() });
  }
  refresh();
}

export async function toggleCheck(itemKey: string) {
  const { home } = await requireHome();
  const db = await getDb();
  const [row] = await db.select().from(schema.checkDone).where(and(eq(schema.checkDone.homeId, home.id), eq(schema.checkDone.itemKey, itemKey))).limit(1);
  if (row) await db.delete(schema.checkDone).where(eq(schema.checkDone.id, row.id));
  else await db.insert(schema.checkDone).values({ homeId: home.id, itemKey });
  refresh();
}

export async function addCustomTask(fd: FormData) {
  const { home } = await requireHome();
  const title = str(fd, "title");
  const dueDate = str(fd, "dueDate") || todayKST();
  if (!title) return;
  const db = await getDb();
  await db.insert(schema.customTasks).values({ homeId: home.id, title: title.slice(0, 100), note: optStr(fd, "note"), dueDate });
  refresh();
}

export async function addPlant(fd: FormData) {
  const { home } = await requireHome();
  const name = str(fd, "name");
  if (!name) return;
  const picked = str(fd, "speciesKey");
  const sp = SPECIES.find((s) => s.key === picked) ?? findSpecies(name);
  const db = await getDb();
  await db.insert(schema.plants).values({
    homeId: home.id,
    name: name.slice(0, 40),
    speciesKey: sp?.key ?? null,
    location: optStr(fd, "location"),
    imageId: optStr(fd, "imageId"),
  });
  await db.insert(schema.timeline).values({ homeId: home.id, kind: "garden", title: `${name} 등록`, date: todayKST() });
  refresh();
  revalidatePath("/care/plants");
}

export async function removePlant(id: string) {
  const { home } = await requireHome();
  const db = await getDb();
  await db.delete(schema.plants).where(and(eq(schema.plants.id, id), eq(schema.plants.homeId, home.id)));
  refresh();
  revalidatePath("/care/plants");
}
