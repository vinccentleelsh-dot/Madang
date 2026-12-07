import Link from "next/link";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { tasksForMonth, upcoming } from "@/lib/tasks";
import { getWeather } from "@/lib/weather";
import { geocode } from "@/lib/geo";
import { getFeed } from "@/lib/feed";
import { visibleTools } from "@/lib/toolsQuery";
import { HOUSE_TYPES, STRUCTURES, labelOf } from "@/lib/constants";
import { Thumb } from "@/components/ui";
import { TaskRow } from "@/components/TaskRow";
import { cn, distLabel, imgSrc, nowKST, todayKST } from "@/lib/util";

export default async function HomePage() {
  const { user, home } = await requireHome();
  // 가입 때 위치를 못 찾았으면 한 번 더 찾아 저장 (날씨·이웃 거리용)
  if (home.lat == null) {
    const pos = await geocode(home.address, `${home.sido} ${home.sigungu}`, home.village);
    if (pos) {
      const db0 = await getDb();
      await db0.update(schema.homes).set(pos).where(eq(schema.homes.id, home.id));
      Object.assign(home, pos);
    }
  }
  const { year, month } = nowKST();
  const today = todayKST();
  const db = await getDb();
  const [tasks, weather, feed, tools, recent, [{ n: productCount }], [{ n: unread }]] = await Promise.all([
    tasksForMonth(home, year, month),
    getWeather(home.lat, home.lng),
    getFeed(home, { limit: 2 }),
    visibleTools(home),
    db.select().from(schema.products).where(eq(schema.products.homeId, home.id)).orderBy(desc(schema.products.createdAt)).limit(3),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.products).where(eq(schema.products.homeId, home.id)),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.notifications).where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt))),
  ]);
  const week = upcoming(tasks, today).slice(0, 4);
  const tool = tools.find((t) => !t.mine && !t.busy);

  return (
    <main className="space-y-5 p-4 pt-6">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-[13px] text-mute">
            {home.sigungu} · {labelOf(HOUSE_TYPES, home.houseType)}
            {home.structure !== "unknown" && ` · ${labelOf(STRUCTURES, home.structure)}`}
          </p>
          <h1 className="text-[24px] font-extrabold">{home.name}</h1>
        </div>
        <Link href="/notifications" className="relative grid size-10 place-items-center rounded-full bg-white text-lg ring-1 ring-line" aria-label="알림">
          🔔
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-warn px-1 text-[11px] font-bold text-white">{unread}</span>}
        </Link>
      </header>

      {weather ? (
        <section className={cn("card overflow-hidden", weather.alerts.some((a) => a.level === "warn") && "border-warn/40")}>
          <div className="flex items-center gap-4 p-4">
            <p className="text-[36px] font-extrabold leading-none">{weather.temp != null ? `${Math.round(weather.temp)}°` : "-"}</p>
            <div className="text-[14px]">
              <p className="font-semibold">{weather.sky}</p>
              <p className="text-mute">
                {weather.todayMin != null && `최저 ${Math.round(weather.todayMin)}°`}
                {weather.tomorrowMin != null && ` · 내일 새벽 ${Math.round(weather.tomorrowMin)}°`}
              </p>
            </div>
            <p className="ml-auto text-[11px] text-mute">{weather.source === "kma" ? "기상청" : "Open-Meteo"}</p>
          </div>
          {weather.alerts.map((a) => (
            <p key={a.text} className={cn("border-t px-4 py-3 text-[14px] font-medium", a.level === "warn" ? "border-warn/20 bg-orange-50 text-warn" : "border-line bg-moss-50 text-moss-800")}>
              {a.level === "warn" ? "⚠️ " : "ℹ️ "}
              {a.text}
            </p>
          ))}
        </section>
      ) : (
        <Link href="/my/edit" className="card block p-4 text-[14px] text-mute">🌤️ 집 위치를 찾지 못해 날씨를 못 보여 드려요. 주소를 다시 골라 주세요.</Link>
      )}

      <section>
        <div className="mb-2 flex items-end justify-between">
          <h2 className="section-title">다가오는 할 일</h2>
          <Link href="/care" className="text-[13px] font-semibold text-moss-700">캘린더 보기 ›</Link>
        </div>
        <div className="card divide-y divide-line">
          {week.length ? week.map((t) => <TaskRow key={t.key} t={t} today={today} />) : <p className="p-4 text-[14px] text-mute">이번 달 할 일을 다 했어요 👏</p>}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-end justify-between">
          <h2 className="section-title">최근 기록한 제품</h2>
          <Link href="/products" className="text-[13px] font-semibold text-moss-700">전체 {productCount}개 ›</Link>
        </div>
        {recent.length > 0 && (
          <div className="mb-2 grid grid-cols-3 gap-2">
            {recent.map((p) => (
              <Link key={p.id} href={`/products/${p.id}`} className="card overflow-hidden">
                <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} className="aspect-square w-full rounded-none" />
                <div className="p-2">
                  <p className="truncate text-[13px] font-semibold">{p.name}</p>
                  <p className="truncate text-[11px] text-mute">{p.place ?? " "}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
        <Link href="/products/new" className="btn-soft w-full border border-dashed border-moss-300">+ 산 제품·자재 기록하기</Link>
      </section>

      <section>
        <div className="mb-2 flex items-end justify-between">
          <h2 className="section-title">이웃 소식</h2>
          <Link href="/neighbors" className="text-[13px] font-semibold text-moss-700">더 보기 ›</Link>
        </div>
        <div className="space-y-2">
          {feed.map((r) => (
            <Link key={r.post.id} href={`/neighbors/posts/${r.post.id}`} className="card block p-4">
              <p className="text-[12px] text-moss-600">{r.near ? `동네 이웃 · ${distLabel(r.km)}` : r.sigungu}</p>
              <p className="font-semibold">{r.post.title}</p>
              <p className="text-[12px] text-mute">댓글 {r.comments}</p>
            </Link>
          ))}
          {tool && (
            <Link href={`/neighbors/tools/${tool.tool.id}`} className="card flex items-center gap-3 p-4">
              <Thumb src={imgSrc(tool.tool.imageId)} fallback="🧰" className="size-12" />
              <div>
                <p className="text-[12px] text-moss-600">공구 나눔 · {distLabel(tool.km)}</p>
                <p className="font-semibold">{tool.tool.name} 빌릴 수 있어요</p>
                <p className="text-[12px] text-mute">{tool.village} 이웃 · 대여 {tool.count}회</p>
              </div>
            </Link>
          )}
          {feed.length === 0 && !tool && (
            <Link href="/neighbors/posts/new" className="card block p-4 text-[14px] text-mute">아직 이웃 글이 없어요. 첫 인사를 남겨 보세요 👋</Link>
          )}
        </div>
      </section>
    </main>
  );
}
