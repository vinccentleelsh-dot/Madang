"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, notInArray, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { tokenHash } from "@/lib/seal";
import { requireHome } from "@/lib/auth";
import { ITEM_FIELDS, ITEM_KINDS, type ItemKind, getMemberships, linkHome, notifyMembers, openComplex, requireMember, requireOfficer, unlinkHome } from "@/lib/complex";
import { COMPLEX_COOKIE, COMPLEX_COOKIE_AGE, MAX_COMPLEXES, MAX_REQUESTS, complexLink, isUsable, safeComplexPath } from "@/lib/complexChoice";
import { CANDIDATE_KINDS, type Candidate } from "@/lib/kakaoImport";
import { MAX_SHEET_ROWS, SHEET_KINDS, findUnit, type SheetKind } from "@/lib/complexSheet";
import { ITEM_STATUSES, cleanFields } from "@/lib/guideFile";
import { placeColumns, type Match, type Place } from "@/lib/complexFind";
import { complexesAt } from "@/lib/complexSearch";
import { notify } from "@/lib/notify";
import { isOperator, needsApproval, operatorIds } from "@/lib/operator";
import { optInt, optStr, str, todayKST } from "@/lib/util";

const back = (p: string) => {
  revalidatePath("/complex", "layout");
  redirect(p);
};

// ── 만들기 · 가입 · 승인 ───────────────────────────────────

/** 지금 보는 단지를 바꿉니다. 브라우저의 KeepComplex도 같은 쿠키를 써서 httpOnly로 두지 않습니다. */
async function choose(complexId: string) {
  (await cookies()).set(COMPLEX_COOKIE, complexId, { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: COMPLEX_COOKIE_AGE });
}

export async function switchComplex(complexId: string, to?: string) {
  const { user } = await requireHome();
  const mine = (await getMemberships(user.id)).some((m) => m.complex.id === complexId);
  if (mine) await choose(complexId);
  back(mine ? safeComplexPath(to) : "/complex");
}

const placeSchema = z.object({
  address: z.string().trim().min(1).max(120),
  sido: z.string().trim().max(20),
  sigungu: z.string().trim().min(1).max(30),
  village: z.string().trim().max(40),
  bcode: z.string().regex(/^(\d{10})?$/),
  jibun: z.string().trim().max(20),
});

/** 폼에 실려 온 단지 주소 (PlaceFields). 없거나 이상하면 null */
function readPlace(fd: FormData) {
  const p = placeSchema.safeParse(Object.fromEntries(Object.keys(placeSchema.shape).map((k) => [k, str(fd, `place.${k}`)])));
  return p.success ? placeColumns(p.data) : null;
}

export type Found = { list: { id: string; name: string; match: Match; joined: boolean }[]; waiting: boolean; approval: boolean };

/** 주소로 단지 찾기. 아직 회원이 아닌 사람이 보므로 단지 이름만 알려 줍니다. */
export async function findComplexes(input: Place): Promise<Found> {
  const { user } = await requireHome();
  const place = placeSchema.parse(input);
  const approval = needsApproval();
  const requested = (await complexesAt(place, "requested")).filter((c) => c.match === "exact");
  // 승인제를 끄기 전에 들어온 신청은 바로 열어, 같은 주소로 또 등록하지 않고 가입할 수 있게 합니다
  if (!approval) for (const c of requested) await openComplex(c.id);
  const [open, mine] = await Promise.all([complexesAt(place), getMemberships(user.id)]);
  const my = new Set(mine.map((m) => m.complex.id));
  return { list: open.map((c) => ({ ...c, joined: my.has(c.id) })), waiting: approval && requested.some((c) => !my.has(c.id)), approval };
}

/** 새 단지 등록. 바로 열립니다. 승인제를 켜면(needsApproval) 마당 운영자가 확인해야 열리고, 운영자 본인이 만든 단지만 바로 열립니다. */
export async function createComplex(_: { error?: string } | undefined, fd: FormData) {
  const { user, home } = await requireHome();
  const name = str(fd, "name").slice(0, 40);
  const place = readPlace(fd);
  if (!name) return { error: "단지 이름을 적어 주세요" };
  if (!place) return { error: "단지 주소를 먼저 찾아 주세요" };
  const mine = await getMemberships(user.id);
  if (mine.length >= MAX_COMPLEXES) return { error: `단지는 ${MAX_COMPLEXES}곳까지 들어갈 수 있어요` };
  // 뒤로 가기로 같은 등록을 두 번 보낸 경우
  if (mine.some((m) => m.complex.createdBy === user.id && m.complex.name === name && m.complex.address === place.address)) return { error: "이미 등록한 단지예요. 단지 화면에서 볼 수 있어요" };
  const open = !needsApproval() || isOperator(user.id);
  if (!open && mine.filter((m) => m.complex.status === "requested").length >= MAX_REQUESTS) return { error: "확인을 기다리는 신청이 많아요. 확인이 끝난 뒤 다시 신청해 주세요" };
  const db = await getDb();
  const code = randomBytes(4).toString("hex").toUpperCase();
  const c = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(schema.complexes)
      .values({ code, name, status: open ? "open" : "requested", ...place, createdBy: user.id, households: optInt(fd, "households") ?? 0, lots: optInt(fd, "lots") ?? 0 })
      .returning();
    await tx.insert(schema.complexMembers).values({
      complexId: row.id, userId: user.id, homeId: home.id, role: "leader", title: optStr(fd, "title")?.slice(0, 20), status: "approved", approvedAt: new Date(),
    });
    return row;
  });
  await choose(c.id);
  if (!open) {
    // 설정에 잘못 적힌 번호가 있어도 신청이 실패하지 않게, 있는 계정에만 알립니다
    const ids = operatorIds();
    const operators = ids.length ? await db.select({ id: schema.users.id }).from(schema.users).where(inArray(schema.users.id, ids)) : [];
    await Promise.all(operators.map((o) => notify(o.id, "complex", `새 단지 신청: ${name}`, "/operator")));
    back("/complex");
  }
  await linkHome(home.id, c);
  // 지도 키가 있으면 바로 배치도 만들기로 이어 줍니다 (초대 코드는 그 화면 위에)
  back(process.env.VWORLD_KEY ? "/complex/draft?new=1" : "/complex");
}

