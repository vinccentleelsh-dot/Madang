"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { finishTask, insertTask, unfinishTask } from "@/lib/records";
import { optStr, str, todayKST } from "@/lib/util";

function refresh() {
  revalidatePath("/care");
  revalidatePath("/home");
  revalidatePath("/my");
}

export async function toggleTask(key: string, title: string, area: string) {
  const { home } = await requireHome();
  // 마치면 집 기록에 자동 저장, 이미 마친 일이면 되돌리기
  if (!(await finishTask(home, { key, title, area }))) await unfinishTask(home, key);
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
  await insertTask(home, { title, note: optStr(fd, "note"), dueDate });
  refresh();
}
