import Link from "next/link";
import { requireHome } from "@/lib/auth";
import { getFeed } from "@/lib/feed";
import { visibleTools } from "@/lib/toolsQuery";
import { BOARDS, NEIGHBOR_RADIUS_KM, TOOL_KINDS, labelOf } from "@/lib/constants";
import { Art, TOOL_ART } from "@/components/art";
import { Empty, Header, Notice, Thumb } from "@/components/ui";
import { PostCard } from "@/components/PostCard";
import { cn, distLabel, imgSrc } from "@/lib/util";
import { ClipboardList } from "lucide-react";
import { SearchField } from "@/components/SearchField";

export default async function NeighborsPage({ searchParams }: { searchParams: Promise<{ tab?: string; board?: string; q?: string; kind?: string }> }) {
  const { home } = await requireHome();
  const { tab = "posts", board = "", q = "", kind = "" } = await searchParams;

  return (
    <>
      <Header
        title="이웃"
        right={
          <Link href={tab === "tools" ? "/neighbors/tools/new" : `/neighbors/posts/new${board ? `?board=${board}` : ""}`} className="btn-sm">
            {tab === "tools" ? "빌려주기" : "글쓰기"}
          </Link>
        }
      />
      <div className="mx-4 mt-1 grid grid-cols-2 gap-1 rounded-2xl bg-sand p-1 text-center text-[14px] font-semibold pc:max-w-[360px]">
        <Link href="/neighbors" className={cn("rounded-xl py-2.5 transition-[background-color,color,box-shadow] duration-200", tab !== "tools" ? "bg-white text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-mute")}>이웃 글</Link>
        <Link href="/neighbors?tab=tools" className={cn("rounded-xl py-2.5 transition-[background-color,color,box-shadow] duration-200", tab === "tools" ? "bg-white text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-mute")}>공구 나눔</Link>
      </div>
      <main className="reveal page-wide space-y-4 p-4">{tab === "tools" ? <Tools kind={kind} home={home} /> : <Posts board={board} q={q} home={home} />}</main>
    </>
  );
}

async function Posts({ board, q, home }: { board: string; q: string; home: Awaited<ReturnType<typeof requireHome>>["home"] }) {
  const feed = await getFeed(home, { board: board || undefined, q: q || undefined });
  return (
    <>
      <form>
        <SearchField defaultValue={q} placeholder="이웃 글 검색" />
        {board && <input type="hidden" name="board" value={board} />}
      </form>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pc:mx-0 pc:flex-wrap pc:px-0">
        <Link href="/neighbors" className={!board ? "chip-on" : "chip"}>전체</Link>
        {BOARDS.map((b) => (
          <Link key={b.value} href={`/neighbors?board=${b.value}`} className={board === b.value ? "chip-on" : "chip"}>{b.label}</Link>
        ))}
      </div>
      <p className="text-[12px] text-mute">
        동네 글은 {home.lat != null ? `${NEIGHBOR_RADIUS_KM}km 안` : `${home.sigungu}`} 이웃끼리만, 질문·자랑은 모든 단독주택 이웃이 봐요.
      </p>
      {feed.length === 0 ? (
        <Empty art="chat" title="아직 글이 없어요" action={{ href: "/neighbors/posts/new", label: "첫 글 쓰기" }}>
          궁금한 것, 우리 집 자랑, 동네 소식을 남겨 보세요. 근처 이웃이 가입하면 바로 보여요.
        </Empty>
      ) : (
        <div className="space-y-2 pc:grid pc:grid-cols-2 pc:gap-3 pc:space-y-0">{feed.map((r) => <PostCard key={r.post.id} r={r} />)}</div>
      )}
    </>
  );
}