type FormState = { error?: string } | undefined;

/** 초대 코드로 가입 요청 */
export async function joinComplex(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireHome();
  return requestJoin(ctx, eq(schema.complexes.code, str(fd, "code").toUpperCase()), "초대 코드를 다시 확인해 주세요", fd);
}

/** 주소로 찾은 단지에 가입 요청 */
export async function joinFound(complexId: string, _: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireHome();
  return requestJoin(ctx, eq(schema.complexes.id, complexId), "단지를 찾지 못했어요. 주소로 다시 찾아 주세요", fd);
}

async function requestJoin({ user, home }: Awaited<ReturnType<typeof requireHome>>, which: SQL, missing: string, fd: FormData): Promise<FormState> {
  const db = await getDb();
  const [c] = await db.select().from(schema.complexes).where(and(which, eq(schema.complexes.status, "open"))).limit(1);
  if (!c) return { error: missing };
  const mine = await getMemberships(user.id);
  if (mine.some((m) => m.complex.id === c.id)) return { error: "이미 들어가 있거나 승인을 기다리는 단지예요" };
  if (mine.length >= MAX_COMPLEXES) return { error: `단지는 ${MAX_COMPLEXES}곳까지 들어갈 수 있어요` };
  await db.insert(schema.complexMembers).values({
    complexId: c.id, userId: user.id, homeId: home.id, status: "pending",
    resident: str(fd, "resident") !== "no", note: optStr(fd, "note")?.slice(0, 80),
  });
  await notifyMembers(c.id, `${user.nickname}님이 ${c.name} 가입을 요청했어요`, "/complex/members", { officersOnly: true });
  await choose(c.id);
  back("/complex");
}

/** 단지에서 나가기 · 가입 요청 취소 · 새 단지 신청 취소. 화면에 보이던 그 단지에서만 나갑니다. */
export async function leaveComplex(complexId: string) {
  const { user, home } = await requireHome();
  const mine = await getMemberships(user.id);
  const m = mine.find((x) => x.complex.id === complexId);
  if (!m) return back("/complex");
  const db = await getDb();
  if (m.complex.status === "requested") {
    // 아직 열리지 않아 신청한 사람 말고는 아무도, 아무 내용도 없는 단지. 방금 승인됐다면 지우지 않습니다.
    await db.delete(schema.complexes).where(and(eq(schema.complexes.id, complexId), eq(schema.complexes.status, "requested"), eq(schema.complexes.createdBy, user.id)));
    return back("/complex");
  }
  await db.delete(schema.complexMembers).where(eq(schema.complexMembers.id, m.member.id));
  if (await unlinkHome(home.id, m.complex)) {
    await db.update(schema.tools).set({ scope: "neighborhood" }).where(eq(schema.tools.homeId, home.id));
    const next = mine.find((x) => x.complex.id !== complexId && x.member.resident && isUsable(x));
    if (next) await linkHome(home.id, next.complex);
  }
  back("/complex");
}

/** 우리 집이 있는 단지 고르기 (공구 나눔 '우리 단지만'에 쓰임) */
export async function setHomeComplex(complexId: string) {
  const { user, home } = await requireHome();
  const m = (await getMemberships(user.id)).find((x) => x.complex.id === complexId);
  if (m && isUsable(m)) {
    const db = await getDb();
    await db.update(schema.homes).set({ complexCode: m.complex.code, complexName: m.complex.name }).where(eq(schema.homes.id, home.id));
  }
  back("/complex/my");
}

export async function approveMember(memberId: string, fd: FormData) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const [m] = await db
    .update(schema.complexMembers)
    .set({ status: "approved", approvedAt: new Date(), unitId: optStr(fd, "unitId") })
    .where(and(eq(schema.complexMembers.id, memberId), eq(schema.complexMembers.complexId, complex.id)))
    .returning();
  if (m) {
    await linkHome(m.homeId, complex);
    await notify(m.userId, "complex", `${complex.name} 가입이 승인됐어요. 새로 오신 분이 읽을 공지를 확인해 주세요`, complexLink(complex.id, "/complex"));
  }
  back("/complex/members");
}

export async function updateMember(memberId: string, fd: FormData) {
  const { complex, member: me } = await requireOfficer();
  const db = await getDb();
  const role = str(fd, "role");
  const [target] = await db.select().from(schema.complexMembers).where(and(eq(schema.complexMembers.id, memberId), eq(schema.complexMembers.complexId, complex.id))).limit(1);
  if (!target) return;
  // 대표 지정·해제는 대표만, 자기 자신 강등은 막습니다(운영진이 0명이 되지 않게)
  const canRole = ["member", "officer"].includes(role) || (role === "leader" && me.role === "leader");
  await db
    .update(schema.complexMembers)
    .set({
      role: canRole && !(target.id === me.id && role === "member") ? role : target.role,
      title: optStr(fd, "title")?.slice(0, 20) ?? null,
      unitId: optStr(fd, "unitId"),
      resident: str(fd, "resident") !== "no",
    })
    .where(eq(schema.complexMembers.id, memberId));
  back("/complex/members");
}

