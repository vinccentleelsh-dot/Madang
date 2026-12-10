import "server-only";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { notify } from "@/lib/notify";

export type Complex = typeof schema.complexes.$inferSelect;
export type Member = typeof schema.complexMembers.$inferSelect;

export const ROLES = [
  { value: "leader", label: "대표" },
  { value: "officer", label: "운영진" },
  { value: "member", label: "주민" },
] as const;

export const ITEM_KINDS = [
  { value: "wiki", label: "단지 백과", icon: "📖", hint: "누수 신호, 발수제 바르는 법처럼 주민이 알아 둘 상식" },
  { value: "vendor", label: "업체 수첩", icon: "🧰", hint: "단지가 맡겨 본 업체, 한 일, 금액, 보증 만료" },
  { value: "equipment", label: "공용 장비", icon: "🪚", hint: "예초기·제설 장비 위치와 쓰는 법, 지금 누가 쓰는지" },
  { value: "doc", label: "자료실", icon: "🗂️", hint: "도면·계약서·회의록이 어디 있는지, 없는 자료는 찾아요" },
  { value: "todo", label: "할 일·약속", icon: "📌", hint: "하기로 한 일과 기한, 답이 없는 질문" },
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number]["value"];

/** 종류별 추가 입력 칸 */
export const ITEM_FIELDS: Record<ItemKind, { key: string; label: string; placeholder?: string; type?: string }[]> = {
  wiki: [{ key: "season", label: "언제 보면 좋은지", placeholder: "봄 · 여름 · 가을 · 겨울 · 연중" }],
  vendor: [
    { key: "work", label: "하는 일", placeholder: "크린넷 수리, 전기 시공" },
    { key: "contact", label: "연락처", placeholder: "승인된 주민만 봐요" },
    { key: "lastJob", label: "최근 맡긴 일", placeholder: "2026.5 3·4열 크린넷 수리" },
    { key: "amount", label: "금액", placeholder: "60만원" },
    { key: "warrantyUntil", label: "보증 만료", type: "date" },
  ],
  equipment: [
    { key: "location", label: "있는 곳", placeholder: "관리동 옆 창고, 배터리는 관리동 안" },
    { key: "caution", label: "주의할 점", placeholder: "반드시 2행정 오일" },
    { key: "borrowedBy", label: "지금 쓰는 사람" },
  ],
  doc: [
    { key: "where", label: "보관처", placeholder: "총무님 컴퓨터, 관리동 서랍, 링크" },
    { key: "holder", label: "가진 사람·곳", placeholder: "시공사, 전기업체" },
  ],
  todo: [{ key: "owner", label: "담당", placeholder: "회장님, 시설관리인" }],
};

export const DOC_STATUS = [
  { value: "have", label: "있음" },
  { value: "elsewhere", label: "다른 곳에 있음" },
  { value: "outdated", label: "실제와 다름" },
  { value: "missing", label: "없음 · 찾아요" },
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

/** 내 단지 가입 정보 (가입 요청 중 포함) */
export async function getMembership(userId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ member: schema.complexMembers, complex: schema.complexes })
    .from(schema.complexMembers)
    .innerJoin(schema.complexes, eq(schema.complexes.id, schema.complexMembers.complexId))
    .where(eq(schema.complexMembers.userId, userId))
    .limit(1);
  return row ?? null;
}

/** 승인된 단지 회원만. 아니면 단지 첫 화면으로 보냅니다. */
export async function requireMember() {
  const { user, home } = await requireHome();
  const m = await getMembership(user.id);
  if (!m || m.member.status !== "approved") redirect("/complex");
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
  await Promise.all(list.filter((r) => r.m.userId !== opts.except).map((r) => notify(r.m.userId, "complex", title, href)));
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

/** 단지 회원이 된 집에 초대 코드를 적어 둡니다 (공구 나눔 '우리 단지만'과 이웃 범위에 쓰임). */
export async function syncHomeComplex(homeIds: string[], complex: Pick<Complex, "code" | "name"> | null) {
  if (!homeIds.length) return;
  const db = await getDb();
  await db
    .update(schema.homes)
    .set({ complexCode: complex?.code ?? null, complexName: complex?.name ?? null })
    .where(inArray(schema.homes.id, homeIds));
}

export function seasonNow(month: number) {
  return month >= 3 && month <= 5 ? "봄" : month >= 6 && month <= 8 ? "여름" : month >= 9 && month <= 11 ? "가을" : "겨울";
}

export function unitLabel(u: Pick<typeof schema.complexUnits.$inferSelect, "lotNo" | "alias" | "road" | "jibun"> | null | undefined) {
  if (!u) return "";
  return [u.lotNo && `${u.lotNo}번지`, u.alias].filter(Boolean).join(" ") || u.road || u.jibun;
}
