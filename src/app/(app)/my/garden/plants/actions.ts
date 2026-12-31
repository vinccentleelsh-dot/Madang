"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { findSpecies, SPECIES } from "@/content/plants";
import { dropImages } from "@/lib/garden";
import { isDay, isLogKind, logLabel, parsePlantLines, plantedOn, taskForLog } from "@/lib/plantLog";
import { optInt, optStr, str, todayKST } from "@/lib/util";

function refresh(id?: string) {
  for (const p of ["/my/garden/plants", "/my/garden", "/my", "/my/timeline", "/care", "/home"]) revalidatePath(p);
  if (id) revalidatePath(`/my/garden/plants/${id}`);
}

async function ownPlant(id: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [plant] = await db.select().from(schema.plants).where(and(eq(schema.plants.id, id), eq(schema.plants.homeId, home.id))).limit(1);
  if (!plant) redirect("/my/garden/plants");
  return { user, home, plant, db };
}

const planted = (fd: FormData) => plantedOn(optInt(fd, "py"), optInt(fd, "pm"), optInt(fd, "pd"), todayKST());

export async function addPlant(fd: FormData) {
  const { home } = await requireHome();
  const name = str(fd, "name").slice(0, 40);
  if (!name) return;
  const db = await getDb();
  await db.insert(schema.plants).values({
    homeId: home.id,
    name,
    speciesKey: findSpecies(name)?.key ?? null,
    location: optStr(fd, "location")?.slice(0, 60) ?? null,
    quantity: optStr(fd, "quantity")?.slice(0, 20) ?? null,
    plantedOn: planted(fd),
  });
  await db.insert(schema.timeline).values({ homeId: home.id, kind: "garden", title: `${name} 등록`, date: todayKST() });
  refresh();
}

/** 여러 식물 한 번에: 한 줄에 하나 */
export async function addPlants(fd: FormData) {
  const { home } = await requireHome();
  const listed = parsePlantLines(str(fd, "list"), todayKST());
  if (!listed.length) return;
  const db = await getDb();
  // 두 번 눌러도 겹치지 않게, 이름과 위치가 같은 식물은 새로 넣지 않고 비어 있던 수량과 심은 때만 채움
  const same = (p: { name: string; location: string | null }) => `${p.name}\n${p.location ?? ""}`;
  const have = await db.select().from(schema.plants).where(eq(schema.plants.homeId, home.id));
  for (const p of have) {
    const r = listed.find((x) => same(x) === same(p));
    const quantity = p.quantity ?? r?.quantity ?? null;
    const plantedOn = p.plantedOn ?? r?.plantedOn ?? null;
    if (quantity !== p.quantity || plantedOn !== p.plantedOn) await db.update(schema.plants).set({ quantity, plantedOn }).where(eq(schema.plants.id, p.id));
  }
  const known = new Set(have.map(same));
  const rows = listed.filter((r) => !known.has(same(r)));
  if (!rows.length) {
    refresh();
    redirect("/my/garden/plants");
  }
  // 적은 순서가 목록 순서가 되게 만든 때를 조금씩 벌립니다
  const now = Date.now();
  await db.insert(schema.plants).values(rows.map((r, i) => ({ ...r, homeId: home.id, speciesKey: findSpecies(r.name)?.key ?? null, createdAt: new Date(now + i) })));
  await db.insert(schema.timeline).values({
    homeId: home.id,
    kind: "garden",
    title: rows.length === 1 ? `${rows[0].name} 등록` : `${rows[0].name} 외 식물 ${rows.length - 1}가지 등록`,
    date: todayKST(),
  });
  refresh();
  redirect("/my/garden/plants");
}

