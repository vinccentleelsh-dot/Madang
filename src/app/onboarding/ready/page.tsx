import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { HOUSE_TYPES, STRUCTURES, labelOf } from "@/lib/constants";
import { tasksForMonth } from "@/lib/tasks";
import { nearbyHomes } from "@/lib/neighbors";
import { aiEnabled } from "@/lib/ai";
import { nowKST } from "@/lib/util";
import { CalendarCheck, Check, Snowflake, UsersRound } from "lucide-react";

export default async function ReadyPage() {
  const { home } = await requireHome();
  const { year, month } = nowKST();
  const tasks = await tasksForMonth(home, year, month);
  const near = (await nearbyHomes(home)).filter((n) => n.homeId !== home.id);
  const db = await getDb();
  const tools = near.length
    ? (await db.select({ id: schema.tools.id }).from(schema.tools).where(and(inArray(schema.tools.homeId, near.map((n) => n.homeId)), eq(schema.tools.active, true)))).length
    : 0;
  const summary = `${home.sigungu} · ${labelOf(HOUSE_TYPES, home.houseType)}${home.structure !== "unknown" ? " · " + labelOf(STRUCTURES, home.structure) : ""}`;

  return (
    <main className="flex min-h-dvh flex-col p-6 pt-14">
      <div className="grid size-16 place-items-center lacquer rounded-full motion-safe:animate-[rise-in_480ms_var(--ease-out-soft)_both]"><Check size={30} strokeWidth={2.6} aria-hidden /></div>
      <h1 className="mt-6 text-[28px] font-display font-semibold tracking-[-0.03em]">준비됐어요</h1>
      <p className="mt-2 text-[15px] text-mute">{summary}에 맞춰 이렇게 시작해요.</p>
      <ul className="reveal mt-8 space-y-3">
        <li className="card flex items-start gap-3.5 p-4">
          <span className="icon-tile size-11"><CalendarCheck size={21} strokeWidth={1.8} aria-hidden /></span>
          <div className="flex-1">
          <p className="font-bold">계절 알림</p>
          <p className="mt-1 text-[14px] text-mute">{month}월 할 일 {tasks.length}개를 관리 캘린더에 넣었어요.</p>
          </div>
        </li>
        <li className="card flex items-start gap-3.5 p-4">
          <span className="icon-tile size-11"><UsersRound size={21} strokeWidth={1.8} aria-hidden /></span>
          <div className="flex-1">
          <p className="font-bold">우리 동네</p>
          <p className="mt-1 text-[14px] text-mute">
            {near.length > 0
              ? `가까운 단독주택 이웃 ${near.length}집, 빌릴 수 있는 장비 ${tools}개가 있어요.`
              : "아직 근처에 가입한 이웃이 없어요. 첫 글을 남기면 이웃이 생길 때 바로 보여요."}
          </p>
          </div>
        </li>
        <li className="card flex items-start gap-3.5 p-4">
          <span className="icon-tile size-11"><Snowflake size={21} strokeWidth={1.8} aria-hidden /></span>
          <div className="flex-1">
          <p className="font-bold">날씨 알림</p>
          <p className="mt-1 text-[14px] text-mute">
            {home.lat != null ? "영하 7도 아래 예보가 나오면 동파 방지 할 일을 홈에 띄워요." : "위치를 찾지 못해 날씨는 잠시 꺼 둘게요. 내 집에서 주소를 다시 고르면 켜져요."}
          </p>
          </div>
        </li>
      </ul>
      <div className="mt-auto space-y-3 pt-10">
        <Link href="/home" className="btn-primary w-full">홈으로</Link>
        {aiEnabled() && <Link href="/my/register" className="btn-ghost w-full">건축물대장으로 집 정보 채우기</Link>}
        <Link href="/products/new" className="btn-ghost w-full">산 제품 하나 기록해 보기</Link>
      </div>
    </main>
  );
}
