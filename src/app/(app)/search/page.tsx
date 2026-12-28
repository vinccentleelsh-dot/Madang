import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { getMembership } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";
import { getFeed } from "@/lib/feed";
import { PRODUCT_ART } from "@/components/art";
import { SearchField } from "@/components/SearchField";
import { Empty, Header, Thumb } from "@/components/ui";
import { ago, hasText, imgSrc, shortDate, won } from "@/lib/util";

const MAX = 20;

/** 한 번에 찾기: 내 제품 기록, 볼 수 있는 단지 공지, 이웃 글 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { user, home } = await requireHome();
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw ?? "").trim().slice(0, 100);
  const [products, notices, posts] = q ? await Promise.all([findProducts(home.id, q), findNotices(user.id, q), getFeed(home, { q, limit: MAX })]) : [[], [], []];
  const total = products.length + notices.length + posts.length;

  return (
    <>
      <Header title={q ? `'${q}' 찾은 결과` : "찾기"} back="/home" />
      <main className="page-wide space-y-8 p-4 pc:pt-2">
        <form className="pc:max-w-[560px]">
          <SearchField key={q} defaultValue={q} placeholder="제품, 공지, 이웃 글 찾기" autoFocus={!q} />
        </form>
        {!q && <p className="text-[14px] text-mute">내 제품 기록과 단지 공지, 이웃 글을 한꺼번에 찾아요.</p>}
        {q && total === 0 && (
          <Empty art="box" title="찾는 내용이 없어요" action={{ href: "/products/new", label: "제품 기록하기" }}>
            다른 단어로 찾아보세요. 산 제품이라면 지금 바로 기록해 둘 수 있어요.
          </Empty>
        )}
        {total > 0 && (
          <div className="space-y-8 pc:grid pc:grid-cols-2 pc:items-start pc:gap-x-14 pc:gap-y-10 pc:space-y-0">
            {products.length > 0 && (
              <Group title="제품 기록" more={products.length === MAX ? `/products?q=${encodeURIComponent(q)}` : undefined}>
                {products.map((p) => (
                  <Link key={p.id} href={`/products/${p.id}`} className="flex items-center gap-3.5 py-2.5">
                    <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} className="size-12" art={PRODUCT_ART[p.category] ?? PRODUCT_ART.etc} />
                    <Line title={p.name} sub={[p.place, p.brand, p.purchasedAt && shortDate(p.purchasedAt)]} />
                    <span className="shrink-0 text-[14px] tabular-nums">{won(p.price)}</span>
                  </Link>
                ))}
              </Group>
            )}
            {notices.length > 0 && (
              <Group title="단지 공지" more={notices.length === MAX ? `/complex/notices?q=${encodeURIComponent(q)}` : undefined}>
                {notices.map((n) => (
                  <Link key={n.id} href={`/complex/notices/${n.id}`} className="flex items-center gap-3 py-2.5">
                    <Line title={n.title} sub={[n.body.replace(/\s+/g, " ").slice(0, 80)]} />
                    <span className="shrink-0 text-[13px] text-mute">{shortDate(n.sourceDate ?? n.createdAt)}</span>
                  </Link>
                ))}
              </Group>
            )}
            {posts.length > 0 && (
              <Group title="이웃 글" more={posts.length === MAX ? `/neighbors?q=${encodeURIComponent(q)}` : undefined}>
                {posts.map((r) => (
                  <Link key={r.post.id} href={`/neighbors/posts/${r.post.id}`} className="flex items-center gap-3 py-2.5">
                    <Line title={r.post.title} sub={[r.nickname, ago(r.post.createdAt), `댓글 ${r.comments}`]} />
                    {r.post.imageIds[0] && <Thumb src={imgSrc(r.post.imageIds[0])} className="size-12" />}
                  </Link>
                ))}
              </Group>
            )}
          </div>
        )}
      </main>
    </>
  );
}

async function findProducts(homeId: string, q: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.products).where(eq(schema.products.homeId, homeId)).orderBy(desc(schema.products.createdAt));
  return rows.filter((p) => hasText(q, p.name, p.brand, p.model, p.spec, p.place, p.shop, p.memo)).slice(0, MAX);
}

/** 볼 수 있는 단지 회원일 때만. 입주 세대 공지는 입주 세대에게만 (공지 목록과 같은 규칙) */
async function findNotices(userId: string, q: string) {
  const m = await getMembership(userId);
  if (!m || !isUsable(m)) return [];
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.complexNotices)
    .where(and(eq(schema.complexNotices.complexId, m.complex.id), inArray(schema.complexNotices.audience, m.member.resident ? ["all", "residents"] : ["all"])))
    .orderBy(desc(schema.complexNotices.createdAt))
    .limit(1000);
  return rows.filter((n) => hasText(q, n.title, n.body)).slice(0, MAX);
}

function Group({ title, more, children }: { title: string; more?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 flex items-end justify-between">
        <h2 className="section-title">{title}</h2>
        {more && <Link href={more} className="text-[14px] font-medium text-mute">더 보기</Link>}
      </div>
      {children}
    </section>
  );
}

function Line({ title, sub }: { title: string; sub: (string | null | undefined | false)[] }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate font-bold">{title}</span>
      <span className="block truncate text-[13px] text-mute">{sub.filter(Boolean).join(" · ")}</span>
    </span>
  );
}
