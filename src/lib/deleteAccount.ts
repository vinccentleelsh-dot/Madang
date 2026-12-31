import "server-only";
import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getMemberships } from "@/lib/complex";
import { complexLink } from "@/lib/complexChoice";
import { pushLater } from "@/lib/notify";
import { imagesToKeep, planComplexExit } from "@/lib/leaving";

/** 탈퇴 화면에 보여 줄 내용: 지워지는 것 개수와 단지 처리 방식 */
export async function deletionSummary(userId: string) {
  const db = await getDb();
  const [home] = await db.select({ id: schema.homes.id }).from(schema.homes).where(eq(schema.homes.ownerId, userId)).limit(1);
  const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const homeId = home?.id ?? "";
  const [products, drawings, gardenPhotos, plantLogs, posts, tools, images] = await Promise.all([
    n(db.select({ n: count() }).from(schema.products).where(eq(schema.products.homeId, homeId))),
    n(db.select({ n: count() }).from(schema.drawings).where(and(eq(schema.drawings.homeId, homeId), isNotNull(schema.drawings.info)))),
    n(db.select({ n: count() }).from(schema.gardenPhotos).where(eq(schema.gardenPhotos.homeId, homeId))),
    n(db.select({ n: count() }).from(schema.plantLogs).where(eq(schema.plantLogs.homeId, homeId))),
    n(db.select({ n: count() }).from(schema.posts).where(eq(schema.posts.userId, userId))),
    n(db.select({ n: count() }).from(schema.tools).where(eq(schema.tools.ownerId, userId))),
    n(db.select({ n: count() }).from(schema.images).where(eq(schema.images.userId, userId))),
  ]);
  const complexes = await Promise.all(
    (await getMemberships(userId)).map(async ({ complex, member }) => {
      const { plan, successorName } = await complexPlan(userId, complex.id);
      return { id: complex.id, name: complex.name, open: complex.status === "open", status: member.status, plan, successorName };
    }),
  );
  return {
    counts: { products, drawings, gardenPhotos, plantLogs, posts, tools, images },
    complexes,
  };
}

async function complexPlan(userId: string, complexId: string) {
  const db = await getDb();
  const rows = await db
    .select({ m: schema.complexMembers, nickname: schema.users.nickname })
    .from(schema.complexMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.complexMembers.userId))
    .where(eq(schema.complexMembers.complexId, complexId));
  const plan = planComplexExit(userId, rows.map((r) => r.m));
  const successorName = plan.kind === "handover" ? (rows.find((r) => r.m.userId === plan.successorUserId)?.nickname ?? null) : null;
  return { plan, successorName, members: rows };
}

/**
 * 카카오 연결 끊기 (KAKAO_ADMIN_KEY가 있을 때만). 실패해도 탈퇴는 계속합니다.
 * 키가 없으면 이용자가 카카오 계정 설정 > 연결된 서비스 관리에서 끊을 수 있습니다.
 */
async function unlinkKakao(providerUserId: string) {
  const key = process.env.KAKAO_ADMIN_KEY?.trim();
  if (!key) return false;
  try {
    const res = await fetch("https://kapi.kakao.com/v1/user/unlink", {
      method: "POST",
      headers: { Authorization: `KakaoAK ${key}`, "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body: new URLSearchParams({ target_id_type: "user_id", target_id: providerUserId }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * 회원 탈퇴: 계정과 내 집 기록, 이웃 글, 공구, 사진, 로그인 연결을 모두 지웁니다.
 * 단지에는 공동 기록(공지·안건·장부·백과)이 작성자 없이 남고, 거기에 쓰인 사진도 남습니다.
 * 내가 유일한 대표면 운영진(없으면 가장 먼저 승인된 세대)에게 대표를 넘기고,
 * 승인된 회원이 나 혼자면 단지를 통째로 정리합니다.
 */
export async function deleteAccount(userId: string) {
  const db = await getDb();
  const exits = await Promise.all((await getMemberships(userId)).map(async (m) => ({ ...m, ...(await complexPlan(userId, m.complex.id)) })));

  const kakao = await db
    .select({ uid: schema.oauthAccounts.providerUserId })
    .from(schema.oauthAccounts)
    .where(and(eq(schema.oauthAccounts.userId, userId), eq(schema.oauthAccounts.provider, "kakao")));
  for (const k of kakao) await unlinkKakao(k.uid);

  // 탈퇴가 끝난 뒤에 기기로 보낼 알림
  const later: (typeof schema.notifications.$inferInsert)[] = [];
  await db.transaction(async (tx) => {
    for (const { complex: c, member, plan, members } of exits) {
      if (plan.kind === "deleteComplex") {
        const pending = members.filter((r) => r.m.userId !== userId && r.m.status !== "approved");
        if (pending.length) {
          const notices = pending.map((r) => ({ userId: r.m.userId, kind: "complex", title: `가입을 요청한 ${c.name} 공간이 없어져서 요청이 취소됐어요`, href: "/complex" }));
          await tx.insert(schema.notifications).values(notices);
          later.push(...notices);
        }
        await tx.delete(schema.complexes).where(eq(schema.complexes.id, c.id));
      } else if (plan.kind === "handover") {
        await tx
          .update(schema.complexMembers)
          .set({ role: "leader" })
          .where(and(eq(schema.complexMembers.complexId, c.id), eq(schema.complexMembers.userId, plan.successorUserId)));
        const notice = {
          userId: plan.successorUserId,
          kind: "complex",
          title: `대표가 탈퇴해서 ${c.name} 대표를 맡게 됐어요. 다른 분께 넘기려면 회원 관리에서 바꿔 주세요`,
          href: complexLink(c.id, "/complex/members"),
        };
        await tx.insert(schema.notifications).values(notice);
        later.push(notice);
      }

      // 단지가 남으면 그 단지 자료·영수증에 쓰인 내 사진은 남깁니다 (작성자만 비움)
      if (plan.kind !== "deleteComplex" && member.status === "approved") {
        const mine = (await tx.select({ id: schema.images.id }).from(schema.images).where(eq(schema.images.userId, userId))).map((r) => r.id);
        if (mine.length) {
          const [items, ledger] = await Promise.all([
            tx.select({ ids: schema.complexItems.imageIds }).from(schema.complexItems).where(eq(schema.complexItems.complexId, c.id)),
            tx.select({ ids: schema.complexLedger.imageIds }).from(schema.complexLedger).where(eq(schema.complexLedger.complexId, c.id)),
          ]);
          const keep = imagesToKeep(mine, [...items, ...ledger].map((r) => r.ids));
          if (keep.length) await tx.update(schema.images).set({ userId: null }).where(inArray(schema.images.id, keep));
        }
      }
    }

    await tx.delete(schema.images).where(eq(schema.images.userId, userId));
    // 나머지(세션, 로그인 연결, 집과 그 기록, 글·댓글, 공구·대여, 알림, 단지 회원 자격)는 외래 키로 함께 지워집니다.
    await tx.delete(schema.users).where(eq(schema.users.id, userId));
  });
  for (const n of later) pushLater(n.userId, n.kind, n.title, n.href ?? undefined);
}
