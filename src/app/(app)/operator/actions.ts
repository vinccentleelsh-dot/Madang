"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { linkHome } from "@/lib/complex";
import { complexLink } from "@/lib/complexChoice";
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
  const db = await getDb();
  const [c] = await db.update(schema.complexes).set({ status: "open" }).where(requested(id)).returning();
  if (c) {
    const members = await db.select({ userId: schema.complexMembers.userId, homeId: schema.complexMembers.homeId }).from(schema.complexMembers).where(eq(schema.complexMembers.complexId, id));
    for (const m of members) {
      await linkHome(m.homeId, c);
      await notify(m.userId, "complex", `${c.name} 단지가 열렸어요. 배치도를 만들고 이웃을 초대해 보세요`, complexLink(id, "/complex"));
    }
  }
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
