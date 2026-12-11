"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { ITEM_FIELDS, ITEM_KINDS, type ItemKind, getMembership, notifyMembers, requireMember, requireOfficer, syncHomeComplex } from "@/lib/complex";
import { CANDIDATE_KINDS, type Candidate } from "@/lib/kakaoImport";
import { ITEM_STATUSES, cleanFields } from "@/lib/guideFile";
import { notify } from "@/lib/notify";
import { optInt, optStr, str, todayKST } from "@/lib/util";

const back = (p: string) => {
  revalidatePath("/complex", "layout");
  redirect(p);
};

// ── 만들기 · 가입 · 승인 ───────────────────────────────────

export async function createComplex(_: { error?: string } | undefined, fd: FormData) {
  const { user, home } = await requireHome();
  const name = str(fd, "name").slice(0, 40);
  if (!name) return { error: "단지 이름을 적어 주세요" };
  if (await getMembership(user.id)) return { error: "이미 단지에 들어가 있어요" };
  const db = await getDb();
  const code = randomBytes(4).toString("hex").toUpperCase();
  const [c] = await db
    .insert(schema.complexes)
    .values({ code, name, createdBy: user.id, households: optInt(fd, "households") ?? 0, lots: optInt(fd, "lots") ?? 0 })
    .returning();
  await db.insert(schema.complexMembers).values({
    complexId: c.id, userId: user.id, homeId: home.id, role: "leader", title: optStr(fd, "title"), status: "approved", approvedAt: new Date(),
  });
  await syncHomeComplex([home.id], c);
  back("/complex");
}

export async function joinComplex(_: { error?: string } | undefined, fd: FormData) {
  const { user, home } = await requireHome();
  const code = str(fd, "code").toUpperCase();
  const db = await getDb();
  const [c] = await db.select().from(schema.complexes).where(eq(schema.complexes.code, code)).limit(1);
  if (!c) return { error: "초대 코드를 다시 확인해 주세요" };
  if (await getMembership(user.id)) return { error: "이미 단지에 들어가 있어요" };
  await db.insert(schema.complexMembers).values({
    complexId: c.id, userId: user.id, homeId: home.id, status: "pending",
    resident: str(fd, "resident") !== "no", note: optStr(fd, "note")?.slice(0, 80),
  });
  await notifyMembers(c.id, `${user.nickname}님이 ${c.name} 가입을 요청했어요`, "/complex/members", { officersOnly: true });
  back("/complex");
}

export async function leaveComplex() {
  const { user, home } = await requireHome();
  const m = await getMembership(user.id);
  if (!m) return;
  const db = await getDb();
  await db.delete(schema.complexMembers).where(eq(schema.complexMembers.id, m.member.id));
  await syncHomeComplex([home.id], null);
  await db.update(schema.tools).set({ scope: "neighborhood" }).where(eq(schema.tools.homeId, home.id));
  back("/complex");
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
    await syncHomeComplex([m.homeId], complex);
    await notify(m.userId, "complex", `${complex.name} 가입이 승인됐어요. 새로 오신 분이 읽을 공지를 확인해 주세요`, "/complex");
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
  if (m) await syncHomeComplex([m.homeId], null);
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
    .set({ name, households: optInt(fd, "households") ?? 0, lots: optInt(fd, "lots") ?? 0, feeGuide: optStr(fd, "feeGuide"), accounts, funds: funds.length ? funds : complex.funds })
    .where(eq(schema.complexes.id, complex.id));
  if (name !== complex.name) {
    const homes = await db.select({ id: schema.complexMembers.homeId }).from(schema.complexMembers).where(and(eq(schema.complexMembers.complexId, complex.id), eq(schema.complexMembers.status, "approved")));
    await syncHomeComplex(homes.map((h) => h.id), { code: complex.code, name });
  }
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
  await notifyMembers(complex.id, `📢 단지 공지: ${title}`, `/complex/notices/${n.id}`, { residentsOnly: audience === "residents", except: user.id });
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
  await db.update(schema.complexNotices).set({ shareToken: n.shareToken ? null : randomBytes(12).toString("base64url") }).where(eq(schema.complexNotices.id, id));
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
  await notifyMembers(complex.id, `새 안건: ${title}`, `/complex/agendas/${a.id}`, { officersOnly: true, except: user.id });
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
  if (a) await notifyMembers(complex.id, `🗳️ 투표해 주세요: ${a.title}`, `/complex/agendas/${a.id}`, { residentsOnly: a.payers === "households", except: user.id });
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
  await notifyMembers(complex.id, `결정: ${a.title} (${approved ? "진행" : "하지 않음"})`, `/complex/agendas/${agendaId}`);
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
