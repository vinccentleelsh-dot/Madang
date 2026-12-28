import "server-only";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { COMPLEX_COOKIE, complexLink, isUsable, pickMembership } from "@/lib/complexChoice";
import { notify } from "@/lib/notify";

export type Complex = typeof schema.complexes.$inferSelect;
export type Member = typeof schema.complexMembers.$inferSelect;

export const ROLES = [
  { value: "leader", label: "대표" },
  { value: "officer", label: "운영진" },
  { value: "member", label: "주민" },
] as const;

export const ITEM_KINDS = [
  { value: "wiki", label: "단지 안내", hint: "관리비, 쓰레기, 관리동처럼 주민이 찾아볼 우리 단지 정보" },
  { value: "vendor", label: "업체 연락처", hint: "단지가 맡겨 본 업체와 전화번호, 한 일, 보증 만료" },
  { value: "equipment", label: "공용 장비", hint: "예초기·제설 도구가 있는 곳과 주의할 점" },
  { value: "doc", label: "서류·도면", hint: "도면·계약서·회의록이 있는지, 어디 있는지" },
  { value: "todo", label: "할 일·약속", hint: "하기로 한 일과 기한" },
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number]["value"];

/** 단지 안내의 분류 (화면에 나오는 순서) */
export const GUIDE_SECTIONS = [
  { value: "fee", label: "관리비" },
  { value: "trash", label: "쓰레기" },
  { value: "hall", label: "관리동" },
  { value: "roles", label: "누가 하나" },
  { value: "power", label: "전기" },
  { value: "etc", label: "그 밖에" },
] as const;

export type ItemField = { key: string; label: string; placeholder?: string; type?: string; options?: readonly { value: string; label: string }[] };

/** 종류별 추가 입력 칸 */
export const ITEM_FIELDS: Record<ItemKind, ItemField[]> = {
  wiki: [{ key: "section", label: "분류", options: GUIDE_SECTIONS }],
  vendor: [
    { key: "contact", label: "전화번호", placeholder: "010-0000-0000", type: "tel" },
    { key: "work", label: "하는 일", placeholder: "크린넷 수리, 전기 시공" },
    { key: "lastJob", label: "최근 맡긴 일", placeholder: "2026년 5월 크린넷 수리" },
    { key: "amount", label: "금액", placeholder: "60만 원" },
    { key: "warrantyUntil", label: "보증 만료", type: "date" },
  ],
  equipment: [
    { key: "location", label: "있는 곳", placeholder: "관리동 옆 창고" },
    { key: "caution", label: "주의할 점", placeholder: "2행정 오일만" },
    { key: "borrowedBy", label: "지금 쓰는 사람" },
  ],
  doc: [
    { key: "where", label: "있는 곳", placeholder: "관리동 서랍, 총무 보관" },
    { key: "holder", label: "원본 가진 곳", placeholder: "시공사, 전기업체" },
  ],
  todo: [{ key: "owner", label: "담당", placeholder: "회장, 시설관리인" }],
};

/** 전화 걸기 링크용 번호 (숫자만) */
export const telHref = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  return d.length >= 7 ? `tel:${d}` : null;
};

/** 채워야 할 빈칸: 운영진에게 '자료 필요'로 보여 줍니다 */
export function missingInfo(it: { kind: string; status: string | null; fields: Record<string, string> }): string | null {
  if (it.kind === "vendor" && !telHref(it.fields.contact)) return "전화번호 필요";
  if (it.kind === "equipment" && !it.fields.location) return "있는 곳 필요";
  if (it.kind === "doc" && it.status === "missing") return "자료 필요";
  return null;
}

export const DOC_STATUS = [
  { value: "have", label: "있음" },
  { value: "elsewhere", label: "다른 곳에 있음" },
  { value: "outdated", label: "실제와 다름" },
  { value: "missing", label: "없음 · 찾는 중" },
] as const;

export const STAGES = [
  { value: "proposed", label: "제안" },
  { value: "quotes", label: "견적 받는 중" },
  { value: "voting", label: "투표 중" },
  { value: "decided", label: "결정됨" },
  { value: "doing", label: "진행 중" },
  { value: "done", label: "완료" },
  { value: "rejected", label: "하지 않기로" },
] as const;

export const isOfficer = (m: Pick<Member, "role" | "status"> | null | undefined) =>
  Boolean(m && m.status === "approved" && (m.role === "leader" || m.role === "officer"));

/** 내가 들어가 있는 단지 모두 (가입 요청 중, 운영자 확인 중 포함). 먼저 들어간 순서 */
export async function getMemberships(userId: string) {
  const db = await getDb();
  return db
    .select({ member: schema.complexMembers, complex: schema.complexes })
    .from(schema.complexMembers)
    .innerJoin(schema.complexes, eq(schema.complexes.id, schema.complexMembers.complexId))
    .where(eq(schema.complexMembers.userId, userId))
    .orderBy(asc(schema.complexMembers.createdAt), asc(schema.complexMembers.id));
}

/** 그중 지금 보고 있는 단지 */
export const currentOf = async <T extends Awaited<ReturnType<typeof getMemberships>>[number]>(rows: T[]) => pickMembership(rows, (await cookies()).get(COMPLEX_COOKIE)?.value);