export async function removeMember(memberId: string) {
  const { complex, member: me } = await requireOfficer();
  if (memberId === me.id) return;
  const db = await getDb();
  const [m] = await db.delete(schema.complexMembers).where(and(eq(schema.complexMembers.id, memberId), eq(schema.complexMembers.complexId, complex.id))).returning();
  if (m) await unlinkHome(m.homeId, complex);
  back("/complex/members");
}

export async function saveSettings(fd: FormData) {
  const { complex } = await requireOfficer();
  const funds = str(fd, "funds")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((name, i) => ({ key: complex.funds[i]?.key ?? `fund${i + 1}`, name: name.slice(0, 20) }));
  const accounts = [0, 1, 2]
    .map((i) => ({
      label: str(fd, `acc${i}label`).slice(0, 30),
      bank: str(fd, `acc${i}bank`).slice(0, 20),
      number: str(fd, `acc${i}number`).slice(0, 30),
      holder: str(fd, `acc${i}holder`).slice(0, 20),
    }))
    .filter((a) => a.number);
  const db = await getDb();
  const name = str(fd, "name").slice(0, 40) || complex.name;
  await db
    .update(schema.complexes)
    .set({ name, households: optInt(fd, "households") ?? 0, lots: optInt(fd, "lots") ?? 0, feeGuide: optStr(fd, "feeGuide"), accounts, funds: funds.length ? funds : complex.funds, ...readPlace(fd) })
    .where(eq(schema.complexes.id, complex.id));
  // 이 단지를 '우리 집 단지'로 적어 둔 집에만 새 이름을 옮깁니다
  if (name !== complex.name) await db.update(schema.homes).set({ complexName: name }).where(eq(schema.homes.complexCode, complex.code));
  back("/complex");
}

// ── 필지·세대 ──────────────────────────────────────────────

/** 한 줄에 한 필지: 번지, 지번, 도로명, 별명, 입주/미입주 */
export async function addUnits(fd: FormData) {
  const { complex } = await requireOfficer();
  const rows = str(fd, "lines")
    .split("\n")
    .map((l) => l.split(/[,\t]/).map((s) => s.trim()))
    .filter((p) => p.some(Boolean))
    .slice(0, 100)
    .map(([lotNo = "", jibun = "", road = "", alias = "", occ = ""]) => ({
      complexId: complex.id,
      lotNo: lotNo.replace(/번지$/, "").slice(0, 10),
      jibun: jibun.slice(0, 20),
      road: road.slice(0, 40),
      alias: alias.slice(0, 20),
      occupied: !/미입주|빈|공터|no/i.test(occ),
    }));
  if (rows.length) {
    const db = await getDb();
    await db.insert(schema.complexUnits).values(rows);
  }
  back("/complex/units");
}

export async function updateUnit(unitId: string, fd: FormData) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db
    .update(schema.complexUnits)
    .set({
      lotNo: str(fd, "lotNo").replace(/번지$/, "").slice(0, 10),
      jibun: str(fd, "jibun").slice(0, 20),
      road: str(fd, "road").slice(0, 40),
      alias: str(fd, "alias").slice(0, 20),
      occupied: fd.get("occupied") === "on",
      contactKnown: fd.get("contactKnown") === "on",
      memo: optStr(fd, "memo"),
    })
    .where(and(eq(schema.complexUnits.id, unitId), eq(schema.complexUnits.complexId, complex.id)));
  back("/complex/units");
}

/** 우리 집 확인: 그 세대에 연결된 회원이 도로명·별명·입주 여부를 직접 맞춥니다 */
export async function confirmMyUnit(fd: FormData) {
  const { complex, member } = await requireMember();
  if (!member.unitId) return;
  const db = await getDb();
  await db
    .update(schema.complexUnits)
    .set({ road: str(fd, "road").slice(0, 40), alias: str(fd, "alias").slice(0, 20), occupied: fd.get("occupied") === "on", confirmedAt: new Date() })
    .where(and(eq(schema.complexUnits.id, member.unitId), eq(schema.complexUnits.complexId, complex.id)));
  back("/complex/units");
}

export async function deleteUnit(unitId: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db.delete(schema.complexUnits).where(and(eq(schema.complexUnits.id, unitId), eq(schema.complexUnits.complexId, complex.id)));
  back("/complex/units");
}

// ── 공지 ───────────────────────────────────────────────────

export async function saveNotice(id: string | null, fd: FormData) {
  const { user, complex } = await requireOfficer();
  const title = str(fd, "title").slice(0, 120);
  const body = str(fd, "body").slice(0, 8000);
  if (!title || !body) return;
  const audience = str(fd, "audience") === "residents" ? "residents" : "all";
  const values = { title, body, audience, pinned: fd.get("pinned") === "on", forNewcomers: fd.get("forNewcomers") === "on" };
  const db = await getDb();
  if (id) {
    await db.update(schema.complexNotices).set(values).where(and(eq(schema.complexNotices.id, id), eq(schema.complexNotices.complexId, complex.id)));
    back(`/complex/notices/${id}`);
  }
  const [n] = await db.insert(schema.complexNotices).values({ ...values, complexId: complex.id, authorId: user.id }).returning();
  await notifyMembers(complex.id, `${complex.name} 공지: ${title}`, `/complex/notices/${n.id}`, { residentsOnly: audience === "residents", except: user.id });
  back(`/complex/notices/${n.id}`);
}

