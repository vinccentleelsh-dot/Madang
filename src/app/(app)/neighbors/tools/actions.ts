"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { REVIEW_TAGS, THANKS, TOOL_KINDS } from "@/lib/constants";
import { notify } from "@/lib/notify";
import { optStr, str, todayKST } from "@/lib/util";

export async function createTool(_: { error?: string } | undefined, fd: FormData) {
  const { user, home } = await requireHome();
  const name = str(fd, "name");
  const imageId = optStr(fd, "imageId");
  if (!imageId) return { error: "사진 1장은 꼭 필요해요" };
  if (!name) return { error: "이름을 적어 주세요" };
  const kind = str(fd, "kind");
  const scope = str(fd, "scope") === "complex" && home.complexCode ? "complex" : "neighborhood";
  const db = await getDb();
  const [t] = await db
    .insert(schema.tools)
    .values({
      ownerId: user.id,
      homeId: home.id,
      name: name.slice(0, 60),
      kind: TOOL_KINDS.some((k) => k.value === kind) ? kind : "etc",
      imageId,
      conditions: optStr(fd, "conditions"),
      deposit: optStr(fd, "deposit"),
      supply: optStr(fd, "supply"),
      scope,
    })
    .returning();
  revalidatePath("/neighbors");
  redirect(`/neighbors/tools/${t.id}`);
}

/** 제품 기록에서 '빌려줄 수 있음'만 켜서 등록 */
export async function enableFromProducts(fd: FormData) {
  const { home } = await requireHome();
  const ids = fd.getAll("productIds").map(String);
  if (!ids.length) return;
  const { toggleLendable } = await import("@/app/(app)/products/actions");
  const db = await getDb();
  const own = await db.select().from(schema.products).where(and(inArray(schema.products.id, ids), eq(schema.products.homeId, home.id)));
  for (const p of own) if (!p.lendable) await toggleLendable(p.id);
  redirect("/neighbors?tab=tools");
}

export async function setToolActive(id: string, active: boolean) {
  const { user } = await requireHome();
  const db = await getDb();
  await db.update(schema.tools).set({ active }).where(and(eq(schema.tools.id, id), eq(schema.tools.ownerId, user.id)));
  revalidatePath(`/neighbors/tools/${id}`);
}

export async function requestRental(toolId: string, _: { error?: string } | undefined, fd: FormData) {
  const { user } = await requireHome();
  const start = str(fd, "start");
  const end = str(fd, "end") || start;
  if (!start) return { error: "날짜를 골라 주세요" };
  if (start < todayKST()) return { error: "지난 날짜는 고를 수 없어요" };
  if (end < start) return { error: "돌려줄 날이 빌릴 날보다 빨라요" };
  const db = await getDb();
  const [tool] = await db.select().from(schema.tools).where(eq(schema.tools.id, toolId)).limit(1);
  if (!tool || !tool.active) return { error: "지금은 빌릴 수 없는 장비예요" };
  if (tool.ownerId === user.id) return { error: "내가 올린 장비는 빌릴 수 없어요" };
  const [r] = await db
    .insert(schema.rentals)
    .values({ toolId, borrowerId: user.id, startDate: start, endDate: end, message: optStr(fd, "message") })
    .returning();
  await notify(tool.ownerId, "rental", `${user.nickname}님이 '${tool.name}' 대여를 요청했어요`, `/neighbors/rentals/${r.id}`);
  redirect(`/neighbors/rentals/${r.id}`);
}

async function loadRental(id: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [row] = await db
    .select({ r: schema.rentals, tool: schema.tools })
    .from(schema.rentals)
    .innerJoin(schema.tools, eq(schema.tools.id, schema.rentals.toolId))
    .where(eq(schema.rentals.id, id))
    .limit(1);
  if (!row) throw new Error("대여를 찾을 수 없어요");
  const isOwner = row.tool.ownerId === user.id;
  const isBorrower = row.r.borrowerId === user.id;
  if (!isOwner && !isBorrower) throw new Error("권한이 없어요");
  return { db, user, home, ...row, isOwner, isBorrower };
}

const back = (id: string) => revalidatePath(`/neighbors/rentals/${id}`);

export async function respondRental(id: string, accept: boolean) {
  const { db, r, tool, isOwner, user } = await loadRental(id);
  if (!isOwner || r.status !== "requested") return;
  await db.update(schema.rentals).set({ status: accept ? "accepted" : "declined" }).where(eq(schema.rentals.id, id));
  await notify(r.borrowerId, "rental", accept ? `${user.nickname}님이 '${tool.name}' 대여를 수락했어요` : `'${tool.name}' 대여가 이번엔 어려워요`, `/neighbors/rentals/${id}`);
  back(id);
}

