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
import { Bell, ChevronRight, CloudSun, Info, MessageCircle, Plus, Toolbox, TriangleAlert } from "lucide-react";
import { Thumb } from "@/components/ui";
import { TaskRow } from "@/components/TaskRow";
import { cn, distLabel, imgSrc, nowKST, roughPos, todayKST } from "@/lib/util";

export default async function HomePage() {
  const { user, home } = await requireHome();
  // 가입 때 위치를 못 찾았으면 한 번 더 찾아 저장 (날씨·이웃 거리용)
  if (home.lat == null) {
    const found = await geocode(home.address, `${home.sido} ${home.sigungu}`, home.village);
    if (found) {
      const pos = roughPos(found);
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
    <main className="reveal page-wide space-y-8 px-4 pb-6 pt-5 pc:grid pc:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] pc:grid-rows-[auto_1fr] pc:gap-8 pc:space-y-0 pc:pt-8">
      {/* 옻칠 패널: 집 이름과 오늘 날씨 */}
      <section className="lacquer-card relative overflow-hidden px-5 pb-5 pt-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[12px] font-medium tracking-[0.02em] text-white/60">
              {home.sigungu} · {labelOf(HOUSE_TYPES, home.houseType)}
              {home.structure !== "unknown" && ` · ${labelOf(STRUCTURES, home.structure)}`}
            </p>
            <h1 className="font-display mt-1.5 text-[28px] font-semibold leading-tight">{home.name}</h1>
          </div>
          <Link
            href="/notifications"
            className="relative grid size-10 place-items-center rounded-full bg-white/10 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_0_0_1px_rgb(255_255_255/0.08)] transition active:scale-95"
            aria-label={unread > 0 ? `알림 ${unread}개` : "알림"}
          >
            <Bell size={18} strokeWidth={1.8} aria-hidden />
            {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-brass px-1 text-[10px] font-bold leading-[18px] text-white">{unread}</span>}
          </Link>
        </div>

        <div className="mt-6 h-px bg-gradient-to-r from-white/0 via-white/15 to-white/0" />

        {weather ? (
          <div className="mt-4">
            <div className="flex items-end gap-4">
              <p className="font-display text-[44px] font-medium leading-none tracking-[-0.04em]">{weather.temp != null ? `${Math.round(weather.temp)}°` : "–"}</p>
              <div className="pb-1 text-[13px]">
                <p className="font-semibold">{weather.sky}</p>
                <p className="text-white/60">
                  {weather.todayMin != null && `최저 ${Math.round(weather.todayMin)}°`}
                  {weather.tomorrowMin != null && ` · 내일 새벽 ${Math.round(weather.tomorrowMin)}°`}
                </p>
              </div>
              <p className="ml-auto self-start text-[10px] tracking-[0.04em] text-white/40">{weather.source === "kma" ? "기상청" : "Open-Meteo"}</p>
            </div>
            {weather.alerts.map((a) => (
              <p
                key={a.text}
                className={cn(
                  "mt-3 flex items-start gap-2 rounded-2xl px-3.5 py-3 text-[13px] font-medium shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]",
                  a.level === "warn" ? "bg-[#c2562a]/25 text-[#ffd9c7]" : "bg-white/8 text-white/85",
                )}
              >
                {a.level === "warn" ? <TriangleAlert size={16} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden /> : <Info size={16} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden />}
                {a.text}
              </p>
            ))}
          </div>
        ) : home.lat == null ? (
          <Link href="/my/edit" className="mt-4 flex items-start gap-3 text-[13px]">
            <CloudSun size={20} strokeWidth={1.6} className="mt-0.5 shrink-0 text-brass-soft" aria-hidden />
            <span className="flex-1">
              <span className="block font-semibold">우리 집 날씨를 아직 못 불러와요</span>
              <span className="mt-0.5 block text-white/60">주소로 위치를 찾지 못했어요. 주소를 다시 고르면 날씨와 한파 알림이 켜져요.</span>
              <span className="mt-2.5 inline-flex items-center gap-0.5 font-semibold text-brass-soft">주소 다시 고르기<ChevronRight size={15} aria-hidden /></span>
            </span>
          </Link>
        ) : (
          <p className="mt-4 flex items-center gap-3 text-[13px] text-white/65">
            <CloudSun size={20} strokeWidth={1.6} className="shrink-0 text-brass-soft" aria-hidden />
            지금 날씨를 불러오지 못했어요. 잠시 뒤 다시 열면 보여요.
          </p>
        )}
      </section>

      {/* PC에서는 오른쪽 넓은 칸 */}
      <div className="space-y-8 pc:col-start-2 pc:row-span-2 pc:row-start-1">
        <section>
          <SectionHead title="다가오는 할 일" href="/care" link="캘린더" />
          <div className="card divide-y divide-line overflow-hidden">
            {week.length ? week.map((t) => <TaskRow key={t.key} t={t} today={today} />) : <p className="p-5 text-[14px] text-mute">이번 달 할 일을 모두 마쳤어요.</p>}
          </div>
        </section>

        <section>
          <SectionHead title={productCount > 0 ? "최근 기록한 제품" : "산 제품 기록"} href={productCount > 0 ? "/products" : undefined} link={`전체 ${productCount}개`} />
          {recent.length === 0 && (
            <p className="mb-3 text-[14px] text-mute">라인등, 데크 오일, 보일러 모델처럼 다시 살 때 헷갈리는 것부터 남겨 두세요.</p>
          )}
          {recent.length > 0 && (
            <div className="mb-3 grid grid-cols-3 gap-2.5">
              {recent.map((p) => (
                <Link key={p.id} href={`/products/${p.id}`} className="card tap overflow-hidden">
                  <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} className="aspect-square w-full rounded-none" />
                  <div className="px-2.5 py-2">
                    <p className="truncate text-[13px] font-semibold">{p.name}</p>
                    <p className="truncate text-[11px] text-mute">{p.place ?? " "}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
          <Link href="/products/new" className="btn-soft w-full pc:hidden">
            <Plus size={18} strokeWidth={2.2} aria-hidden />
            산 제품·자재 기록하기
          </Link>
        </section>
      </div>

      <section>
        <SectionHead title="이웃 소식" href="/neighbors" link="더 보기" />
        <div className="space-y-2.5">
          {feed.map((r) => (
            <Link key={r.post.id} href={`/neighbors/posts/${r.post.id}`} className="card tap block p-4">
              <p className="text-[12px] font-medium text-moss-600">{r.near ? `동네 이웃 · ${distLabel(r.km)}` : r.sigungu}</p>
              <p className="mt-0.5 font-semibold">{r.post.title}</p>
              <p className="mt-1 flex items-center gap-1 text-[12px] text-faint"><MessageCircle size={13} strokeWidth={1.8} aria-hidden />{r.comments}</p>
            </Link>
          ))}
          {tool && (
            <Link href={`/neighbors/tools/${tool.tool.id}`} className="card tap flex items-center gap-3 p-4">
              <Thumb src={imgSrc(tool.tool.imageId)} fallback={Toolbox} className="size-12" />
              <div>
                <p className="text-[12px] font-medium text-moss-600">공구 나눔 · {distLabel(tool.km)}</p>
                <p className="font-semibold">{tool.tool.name} 빌릴 수 있어요</p>
                <p className="text-[12px] text-mute">{tool.village} 이웃 · 대여 {tool.count}회</p>
              </div>
            </Link>
          )}
          {feed.length === 0 && !tool && (
            <Link href="/neighbors/posts/new" className="card tap flex items-center gap-3.5 p-5 text-[14px] text-mute">
              <span className="icon-tile size-11"><MessageCircle size={21} strokeWidth={1.7} aria-hidden /></span>
              <span className="flex-1">아직 이웃 글이 없어요. 첫 인사를 남겨 보세요.</span>
              <ChevronRight size={18} className="text-faint" aria-hidden />
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}

function SectionHead({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <h2 className="section-title">{title}</h2>
      {href && link && (
        <Link href={href} className="-mr-1 inline-flex items-center gap-0.5 rounded-full px-1 text-[13px] font-medium text-mute transition-colors hover:text-ink">
          {link}
          <ChevronRight size={15} strokeWidth={2} aria-hidden />
        </Link>
      )}
    </div>
  );
}