async function Tools({ kind, home }: { kind: string; home: Awaited<ReturnType<typeof requireHome>>["home"] }) {
  const tools = await visibleTools(home, { kind: kind || undefined });
  const wanted = await getFeed(home, { board: "wanted", limit: 3 });
  const others = tools.filter((t) => !t.mine);
  return (
    <>
      <div className="relative overflow-hidden rounded-[var(--radius-card)] bg-[#fff3d1] p-5 pc:p-8">
        <p className="text-[14px] font-semibold text-ink/65">집에서 약 {NEIGHBOR_RADIUS_KM}km 안</p>
        <p className="font-display mt-1 text-[22px] font-extrabold pc:text-[28px]">빌릴 수 있는 장비 {others.filter((t) => !t.busy).length}개</p>
        <p className="mt-1 text-[14px] text-ink/65">무료 나눔, 사례는 자율이에요.</p>
        <div className="relative mt-4 flex gap-2">
          <Link href="/neighbors/tools/new" className="btn-primary !min-h-0 !py-2.5 text-[14px]">빌려주기 등록</Link>
          <Link href="/neighbors/posts/new?board=wanted" className="btn !min-h-0 bg-white !py-2.5 text-[14px]">찾아요 글쓰기</Link>
        </div>
        <Art name="drill" size={120} className="absolute -right-3 top-2 max-pc:size-24 pc:right-10 pc:top-7" />
      </div>
      <Link href="/neighbors/rentals" className="card flex items-center justify-between p-4 text-[15px]">
        <span className="flex items-center gap-2"><ClipboardList size={18} strokeWidth={1.8} className="text-mute" aria-hidden />내 대여 (빌린 것·빌려준 것)</span>
        <span className="text-mute">›</span>
      </Link>
      {wanted.length > 0 && (
        <div className="space-y-2 pc:grid pc:grid-cols-3 pc:gap-3 pc:space-y-0">
          {wanted.map((w) => (
            <Link key={w.post.id} href={`/neighbors/posts/${w.post.id}`} className="card tap block p-3">
              <p className="text-[12px] font-semibold text-sun">찾아요 · {distLabel(w.km)}</p>
              <p className="font-semibold">{w.post.title}</p>
              <p className="text-[12px] text-mute">답변 {w.comments}</p>
            </Link>
          ))}
        </div>
      )}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pc:mx-0 pc:flex-wrap pc:px-0">
        <Link href="/neighbors?tab=tools" className={!kind ? "chip-on" : "chip"}>전체</Link>
        {TOOL_KINDS.map((k) => (
          <Link key={k.value} href={`/neighbors?tab=tools&kind=${k.value}`} className={kind === k.value ? "chip-on" : "chip"}>{k.label}</Link>
        ))}
      </div>
      {tools.length === 0 ? (
        <Empty art="toolbox" title="아직 근처에 올라온 장비가 없어요" action={{ href: "/neighbors/tools/new", label: "내 장비 올리기" }}>
          사다리, 고압세척기, 예초기처럼 1년에 몇 번 쓰는 장비를 먼저 올려 보세요. 제품 기록에서 &lsquo;빌려줄 수 있음&rsquo;만 켜도 돼요.
        </Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-2 pc:grid-cols-3 pc:gap-3 xl:grid-cols-4">
          {tools.map((t) => (
            <li key={t.tool.id}>
              <Link href={`/neighbors/tools/${t.tool.id}`} className="card block overflow-hidden">
                <Thumb src={imgSrc(t.tool.imageId)} className="aspect-[4/3] w-full rounded-none" art={TOOL_ART[t.tool.kind] ?? TOOL_ART.etc} />
                <div className="p-3">
                  <p className="truncate font-semibold">{t.tool.name}</p>
                  <p className="truncate text-[12px] text-mute">{t.mine ? "내 장비" : `${distLabel(t.km)} · ${t.village}`}</p>
                  <p className="mt-1 text-[12px]">
                    {t.busy ? <span className="text-sun">대여 중</span> : <span className="text-ink">빌릴 수 있음</span>}
                    <span className="text-mute"> · {labelOf(TOOL_KINDS, t.tool.kind)}</span>
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Notice>앱은 대여 당사자가 아니에요. 상태와 조건은 빌려주는 이웃과 직접 확인해 주세요.</Notice>
    </>
  );
}