export async function cancelRental(id: string) {
  const { db, r, isBorrower } = await loadRental(id);
  if (!isBorrower || !["requested", "accepted"].includes(r.status)) return;
  await db.update(schema.rentals).set({ status: "cancelled" }).where(eq(schema.rentals.id, id));
  back(id);
}

/** 건네받을 때 사진 → 대여 시작 */
export async function handover(id: string, fd: FormData) {
  const { db, r, tool, isBorrower, user } = await loadRental(id);
  const img = optStr(fd, "imageId");
  if (!isBorrower || r.status !== "accepted" || !img) return;
  await db.update(schema.rentals).set({ status: "active", handoverImageId: img, handoverAt: new Date() }).where(eq(schema.rentals.id, id));
  await notify(tool.ownerId, "rental", `${user.nickname}님이 '${tool.name}'을(를) 건네받았어요`, `/neighbors/rentals/${id}`);
  back(id);
}

/** 돌려줄 때 사진 → 반납 */
export async function giveBack(id: string, fd: FormData) {
  const { db, r, tool, isBorrower, user, home } = await loadRental(id);
  const img = optStr(fd, "imageId");
  if (!isBorrower || r.status !== "active" || !img) return;
  await db.update(schema.rentals).set({ status: "returned", returnImageId: img, returnedAt: new Date() }).where(eq(schema.rentals.id, id));
  await db.insert(schema.timeline).values({ homeId: home.id, kind: "rental", title: `${tool.name} 빌려 씀`, refId: id, date: todayKST() });
  await notify(tool.ownerId, "rental", `${user.nickname}님이 '${tool.name}'을(를) 돌려줬어요. 받았는지 확인해 주세요`, `/neighbors/rentals/${id}`);
  back(id);
}

export async function confirmReturn(id: string) {
  const { db, r, tool, isOwner } = await loadRental(id);
  if (!isOwner || r.status !== "returned") return;
  await db.update(schema.rentals).set({ status: "completed", completedAt: new Date() }).where(eq(schema.rentals.id, id));
  await notify(r.borrowerId, "rental", `'${tool.name}' 반납이 확인됐어요. 한 줄 후기를 남겨 주세요`, `/neighbors/rentals/${id}`);
  back(id);
}

export async function extendRental(id: string) {
  const { db, r, tool, isBorrower, user } = await loadRental(id);
  if (!isBorrower || r.status !== "active" || r.extended) return;
  const next = new Date(Date.parse(r.endDate) + 864e5).toISOString().slice(0, 10);
  await db.update(schema.rentals).set({ endDate: next, extended: true }).where(eq(schema.rentals.id, id));
  await db.insert(schema.rentalMessages).values({ rentalId: id, userId: user.id, body: `하루 연장 요청 (${next}까지)` });
  await notify(tool.ownerId, "rental", `${user.nickname}님이 '${tool.name}' 하루 연장을 요청했어요`, `/neighbors/rentals/${id}`);
  back(id);
}

export async function review(id: string, fd: FormData) {
  const { db, r, isBorrower } = await loadRental(id);
  if (!isBorrower || r.status !== "completed" || r.reviewTags) return;
  const tags = fd.getAll("tags").map(String).filter((t) => REVIEW_TAGS.includes(t));
  const thanks = str(fd, "thanks");
  await db
    .update(schema.rentals)
    .set({ reviewTags: tags, reviewText: optStr(fd, "text"), thanks: THANKS.includes(thanks) ? thanks : null })
    .where(eq(schema.rentals.id, id));
  back(id);
}

export async function report(id: string, fd: FormData) {
  const { db, user } = await loadRental(id);
  await db.update(schema.rentals).set({ reported: true }).where(eq(schema.rentals.id, id));
  await db.insert(schema.rentalMessages).values({ rentalId: id, userId: user.id, body: `⚠️ 문제 신고: ${str(fd, "body") || "내용 없음"}` });
  back(id);
}

export async function sendMessage(id: string, fd: FormData) {
  const { db, user, r, tool, isOwner } = await loadRental(id);
  const body = str(fd, "body");
  if (!body) return;
  await db.insert(schema.rentalMessages).values({ rentalId: id, userId: user.id, body: body.slice(0, 1000) });
  await notify(isOwner ? r.borrowerId : tool.ownerId, "chat", `${user.nickname}: ${body.slice(0, 30)}`, `/neighbors/rentals/${id}`);
  back(id);
}