export async function deleteNotice(id: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db.delete(schema.complexNotices).where(and(eq(schema.complexNotices.id, id), eq(schema.complexNotices.complexId, complex.id)));
  back("/complex/notices");
}

export async function toggleNoticeShare(id: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const [n] = await db.select().from(schema.complexNotices).where(and(eq(schema.complexNotices.id, id), eq(schema.complexNotices.complexId, complex.id))).limit(1);
  if (!n) return;
  const token = n.shareToken ? null : randomBytes(12).toString("base64url");
  await db.update(schema.complexNotices).set({ shareToken: token, shareTokenHash: token && tokenHash(token) }).where(eq(schema.complexNotices.id, id));
  revalidatePath(`/complex/notices/${id}`);
}

// ── 단지 백과 · 업체 · 장비 · 자료실 · 할 일 ──────────────────

const kindOk = (k: string): k is ItemKind => ITEM_KINDS.some((x) => x.value === k);

export async function saveItem(id: string | null, fd: FormData) {
  const { user, complex } = await requireMember();
  const kind = str(fd, "kind");
  if (!kindOk(kind)) return;
  const title = str(fd, "title").slice(0, 120);
  if (!title) return;
  const fields: Record<string, string> = {};
  for (const f of ITEM_FIELDS[kind]) {
    const v = str(fd, `f_${f.key}`).slice(0, 300);
    if (v) fields[f.key] = v;
  }
  const values = {
    kind,
    title,
    body: str(fd, "body").slice(0, 8000),
    fields,
    status: optStr(fd, "status"),
    dueDate: optStr(fd, "dueDate"),
    imageIds: fd.getAll("imageIds").map(String).slice(0, 6),
    updatedAt: new Date(),
  };
  const db = await getDb();
  if (id) {
    await db.update(schema.complexItems).set(values).where(and(eq(schema.complexItems.id, id), eq(schema.complexItems.complexId, complex.id)));
    back(`/complex/items/${id}`);
  }
  const [it] = await db.insert(schema.complexItems).values({ ...values, complexId: complex.id, createdBy: user.id }).returning();
  back(`/complex/items/${it.id}`);
}

export async function deleteItem(id: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const [it] = await db.delete(schema.complexItems).where(and(eq(schema.complexItems.id, id), eq(schema.complexItems.complexId, complex.id))).returning();
  back(`/complex/items?kind=${it?.kind ?? "wiki"}`);
}

/** 공용 장비 빌림·반납, 할 일 완료 */
export async function itemQuick(id: string, action: "borrow" | "return" | "done" | "reopen") {
  const { user, complex, member } = await requireMember();
  const db = await getDb();
  const [it] = await db.select().from(schema.complexItems).where(and(eq(schema.complexItems.id, id), eq(schema.complexItems.complexId, complex.id))).limit(1);
  if (!it) return;
  let unitLabel = "";
  if (member.unitId) {
    const [u] = await db.select().from(schema.complexUnits).where(eq(schema.complexUnits.id, member.unitId)).limit(1);
    if (u) unitLabel = [u.lotNo && `${u.lotNo}번지`, u.alias].filter(Boolean).join(" ");
  }
  const fields = { ...it.fields };
  let status = it.status;
  if (action === "borrow") {
    fields.borrowedBy = `${unitLabel || user.nickname} (${todayKST().slice(5).replace("-", "/")}부터)`;
    status = "out";
  } else if (action === "return") {
    delete fields.borrowedBy;
    status = "in";
  } else if (action === "done") status = "done";
  else status = "open";
  await db.update(schema.complexItems).set({ fields, status, updatedAt: new Date() }).where(eq(schema.complexItems.id, id));
  revalidatePath(`/complex/items/${id}`);
  revalidatePath("/complex", "layout");
}

// ── 안건 ───────────────────────────────────────────────────

export async function createAgenda(fd: FormData) {
  const { user, complex } = await requireMember();
  const title = str(fd, "title").slice(0, 120);
  if (!title) return;
  const db = await getDb();
  const [a] = await db
    .insert(schema.complexAgendas)
    .values({
      complexId: complex.id, authorId: user.id, title, body: str(fd, "body").slice(0, 8000),
      fundKey: optStr(fd, "fundKey"), payers: str(fd, "payers") === "lots" ? "lots" : "households", budget: optInt(fd, "budget"),
    })
    .returning();
  await notifyMembers(complex.id, `${complex.name} 새 안건: ${title}`, `/complex/agendas/${a.id}`, { officersOnly: true, except: user.id });
  back(`/complex/agendas/${a.id}`);
}

export async function updateAgendaBudget(id: string, fd: FormData) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db
    .update(schema.complexAgendas)
    .set({ fundKey: optStr(fd, "fundKey"), payers: str(fd, "payers") === "lots" ? "lots" : "households", budget: optInt(fd, "budget"), body: str(fd, "body").slice(0, 8000) })
    .where(and(eq(schema.complexAgendas.id, id), eq(schema.complexAgendas.complexId, complex.id)));
  back(`/complex/agendas/${id}`);
}

export async function addQuote(agendaId: string, fd: FormData) {
  const { complex } = await requireOfficer();
  const vendor = str(fd, "vendor").slice(0, 40);
  const amount = optInt(fd, "amount");
  if (!vendor || amount == null) return;
  const db = await getDb();
  const [a] = await db.select().from(schema.complexAgendas).where(and(eq(schema.complexAgendas.id, agendaId), eq(schema.complexAgendas.complexId, complex.id))).limit(1);
  if (!a) return;
  await db.insert(schema.complexQuotes).values({
    agendaId, vendor, amount,
    includes: str(fd, "includes").split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 15).join(", "),
    note: optStr(fd, "note"),
  });
  if (a.stage === "proposed") await db.update(schema.complexAgendas).set({ stage: "quotes" }).where(eq(schema.complexAgendas.id, agendaId));
  back(`/complex/agendas/${agendaId}`);
}