export async function updatePlant(id: string, fd: FormData) {
  const { plant, db } = await ownPlant(id);
  const name = str(fd, "name").slice(0, 40);
  if (!name) return;
  const species = str(fd, "speciesKey");
  await db
    .update(schema.plants)
    .set({
      name,
      speciesKey: SPECIES.some((s) => s.key === species) ? species : null,
      location: optStr(fd, "location")?.slice(0, 60) ?? null,
      quantity: optStr(fd, "quantity")?.slice(0, 20) ?? null,
      plantedOn: planted(fd),
      memo: optStr(fd, "memo")?.slice(0, 500) ?? null,
    })
    .where(eq(schema.plants.id, plant.id));
  refresh(plant.id);
}

/** 식물과 기록장을 지웁니다. 집 기록 타임라인에 남은 줄은 그대로 둡니다 */
export async function removePlant(id: string) {
  const { user, plant, db } = await ownPlant(id);
  const logs = await db.select({ imageIds: schema.plantLogs.imageIds }).from(schema.plantLogs).where(eq(schema.plantLogs.plantId, plant.id));
  await db.delete(schema.plants).where(eq(schema.plants.id, plant.id));
  await dropImages(db, user.id, logs.flatMap((l) => l.imageIds));
  refresh();
  redirect("/my/garden/plants");
}

export type LogState = { error?: string } | undefined;

export async function addLog(id: string, _prev: LogState, fd: FormData): Promise<LogState> {
  const { user, home, plant, db } = await ownPlant(id);
  const kind = str(fd, "kind");
  const date = str(fd, "date") || todayKST();
  const memo = optStr(fd, "memo")?.slice(0, 500) ?? null;
  if (!isLogKind(kind)) return { error: "무엇을 했는지 골라 주세요." };
  if (!isDay(date) || date > todayKST()) return { error: "날짜를 확인해 주세요. 오늘까지만 적을 수 있어요." };
  const wanted = [...new Set(fd.getAll("imageIds").filter((v): v is string => typeof v === "string" && v !== ""))].slice(0, 4);
  const mine = wanted.length
    ? await db.select({ id: schema.images.id }).from(schema.images).where(and(eq(schema.images.userId, user.id), inArray(schema.images.id, wanted)))
    : [];
  if (mine.length !== wanted.length) return { error: "사진을 다시 올려 주세요." };
  if (kind === "note" && !memo && !wanted.length) return { error: "사진이나 메모 중 하나는 넣어 주세요." };

  // 그 달에 할 일로 나와 있던 일이면 할 일도 마친 것으로
  let taskKey = taskForLog(plant, kind, date);
  if (taskKey) {
    const done = await db.insert(schema.taskDone).values({ homeId: home.id, taskKey }).onConflictDoNothing().returning({ id: schema.taskDone.id });
    if (!done.length) taskKey = null;
  }
  const [log] = await db.insert(schema.plantLogs).values({ plantId: plant.id, homeId: home.id, kind, date, memo, imageIds: wanted, taskKey }).returning({ id: schema.plantLogs.id });
  // 물주기는 잦아서 집 기록에는 남기지 않아요
  if (kind !== "water")
    await db.insert(schema.timeline).values({ homeId: home.id, kind: "garden", title: `${plant.name} ${kind === "note" ? "기록" : logLabel(kind)}`, detail: memo, refId: taskKey ?? log.id, date });
  refresh(plant.id);
  return {};
}

export async function removeLog(logId: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [log] = await db.select().from(schema.plantLogs).where(and(eq(schema.plantLogs.id, logId), eq(schema.plantLogs.homeId, home.id))).limit(1);
  if (!log) return;
  await db.delete(schema.plantLogs).where(eq(schema.plantLogs.id, log.id));
  await db.delete(schema.timeline).where(and(eq(schema.timeline.homeId, home.id), inArray(schema.timeline.refId, [log.id, ...(log.taskKey ? [log.taskKey] : [])])));
  if (log.taskKey) await db.delete(schema.taskDone).where(and(eq(schema.taskDone.homeId, home.id), eq(schema.taskDone.taskKey, log.taskKey)));
  await dropImages(db, user.id, log.imageIds);
  refresh(log.plantId);
}
