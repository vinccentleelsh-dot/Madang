import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { tasksForMonth, upcoming } from "@/lib/tasks";
import { getWeather } from "@/lib/weather";
import { geocode } from "@/lib/geo";
import { getFeed } from "@/lib/feed";
import { visibleTools } from "@/lib/toolsQuery";
import { ChevronRight, CloudSun, Info, Plus, Search, TriangleAlert } from "lucide-react";
import { NavBell } from "@/components/AppNav";
import { Art, ArtTile, PRODUCT_ART, TOOL_ART, sceneSrc, type ArtName } from "@/components/art";
import { Scene } from "@/components/Scene";
import { Thumb } from "@/components/ui";
import { TaskRow } from "@/components/TaskRow";
import { getMembership } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";
import { homeHeadline, weatherLine } from "@/lib/headline";
import { unreadNotifications } from "@/lib/unread";
import { distLabel, imgSrc, nowKST, roughPos, shortDate, todayKST } from "@/lib/util";

type Shortcut = { href: string; art: ArtName; label: string };

/** 배너 아래 바로가기. 단지 회원에게는 업체·관리비를, 아니면 집 정보 카드·타임라인을 */
const shortcuts = (complex: boolean): Shortcut[] => [
  { href: "/products", art: "lamp", label: "제품 기록" },
  { href: "/care", art: "pin", label: "집 관리" },
  { href: "/care/plants", art: "leaf", label: "정원" },
  { href: "/neighbors?tab=tools", art: "drill", label: "공구 나눔" },
  { href: "/complex", art: "map", label: "단지" },
  { href: "/my/drawings", art: "book", label: "도면" },
  ...(complex
    ? ([{ href: "/complex/guide#vendors", art: "phone", label: "업체" }, { href: "/complex/ledger", art: "wallet", label: "관리비" }] as const)
    : ([{ href: "/my/card", art: "toolbox", label: "기사님 카드" }, { href: "/my/timeline", art: "folder", label: "집 기록" }] as const)),
];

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
  const [tasks, weather, feed, tools, recent, [{ n: productCount }], unread, membership] = await Promise.all([
    tasksForMonth(home, year, month),
    getWeather(home.lat, home.lng),
    getFeed(home, { limit: 3 }),
    visibleTools(home),
    db.select().from(schema.products).where(eq(schema.products.homeId, home.id)).orderBy(desc(schema.products.createdAt)).limit(6),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.products).where(eq(schema.products.homeId, home.id)),
    unreadNotifications(user.id),
    getMembership(user.id),
  ]);
  const todo = upcoming(tasks, today);
  const week = todo.slice(0, 4);
  const tool = tools.find((t) => !t.mine && !t.busy);
  const line = weatherLine(weather);
  const headline = homeHeadline(weather, month, todo.length);

  return (
    <>
      {/* 휴대폰 위쪽 막대. PC는 위쪽 메뉴에 다 있어요 */}
      <header className="app-header sticky top-0 z-20 flex h-14 items-center gap-1 bg-white/92 px-4 backdrop-blur-xl pc:hidden" style={{ viewTransitionName: "app-header" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-7 rounded-lg" />
        <span className="font-display ml-1 flex-1 text-[21px] font-extrabold">마당</span>
        <Link href="/search" className="grid size-10 place-items-center rounded-full active:bg-sand" aria-label="찾기">
          <Search size={22} strokeWidth={2} aria-hidden />
        </Link>
        <NavBell {...unread} />
      </header>

      <main className="reveal page-wide space-y-8 px-4 pb-6 pt-1 pc:space-y-12 pc:pt-4">
        <section className="space-y-3">
          <Scene src={sceneSrc()} className="h-[188px] rounded-[var(--radius-card)] p-5 pc:h-[290px] pc:rounded-[28px] pc:p-12">
            <div className="flex h-full flex-col items-start pc:justify-center">
              <p className="max-w-[230px] text-[13px] font-semibold text-white/90 pc:max-w-none pc:text-[16px]">
                {home.name}
                {line && ` · ${line.now}`}
                {line?.more && <span className="max-pc:hidden">, {line.more}</span>}
              </p>
              <h1 className="font-display mt-1.5 text-[24px] font-extrabold leading-[1.28] pc:mt-3 pc:text-[44px]">
                {headline[0]}
                <br />
                {headline[1]}
              </h1>
              <Link href="/care" className="mt-auto inline-flex min-h-9 items-center rounded-xl bg-white px-4 text-[13px] font-bold text-ink transition-transform active:scale-95 pc:mt-7 pc:min-h-12 pc:rounded-[14px] pc:px-6 pc:text-[15px]">할 일 보기</Link>
            </div>
            {weather && <p className="absolute bottom-3 right-4 rounded-full bg-[#12183a]/45 px-2 py-0.5 text-[11px] pc:bottom-5 pc:right-6">날씨 {weather.source === "kma" ? "기상청" : "Open-Meteo"}</p>}
          </Scene>
          {weather?.alerts.map((a) => (
            <p key={a.text} className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-[14px] font-medium ${a.level === "warn" ? "bg-[#ffebe4] text-[#a32c0a]" : "bg-sand"}`}>
              {a.level === "warn" ? <TriangleAlert size={17} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden /> : <Info size={17} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden />}
              {a.text}
            </p>
          ))}
          {!weather &&
            (home.lat == null ? (
              <Link href="/my/edit" className="flex items-center gap-2.5 rounded-2xl bg-sand px-4 py-3 text-[14px]">
                <CloudSun size={19} strokeWidth={1.8} className="shrink-0" aria-hidden />
                <span className="flex-1">주소로 위치를 찾지 못했어요. 주소를 다시 고르면 날씨와 한파 알림이 켜져요.</span>
                <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
              </Link>
            ) : (
              <p className="flex items-center gap-2.5 rounded-2xl bg-sand px-4 py-3 text-[14px]">
                <CloudSun size={19} strokeWidth={1.8} className="shrink-0" aria-hidden />
                지금 날씨를 불러오지 못했어요. 잠시 뒤 다시 열면 보여요.
              </p>
            ))}
        </section>

        <nav aria-label="바로가기">
          <ul className="grid grid-cols-4 gap-y-5 pc:grid-cols-8">
            {shortcuts(isUsable(membership)).map((x) => (
              <li key={x.href}>
                <Link href={x.href} className="group flex flex-col items-center gap-2 text-[13px] font-bold pc:gap-2.5 pc:text-[15px]">
                  <ArtTile name={x.art} size={40} className="size-[62px] !rounded-[20px] transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-95 pc:size-[76px] pc:!rounded-[24px]" />
                  {x.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-9 pc:grid pc:grid-cols-2 pc:items-start pc:gap-x-14 pc:space-y-0">
          <section>
            <SectionHead title="다가오는 할 일" href="/care" link="전체 보기" />
            {week.length ? week.map((t) => <TaskRow key={t.key} t={t} today={today} />) : <p className="rounded-2xl bg-sand p-5 text-[14px] text-mute">이번 달 할 일을 모두 마쳤어요.</p>}
          </section>

          <div className="space-y-9 pc:space-y-12">
            <section>
              <SectionHead title={productCount > 0 ? "최근 기록한 제품" : "산 제품 기록"} href={productCount > 0 ? "/products" : undefined} link={`전체 ${productCount}개`} />
              {recent.length === 0 ? (
                <Link href="/products/new" className="tap flex items-center gap-4 rounded-[var(--radius-card)] bg-[#fff3dc] p-5">
                  <Art name="lamp" size={64} />
                  <span className="flex-1">
                    <span className="block text-[16px] font-extrabold">첫 제품을 기록해 보세요</span>
                    <span className="mt-0.5 block text-[14px] text-ink/65">라인등, 데크 오일, 보일러 모델처럼 다시 살 때 헷갈리는 것부터 남겨 두세요.</span>
                  </span>
                </Link>
              ) : (
                <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] pc:mx-0 pc:grid pc:grid-cols-3 pc:gap-4 pc:overflow-visible pc:px-0">
                  {recent.map((p) => (
                    <li key={p.id} className="w-[36%] shrink-0 snap-start pc:w-auto pc:nth-[n+4]:hidden">
                      <Link href={`/products/${p.id}`} className="tap block pc:hover:!shadow-none">
                        <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} className="aspect-square w-full" art={PRODUCT_ART[p.category] ?? PRODUCT_ART.etc} />
                        <p className="mt-2.5 truncate text-[15px] font-bold">{p.name}</p>
                        <p className="truncate text-[13px] text-mute">{[p.place, p.purchasedAt && shortDate(p.purchasedAt)].filter(Boolean).join(" · ") || "\u00a0"}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/products/new" className="btn-soft mt-4 w-full pc:hidden">
                <Plus size={18} strokeWidth={2.2} aria-hidden />
                산 제품·자재 기록하기
              </Link>
            </section>

            <section>
              <SectionHead title="이웃 소식" href="/neighbors" link="더 보기" />
              {feed.map((r) => (
                <Link key={r.post.id} href={`/neighbors/posts/${r.post.id}`} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{r.post.title}</span>
                    <span className="block text-[13px] text-mute">{r.near ? `동네 이웃 · ${distLabel(r.km)}` : r.sigungu} · 댓글 {r.comments}</span>
                  </span>
                  {r.post.imageIds[0] && <Thumb src={imgSrc(r.post.imageIds[0])} className="size-12" />}
                </Link>
              ))}
              {tool && (
                <Link href={`/neighbors/tools/${tool.tool.id}`} className="tap mt-2 flex items-center gap-3.5 rounded-[var(--radius-card)] bg-sand p-4">
                  <Thumb src={imgSrc(tool.tool.imageId)} className="size-14" art={{ ...(TOOL_ART[tool.tool.kind] ?? TOOL_ART.etc), tint: "bg-white" }} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{tool.tool.name} 빌릴 수 있어요</span>
                    <span className="block text-[13px] text-mute">{tool.village} 이웃 · {distLabel(tool.km)} · 대여 {tool.count}회</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
                </Link>
              )}
              {feed.length === 0 && !tool && (
                <Link href="/neighbors/posts/new" className="tap flex items-center gap-4 rounded-[var(--radius-card)] bg-sand p-5 text-[14px]">
                  <Art name="chat" size={44} />
                  <span className="flex-1">아직 이웃 글이 없어요. 첫 인사를 남겨 보세요.</span>
                  <ChevronRight size={18} className="text-faint" aria-hidden />
                </Link>
              )}
            </section>
          </div>
        </div>
      </main>
    </>
  );
}

function SectionHead({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <h2 className="section-title">{title}</h2>
      {href && link && (
        <Link href={href} className="-mr-1 inline-flex items-center gap-0.5 rounded-full px-1 text-[14px] font-medium text-mute transition-colors hover:text-ink">
          {link}
          <ChevronRight size={16} strokeWidth={2} aria-hidden />
        </Link>
      )}
    </div>
  );
}