export async function chooseQuote(agendaId: string, quoteId: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const [a] = await db.select().from(schema.complexAgendas).where(and(eq(schema.complexAgendas.id, agendaId), eq(schema.complexAgendas.complexId, complex.id))).limit(1);
  if (!a) return;
  await db.update(schema.complexQuotes).set({ chosen: false }).where(eq(schema.complexQuotes.agendaId, agendaId));
  const [q] = await db.update(schema.complexQuotes).set({ chosen: true }).where(and(eq(schema.complexQuotes.id, quoteId), eq(schema.complexQuotes.agendaId, agendaId))).returning();
  if (q) await db.update(schema.complexAgendas).set({ budget: q.amount, vendor: q.vendor }).where(eq(schema.complexAgendas.id, agendaId));
  back(`/complex/agendas/${agendaId}`);
}

export async function deleteQuote(agendaId: string, quoteId: string) {
  await requireOfficer();
  const db = await getDb();
  await db.delete(schema.complexQuotes).where(and(eq(schema.complexQuotes.id, quoteId), eq(schema.complexQuotes.agendaId, agendaId)));
  back(`/complex/agendas/${agendaId}`);
}

export async function openVote(agendaId: string) {
  const { complex, user } = await requireOfficer();
  const db = await getDb();
  const [a] = await db
    .update(schema.complexAgendas)
    .set({ stage: "voting" })
    .where(and(eq(schema.complexAgendas.id, agendaId), eq(schema.complexAgendas.complexId, complex.id)))
    .returning();
  if (a) await notifyMembers(complex.id, `${complex.name} 투표해 주세요: ${a.title}`, `/complex/agendas/${a.id}`, { residentsOnly: a.payers === "households", except: user.id });
  back(`/complex/agendas/${agendaId}`);
}

export async function castVote(agendaId: string, choice: "yes" | "no") {
  const { user, home, complex, member } = await requireMember();
  const db = await getDb();
  const [a] = await db.select().from(schema.complexAgendas).where(and(eq(schema.complexAgendas.id, agendaId), eq(schema.complexAgendas.complexId, complex.id))).limit(1);
  if (!a || a.stage !== "voting") return;
  if (a.payers === "households" && !member.resident) return; // 입주 세대가 내는 돈은 입주 세대만 투표
  await db
    .insert(schema.complexVotes)
    .values({ agendaId, homeId: home.id, userId: user.id, choice })
    .onConflictDoUpdate({ target: [schema.complexVotes.agendaId, schema.complexVotes.homeId], set: { choice, userId: user.id, createdAt: new Date() } });
  revalidatePath(`/complex/agendas/${agendaId}`);
}

/** 투표를 마치고 결과를 결정 기록으로 남깁니다. */
export async function decideAgenda(agendaId: string, fd: FormData) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const [a] = await db.select().from(schema.complexAgendas).where(and(eq(schema.complexAgendas.id, agendaId), eq(schema.complexAgendas.complexId, complex.id))).limit(1);
  if (!a) return;
  const votes = await db.select().from(schema.complexVotes).where(eq(schema.complexVotes.agendaId, agendaId));
  const yes = votes.filter((v) => v.choice === "yes").length;
  const no = votes.length - yes;
  const approved = str(fd, "result") !== "reject";
  await db
    .update(schema.complexAgendas)
    .set({
      stage: approved ? "decided" : "rejected",
      votesYes: votes.length ? yes : a.votesYes,
      votesNo: votes.length ? no : a.votesNo,
      decision: optStr(fd, "decision") ?? (approved ? "진행하기로 했어요" : "하지 않기로 했어요"),
      decidedAt: str(fd, "decidedAt") || todayKST(),
    })
    .where(eq(schema.complexAgendas.id, agendaId));
  await notifyMembers(complex.id, `${complex.name} 결정: ${a.title} (${approved ? "진행" : "하지 않음"})`, `/complex/agendas/${agendaId}`);
  back(`/complex/agendas/${agendaId}`);
}

export async function setStage(agendaId: string, stage: string) {
  const { complex } = await requireOfficer();
  if (!["proposed", "quotes", "doing", "rejected"].includes(stage)) return;
  const db = await getDb();
  await db.update(schema.complexAgendas).set({ stage }).where(and(eq(schema.complexAgendas.id, agendaId), eq(schema.complexAgendas.complexId, complex.id)));
  back(`/complex/agendas/${agendaId}`);
}