/** 지금 보고 있는 단지의 가입 정보 (가입 요청 중 포함) */
export async function getMembership(userId: string) {
  return currentOf(await getMemberships(userId));
}

/** 승인된 단지 회원만. 아니면 단지 첫 화면으로 보냅니다. */
export async function requireMember() {
  const { user, home } = await requireHome();
  const m = await getMembership(user.id);
  if (!m || !isUsable(m)) redirect("/complex");
  return { user, home, ...m, officer: isOfficer(m.member) };
}

export async function requireOfficer() {
  const ctx = await requireMember();
  if (!ctx.officer) redirect("/complex");
  return ctx;
}

export async function approvedMembers(complexId: string, opts: { residentsOnly?: boolean; officersOnly?: boolean } = {}) {
  const db = await getDb();
  const rows = await db
    .select({ m: schema.complexMembers, nickname: schema.users.nickname })
    .from(schema.complexMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.complexMembers.userId))
    .where(and(eq(schema.complexMembers.complexId, complexId), eq(schema.complexMembers.status, "approved")));
  return rows.filter((r) => (!opts.residentsOnly || r.m.resident) && (!opts.officersOnly || isOfficer(r.m)));
}

export async function notifyMembers(complexId: string, title: string, href: string, opts: { residentsOnly?: boolean; officersOnly?: boolean; except?: string } = {}) {
  const list = await approvedMembers(complexId, opts);
  await Promise.all(list.filter((r) => r.m.userId !== opts.except).map((r) => notify(r.m.userId, "complex", title, complexLink(complexId, href))));
}

/** 통장별 잔액 = 들어온 돈 - 나간 돈 */
export async function fundBalances(complex: Complex) {
  const db = await getDb();
  const rows = await db
    .select({
      fundKey: schema.complexLedger.fundKey,
      bal: sql<number>`coalesce(sum(case when ${schema.complexLedger.kind} = 'in' then ${schema.complexLedger.amount} else -${schema.complexLedger.amount} end), 0)::int`,
      n: sql<number>`count(*)::int`,
    })
    .from(schema.complexLedger)
    .where(eq(schema.complexLedger.complexId, complex.id))
    .groupBy(schema.complexLedger.fundKey);
  return complex.funds.map((f) => {
    const r = rows.find((x) => x.fundKey === f.key);
    return { ...f, balance: r?.bal ?? 0, entries: r?.n ?? 0 };
  });
}

export function fundName(complex: Complex, key: string | null | undefined) {
  return complex.funds.find((f) => f.key === key)?.name ?? key ?? "";
}

/** 승인을 기다리던 단지를 엽니다. 이미 열렸거나 취소된 단지면 아무 일도 하지 않습니다. */
export async function openComplex(id: string) {
  const db = await getDb();
  const [c] = await db
    .update(schema.complexes)
    .set({ status: "open" })
    .where(and(eq(schema.complexes.id, id), eq(schema.complexes.status, "requested")))
    .returning();
  if (!c) return;
  const members = await db.select({ userId: schema.complexMembers.userId, homeId: schema.complexMembers.homeId }).from(schema.complexMembers).where(eq(schema.complexMembers.complexId, id));
  for (const m of members) {
    await linkHome(m.homeId, c);
    await notify(m.userId, "complex", `${c.name} 단지가 열렸어요. 배치도를 만들고 이웃을 초대해 보세요`, complexLink(id, "/complex"));
  }
}

/**
 * 집에는 단지를 하나만 적어 둡니다 (공구 나눔 '우리 단지만'과 이웃 범위에 쓰임).
 * 이미 적힌 단지가 있으면 그대로 둡니다. 단지를 더 추가해도 공구를 보는 이웃이 바뀌지 않게요.
 */
export async function linkHome(homeId: string, complex: Pick<Complex, "code" | "name">) {
  const db = await getDb();
  await db
    .update(schema.homes)
    .set({ complexCode: complex.code, complexName: complex.name })
    .where(and(eq(schema.homes.id, homeId), isNull(schema.homes.complexCode)));
}

/** 그 단지에서 빠진 집의 표시를 지웁니다. 집에 적힌 것이 다른 단지면 그대로 두고 false를 돌려줍니다. */
export async function unlinkHome(homeId: string, complex: Pick<Complex, "code">) {
  const db = await getDb();
  const rows = await db
    .update(schema.homes)
    .set({ complexCode: null, complexName: null })
    .where(and(eq(schema.homes.id, homeId), eq(schema.homes.complexCode, complex.code)))
    .returning({ id: schema.homes.id });
  return rows.length > 0;
}

export function seasonNow(month: number) {
  return month >= 3 && month <= 5 ? "봄" : month >= 6 && month <= 8 ? "여름" : month >= 9 && month <= 11 ? "가을" : "겨울";
}

export function unitLabel(u: Pick<typeof schema.complexUnits.$inferSelect, "lotNo" | "alias" | "road" | "jibun"> | null | undefined) {
  if (!u) return "";
  return [u.lotNo && `${u.lotNo}번지`, u.alias].filter(Boolean).join(" ") || u.road || u.jibun;
}
