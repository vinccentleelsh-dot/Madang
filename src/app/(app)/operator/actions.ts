"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { openComplex } from "@/lib/complex";
import { notify } from "@/lib/notify";
import { isOperator } from "@/lib/operator";
import { str } from "@/lib/util";

async function requireOperator() {
  const user = await requireUser();
  if (!isOperator(user.id)) notFound();
}

const requested = (id: string) => and(eq(schema.complexes.id, id), eq(schema.complexes.status, "requested"));

export async function approveComplex(id: string) {
  await requireOperator();
  await openComplex(id);
  revalidatePath("/", "layout");
  redirect("/operator");
}

/** 열리기 전이라 신청 내용 말고는 아무것도 없는 단지를 지우고, 신청한 분께 알립니다. */
export async function rejectComplex(id: string, fd: FormData) {
  await requireOperator();
  const reason = str(fd, "reason").slice(0, 80);
  const db = await getDb();
  const [c] = await db.delete(schema.complexes).where(requested(id)).returning();
  if (c?.createdBy) await notify(c.createdBy, "complex", `${c.name} 단지 신청이 승인되지 않았어요.${reason ? ` 이유: ${reason}` : ""}`, "/complex/my");
  revalidatePath("/", "layout");
  redirect("/operator");
}