/** 완료: 최종 금액을 장부에 지출로 올리고, 업체 수첩에 일과 보증을 남깁니다. */
export async function completeAgenda(agendaId: string, fd: FormData) {
  const { user, complex } = await requireOfficer();
  const db = await getDb();
  const [a] = await db.select().from(schema.complexAgendas).where(and(eq(schema.complexAgendas.id, agendaId), eq(schema.complexAgendas.complexId, complex.id))).limit(1);
  if (!a) return;
  const finalAmount = optInt(fd, "finalAmount");
  const vendor = optStr(fd, "vendor")?.slice(0, 40) ?? a.vendor;
  const warrantyUntil = optStr(fd, "warrantyUntil");
  const date = str(fd, "date") || todayKST();
  await db.update(schema.complexAgendas).set({ stage: "done", finalAmount, vendor, warrantyUntil }).where(eq(schema.complexAgendas.id, agendaId));
  if (finalAmount && fd.get("toLedger") === "on") {
    await db.insert(schema.complexLedger).values({
      complexId: complex.id, fundKey: a.fundKey ?? complex.funds[0]?.key ?? "residents", date, kind: "out", amount: finalAmount,
      title: a.title, memo: vendor ? `업체: ${vendor}` : null, imageIds: fd.getAll("imageIds").map(String).slice(0, 4), agendaId, createdBy: user.id,
    });
  }
  if (vendor) {
    const [v] = await db.select().from(schema.complexItems).where(and(eq(schema.complexItems.complexId, complex.id), eq(schema.complexItems.kind, "vendor"), eq(schema.complexItems.title, vendor))).limit(1);
    const job = `${date.slice(0, 7).replace("-", ".")} ${a.title}`;
    const fields = { ...(v?.fields ?? {}), lastJob: job, ...(finalAmount ? { amount: `${finalAmount.toLocaleString("ko-KR")}원` } : {}), ...(warrantyUntil ? { warrantyUntil } : {}) };
    if (v) await db.update(schema.complexItems).set({ fields, body: [v.body, `· ${job}${finalAmount ? ` ${finalAmount.toLocaleString("ko-KR")}원` : ""}`].filter(Boolean).join("\n"), updatedAt: new Date() }).where(eq(schema.complexItems.id, v.id));
    else await db.insert(schema.complexItems).values({ complexId: complex.id, kind: "vendor", title: vendor, body: `· ${job}`, fields, createdBy: user.id });
  }
  back(`/complex/agendas/${agendaId}`);
}

// ── 공개 장부 · 납부 ────────────────────────────────────────

export async function addLedger(fd: FormData) {
  const { user, complex } = await requireOfficer();
  const amount = optInt(fd, "amount");
  const title = str(fd, "title").slice(0, 120);
  const fundKey = str(fd, "fundKey");
  if (!amount || !title || !complex.funds.some((f) => f.key === fundKey)) return;
  const db = await getDb();
  await db.insert(schema.complexLedger).values({
    complexId: complex.id, fundKey, date: str(fd, "date") || todayKST(), kind: str(fd, "kind") === "in" ? "in" : "out", amount, title,
    memo: optStr(fd, "memo"), imageIds: fd.getAll("imageIds").map(String).slice(0, 4), createdBy: user.id,
  });
  back("/complex/ledger");
}

export async function deleteLedger(id: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db.delete(schema.complexLedger).where(and(eq(schema.complexLedger.id, id), eq(schema.complexLedger.complexId, complex.id)));
  back("/complex/ledger");
}

export async function setDue(unitId: string, year: number, fd: FormData) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const [u] = await db.select().from(schema.complexUnits).where(and(eq(schema.complexUnits.id, unitId), eq(schema.complexUnits.complexId, complex.id))).limit(1);
  if (!u) return;
  const paid = str(fd, "paid") === "yes";
  const values = { amount: optInt(fd, "amount"), paidAt: paid ? str(fd, "paidAt") || todayKST() : null, memo: optStr(fd, "memo") };
  await db
    .insert(schema.complexDues)
    .values({ complexId: complex.id, unitId, year, ...values })
    .onConflictDoUpdate({ target: [schema.complexDues.unitId, schema.complexDues.year], set: values });
  revalidatePath("/complex/ledger");
}

// ── 카톡 대화 가져오기 ─────────────────────────────────────

const KIND_SET = new Set(CANDIDATE_KINDS.map((k) => k.value));

/** 브라우저에서 뽑고 가린 후보만 받습니다. 원문 대화는 받지 않아요. */
export async function saveImport(payload: { label: string; stats: Record<string, string | number>; candidates: Candidate[] }) {
  const { user, complex } = await requireOfficer();
  const clean = (payload.candidates ?? [])
    .filter((c) => KIND_SET.has(c.kind) && typeof c.title === "string")
    .slice(0, 600)
    .map((c) => ({
      key: String(c.key).slice(0, 120), kind: c.kind, title: c.title.slice(0, 200), body: String(c.body ?? "").slice(0, 3000),
      date: /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : todayKST(),
      amount: Number.isFinite(c.amount) ? c.amount : undefined, due: c.due && /^\d{4}-\d{2}-\d{2}$/.test(c.due) ? c.due : undefined,
      masked: Boolean(c.masked), status: "new" as const,
      fields: cleanFields(c.fields), itemStatus: c.itemStatus && ITEM_STATUSES.has(c.itemStatus) ? c.itemStatus : undefined,
    }));
  const stats = Object.fromEntries(Object.entries(payload.stats ?? {}).filter(([, v]) => typeof v === "string" || typeof v === "number").slice(0, 10));
  const db = await getDb();
  const [imp] = await db.insert(schema.complexImports).values({ complexId: complex.id, userId: user.id, label: String(payload.label ?? "").slice(0, 80), stats, candidates: clean }).returning();
  return { id: imp.id };
}

