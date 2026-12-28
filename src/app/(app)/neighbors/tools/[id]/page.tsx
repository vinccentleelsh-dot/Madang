import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { nearbyHomes } from "@/lib/neighbors";
import { TOOL_KINDS, labelOf } from "@/lib/constants";
import { TOOL_ART } from "@/components/art";
import { Header, Notice, PC_COL, PC_SPLIT, Thumb } from "@/components/ui";
import { cn, distLabel, imgSrc, shortDate, todayKST } from "@/lib/util";
import { RequestForm } from "./RequestForm";
import { setToolActive } from "../actions";

const STATUS: Record<string, string> = { requested: "요청", accepted: "수락됨", active: "대여 중", returned: "반납 확인 대기", completed: "완료", declined: "거절", cancelled: "취소" };

export default async function ToolPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, home } = await requireHome();
  const { id } = await params;
  const db = await getDb();
  const [row] = await db
    .select({ tool: schema.tools, nickname: schema.users.nickname })
    .from(schema.tools)
    .innerJoin(schema.users, eq(schema.users.id, schema.tools.ownerId))
    .where(eq(schema.tools.id, id))
    .limit(1);
  if (!row) notFound();
  const { tool } = row;
  const mine = tool.ownerId === user.id;
  const near = (await nearbyHomes(home)).find((n) => n.homeId === tool.homeId);
  if (!mine && !near) notFound(); // 이웃 범위 밖
  const rentals = await db
    .select({ r: schema.rentals, nickname: schema.users.nickname })
    .from(schema.rentals)
    .innerJoin(schema.users, eq(schema.users.id, schema.rentals.borrowerId))
    .where(eq(schema.rentals.toolId, id))
    .orderBy(desc(schema.rentals.createdAt));
  const done = rentals.filter((x) => x.r.status === "completed");
  const late = rentals.filter((x) => x.r.returnedAt && x.r.returnedAt.toISOString().slice(0, 10) > x.r.endDate).length;
  const busy = rentals.filter((x) => ["requested", "accepted", "active"].includes(x.r.status)).map((x) => ({ start: x.r.startDate, end: x.r.endDate }));
  const myOpen = rentals.find((x) => x.r.borrowerId === user.id && ["requested", "accepted", "active", "returned"].includes(x.r.status));
  const reviews = done.filter((x) => x.r.reviewTags?.length).slice(0, 5);
  const [{ n: ownerCount }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.rentals)
    .where(and(eq(schema.rentals.status, "completed"), inArray(schema.rentals.toolId, db.select({ id: schema.tools.id }).from(schema.tools).where(eq(schema.tools.ownerId, tool.ownerId)))));

  return (
    <>
      <Header title="공구 나눔" back="/neighbors?tab=tools" />
      <main className={PC_SPLIT}>
        <Thumb src={imgSrc(tool.imageId)} className="mb-4 aspect-[4/3] w-full rounded-2xl pc:sticky pc:top-24 pc:mb-0" art={TOOL_ART[tool.kind] ?? TOOL_ART.etc} />
        <div className={cn(PC_COL, "space-y-4")}>
        <div>
          <p className="text-[13px] font-semibold text-mute">{labelOf(TOOL_KINDS, tool.kind)} · 무료 나눔{tool.scope === "complex" && " · 우리 단지"}</p>
          <h2 className="text-[22px] font-display font-extrabold">{tool.name}</h2>
          <p className="text-[14px] text-mute">{mine ? "내 장비" : `${row.nickname} · ${distLabel(near?.km ?? null)} · ${near?.village}`}</p>
          <p className="mt-1 text-[13px] text-mute">빌려준 횟수 {done.length}회 · 반납 지연 {late}회{!mine && ` · ${row.nickname}님 전체 나눔 ${ownerCount}회`}</p>
        </div>
        <dl className="card divide-y divide-line text-[15px]">
          {[
            ["기간", "기본 2박 3일, 1회 연장"],
            ["보증금", tool.deposit ?? "없음"],
            ["소모품", tool.supply ?? "-"],
            ["주의점", tool.conditions ?? "-"],
          ].map(([k, v]) => (
            <div key={k} className="flex gap-3 px-4 py-3">
              <dt className="w-16 shrink-0 text-mute">{k}</dt>
              <dd className="whitespace-pre-wrap">{v}</dd>
            </div>
          ))}
        </dl>

        {mine ? (
          <>
            <form action={setToolActive.bind(null, tool.id, !tool.active)} className="card flex items-center justify-between p-4">
              <span className="font-semibold">{tool.active ? "이웃에게 보이는 중" : "숨김 상태"}</span>
              <button className="btn-ghost !py-2 text-[14px]">{tool.active ? "잠시 숨기기" : "다시 보이기"}</button>
            </form>
            <section className="space-y-2">
              <h3 className="font-bold">대여 요청</h3>
              {rentals.length === 0 && <p className="text-[14px] text-mute">아직 요청이 없어요.</p>}
              {rentals.map(({ r, nickname }) => (
                <Link key={r.id} href={`/neighbors/rentals/${r.id}`} className="card flex items-center justify-between p-3">
                  <span>{nickname} · {shortDate(r.startDate)}~{shortDate(r.endDate)}</span>
                  <span className="text-[13px] font-semibold text-ink">{STATUS[r.status]}</span>
                </Link>
              ))}
            </section>
          </>
        ) : myOpen ? (
          <Link href={`/neighbors/rentals/${myOpen.r.id}`} className="btn-primary w-full">진행 중인 대여 보기 ({STATUS[myOpen.r.status]})</Link>
        ) : tool.active ? (
          <div className="card p-4">
            <RequestForm toolId={tool.id} busy={busy} today={todayKST()} />
          </div>
        ) : (
          <p className="text-center text-mute">지금은 빌릴 수 없어요.</p>
        )}

        {reviews.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-bold">후기</h3>
            {reviews.map(({ r, nickname }) => (
              <div key={r.id} className="card p-3 text-[14px]">
                <p className="text-[12px] text-mute">{nickname} · {shortDate(r.endDate)}</p>
                <p className="mt-1">{r.reviewTags!.join(" · ")}</p>
                {r.reviewText && <p className="text-mute">{r.reviewText}</p>}
              </div>
            ))}
          </section>
        )}
        <Notice>앱은 대여 당사자가 아니에요. 빌린 물건 파손은 개인 보험으로 보상되지 않을 수 있어요.</Notice>
        </div>
      </main>
    </>
  );
}