/** 고른 후보를 각 자리(공지·결정·장부·백과…)에 넣고, 나머지는 건너뜀으로 표시합니다. */
export async function applyImport(importId: string, fd: FormData) {
  const { user, complex } = await requireOfficer();
  const db = await getDb();
  const [imp] = await db.select().from(schema.complexImports).where(and(eq(schema.complexImports.id, importId), eq(schema.complexImports.complexId, complex.id))).limit(1);
  if (!imp) return;
  const picked = new Set(fd.getAll("pick").map(String));
  const shown = new Set(fd.getAll("shown").map(String));
  const fund = str(fd, "fundKey") || complex.funds[0]?.key || "residents";
  const candidates = [...imp.candidates];
  for (const c of candidates) {
    if (c.status !== "new" || !shown.has(c.key)) continue;
    if (!picked.has(c.key)) {
      c.status = "skipped";
      continue;
    }
    const title = str(fd, `title:${c.key}`).slice(0, 200) || c.title;
    if (c.kind === "notice") {
      await db.insert(schema.complexNotices).values({ complexId: complex.id, authorId: user.id, title, body: c.body, sourceDate: c.date });
    } else if (c.kind === "decision") {
      await db.insert(schema.complexAgendas).values({ complexId: complex.id, authorId: user.id, title, body: c.body, stage: "decided", decision: "결과 기록 없음", decidedAt: c.date, source: "import" });
    } else if (c.kind === "spend") {
      await db.insert(schema.complexLedger).values({ complexId: complex.id, fundKey: fund, date: c.date, kind: "out", amount: c.amount ?? 0, title, memo: c.body.slice(0, 2000), createdBy: user.id });
    } else {
      const kind = c.kind === "doc" ? "doc" : c.kind === "vendor" ? "vendor" : c.kind === "equipment" ? "equipment" : c.kind === "todo" ? "todo" : "wiki";
      await db.insert(schema.complexItems).values({
        complexId: complex.id, kind, title, body: c.body, fields: c.fields ?? {}, source: "import", sourceDate: c.date, createdBy: user.id,
        status: c.itemStatus ?? (kind === "todo" ? "open" : kind === "doc" ? "elsewhere" : kind === "equipment" ? "in" : null), dueDate: c.due ?? null,
      });
    }
    c.status = "added";
  }
  await db.update(schema.complexImports).set({ candidates }).where(eq(schema.complexImports.id, importId));
  revalidatePath("/complex", "layout");
  const kind = str(fd, "kind");
  redirect(`/complex/import/${importId}${kind ? `?kind=${kind}` : ""}`);
}

export async function deleteImport(importId: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db.delete(schema.complexImports).where(and(eq(schema.complexImports.id, importId), eq(schema.complexImports.complexId, complex.id)));
  back("/complex/import");
}

// ── 엑셀로 한꺼번에 넣기 ────────────────────────────────────

const sheetSchema = z.object({
  label: z.string().trim().max(200).transform((v) => v.slice(0, 80)),
  rows: z
    .array(
      z.object({
        kind: z.enum(SHEET_KINDS.map((k) => k.value)),
        title: z.string().trim().min(1).max(200),
        body: z.string().max(8000),
        date: z.iso.date().nullable(),
        amount: z.number().int().min(0).max(2_000_000_000).nullable(),
        status: z.string().max(20).nullable(),
        fields: z.record(z.string().regex(/^[a-zA-Z]{1,20}$/), z.string().max(300)),
      }),
    )
    .min(1)
    .max(MAX_SHEET_ROWS),
});

/**
 * 엑셀에서 고른 줄을 각 자리(세대·장부·업체…)에 넣습니다. 파일은 브라우저에서 읽고, 여기에는 고른 줄만 옵니다.
 * 이미 있는 납부 기록은 덮어쓰지 않아요. 넣은 줄의 id를 남겨 두어 통째로 되돌릴 수 있습니다.
 */
export async function importComplexSheet(input: z.input<typeof sheetSchema>): Promise<{ id: string; skipped: number } | { error: string }> {
  const { user, complex } = await requireOfficer();
  const parsed = sheetSchema.safeParse(input);
  if (!parsed.success) return { error: "넣지 못한 줄이 있어요. 이름과 날짜, 금액을 확인해 주세요." };
  const { rows, label } = parsed.data;
  const of = (...kinds: SheetKind[]) => rows.filter((r) => kinds.includes(r.kind));
  if (of("ledger").some((r) => !r.date || !r.amount)) return { error: "날짜나 금액이 빈 수입·지출이 있어요." };

  const complexId = complex.id;
  const today = todayKST();
  const now = Date.now();
  // 목록이 표에 적힌 순서대로 보이도록 등록 시각을 1ms씩 어긋나게 넣습니다.
  const at = (i: number) => new Date(now + i);
  const saved: { key: string; kind: string; title: string; body: string; date: string; status: "added" }[] = [];
  const done = (list: typeof rows, ids: { id: string }[]) =>
    ids.forEach(({ id }, i) => saved.push({ key: id, kind: list[i].kind, title: list[i].title, body: "", date: list[i].date ?? today, status: "added" }));

  const db = await getDb();
  const id = await db.transaction(async (tx) => {
    const units = of("unit");
    if (units.length)
      done(units, await tx.insert(schema.complexUnits).values(units.map((r, i) => ({
        complexId, lotNo: (r.fields.lotNo ?? "").slice(0, 10), jibun: (r.fields.jibun ?? "").slice(0, 20), road: (r.fields.road ?? "").slice(0, 40), alias: (r.fields.alias ?? "").slice(0, 20),
        occupied: r.status !== "empty", contactKnown: r.fields.contact !== "no", memo: r.body || null, createdAt: at(i),
      }))).returning({ id: schema.complexUnits.id }));

    const dues = of("due");
    if (dues.length) {
      const all = await tx.select().from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complexId));
      for (const r of dues) {
        const u = findUnit(r.title, all);
        const year = Number(r.fields.year);
        if (!u || !(year >= 2000 && year <= 2100)) continue;
        const paid = r.status === "paid";
        const memo = [r.body, paid && !r.date ? "납부한 날은 표에 없어서 넣은 날로 적었어요" : ""].filter(Boolean).join("\n");
        const ids = await tx
          .insert(schema.complexDues)
          .values({ complexId, unitId: u.id, year, amount: r.amount, paidAt: paid ? (r.date ?? today) : null, memo: memo || null })
          .onConflictDoNothing()
          .returning({ id: schema.complexDues.id });
        done([r], ids);
      }
    }

    const ledger = of("ledger");
    if (ledger.length)
      done(ledger, await tx.insert(schema.complexLedger).values(ledger.map((r, i) => ({
        complexId, fundKey: complex.funds.find((f) => f.key === r.fields.fund)?.key ?? complex.funds[0]?.key ?? "residents", date: r.date!, kind: r.status === "in" ? "in" : "out",
        amount: r.amount!, title: r.title, memo: r.body || null, createdBy: user.id, createdAt: at(i),
      }))).returning({ id: schema.complexLedger.id }));

    const items = of("vendor", "equipment", "doc", "wiki", "todo");
    if (items.length)
      done(items, await tx.insert(schema.complexItems).values(items.map((r, i) => {
        const keys = ITEM_FIELDS[r.kind as ItemKind].map((f) => f.key);
        return {
          complexId, kind: r.kind, title: r.title.slice(0, 120), body: r.body, source: "import", createdBy: user.id, createdAt: at(i), updatedAt: at(-i),
          fields: Object.fromEntries(Object.entries(r.fields).filter(([k, v]) => keys.includes(k) && v)),
          status: r.status && ITEM_STATUSES.has(r.status) ? r.status : null, dueDate: r.kind === "todo" ? r.date : null,
        };
      })).returning({ id: schema.complexItems.id }));

    const decisions = of("decision");
    if (decisions.length)
      done(decisions, await tx.insert(schema.complexAgendas).values(decisions.map((r, i) => {
        const n = (v?: string) => (v && /^\d{1,4}$/.test(v) ? Number(v) : null);
        return {
          complexId, authorId: user.id, title: r.title.slice(0, 120), body: r.body, source: "import", createdAt: at(-i),
          stage: ["decided", "done", "rejected"].includes(r.status ?? "") ? r.status! : "decided", decision: r.fields.decision || "결과 기록 없음", decidedAt: r.date,
          votesYes: n(r.fields.yes), votesNo: n(r.fields.no), vendor: r.fields.vendor || null, budget: r.amount, finalAmount: r.status === "done" ? r.amount : null,
        };
      })).returning({ id: schema.complexAgendas.id }));

    const notices = of("notice");
    if (notices.length)
      done(notices, await tx.insert(schema.complexNotices).values(notices.map((r, i) => ({
        complexId, authorId: user.id, title: r.title.slice(0, 120), body: r.body, sourceDate: r.date, createdAt: at(-i),
      }))).returning({ id: schema.complexNotices.id }));

    if (!saved.length) return null;
    const [imp] = await tx.insert(schema.complexImports).values({ complexId, userId: user.id, label, stats: { source: "sheet", items: saved.length }, candidates: saved }).returning({ id: schema.complexImports.id });
    return imp.id;
  });
  if (!id) return { error: "새로 넣을 것이 없어요. 이미 기록한 납부 내역일 수 있어요." };
  revalidatePath("/complex", "layout");
  return { id, skipped: rows.length - saved.length };
}

/** 엑셀로 넣은 묶음을 통째로 뺍니다. 그사이 회원이 연결됐거나 납부 기록이 따로 생긴 세대는 남겨 둬요. */
export async function undoComplexSheet(importId: string) {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const kept = await db.transaction(async (tx) => {
    const [imp] = await tx.select().from(schema.complexImports).where(and(eq(schema.complexImports.id, importId), eq(schema.complexImports.complexId, complex.id))).limit(1);
    if (!imp || imp.stats.source !== "sheet") return 0;
    const ids = (...kinds: SheetKind[]) => imp.candidates.filter((c) => kinds.includes(c.kind as SheetKind)).map((c) => c.key);
    const del = async (t: typeof schema.complexDues | typeof schema.complexLedger | typeof schema.complexItems | typeof schema.complexAgendas | typeof schema.complexNotices, list: string[]) => {
      if (list.length) await tx.delete(t).where(and(eq(t.complexId, complex.id), inArray(t.id, list)));
    };
    await del(schema.complexDues, ids("due"));
    await del(schema.complexLedger, ids("ledger"));
    await del(schema.complexItems, ids("vendor", "equipment", "doc", "wiki", "todo"));
    await del(schema.complexAgendas, ids("decision"));
    await del(schema.complexNotices, ids("notice"));
    const units = ids("unit");
    let left = 0;
    if (units.length) {
      const linked = await tx.select({ id: schema.complexMembers.unitId }).from(schema.complexMembers).where(inArray(schema.complexMembers.unitId, units));
      const owing = await tx.select({ id: schema.complexDues.unitId }).from(schema.complexDues).where(inArray(schema.complexDues.unitId, units));
      const keep = [...new Set([...linked, ...owing].map((x) => x.id!))];
      left = keep.length;
      await tx.delete(schema.complexUnits).where(and(eq(schema.complexUnits.complexId, complex.id), inArray(schema.complexUnits.id, units), keep.length ? notInArray(schema.complexUnits.id, keep) : undefined));
    }
    await tx.delete(schema.complexImports).where(eq(schema.complexImports.id, importId));
    return left;
  });
  back(`/complex/import?undone=1${kept ? `&kept=${kept}` : ""}`);
}
