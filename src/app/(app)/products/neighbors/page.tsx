import { and, desc, eq, ilike, inArray, ne, or, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { nearbyHomes } from "@/lib/neighbors";
import { PRODUCT_ART } from "@/components/art";
import { Empty, Header, Thumb } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { imgSrc } from "@/lib/util";
import { addFromNeighbor } from "../actions";
import { Users } from "lucide-react";
import { SearchField } from "@/components/SearchField";

type P = typeof schema.products.$inferSelect;
const groupKey = (p: P) => p.sourceProductId ?? (p.url ? `u:${p.url}` : p.barcode ? `b:${p.barcode}` : p.id);

export default async function NeighborProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; all?: string }> }) {
  const { home } = await requireHome();
  const { q = "", all } = await searchParams;
  const db = await getDb();
  const near = (await nearbyHomes(home)).filter((n) => n.homeId !== home.id).map((n) => n.homeId);
  const wide = Boolean(all) || near.length === 0;
  const conds: (SQL | undefined)[] = [ne(schema.products.homeId, home.id), eq(schema.products.shared, true)];
  if (!wide) conds.push(inArray(schema.products.homeId, near));
  if (q) conds.push(or(ilike(schema.products.name, `%${q}%`), ilike(schema.products.brand, `%${q}%`), ilike(schema.products.spec, `%${q}%`)));
  const rows = await db.select().from(schema.products).where(and(...conds)).orderBy(desc(schema.products.createdAt)).limit(500);
  const mine = await db.select().from(schema.products).where(eq(schema.products.homeId, home.id));
  const mineKeys = new Set(mine.flatMap((m) => [groupKey(m), m.id]));

  const groups = new Map<string, { p: P; homes: Set<string> }>();
  for (const r of rows) {
    const k = groupKey(r);
    const g = groups.get(k) ?? { p: r, homes: new Set<string>() };
    g.homes.add(r.homeId);
    groups.set(k, g);
  }
  const list = [...groups.entries()].sort((a, b) => b[1].homes.size - a[1].homes.size).slice(0, 60);

  return (
    <>
      <Header title="이웃 제품에서 찾기" back="/products/new" />
      <main className="reveal page-wide space-y-4 p-4">
        <p className="text-[14px] text-mute">
          {wide ? "마당 이용자들이 많이 기록한 제품이에요." : "근처 단독주택에서 많이 쓰는 제품이에요."} 담으면 내 기록이 돼요.
        </p>
        <form>
          <SearchField defaultValue={q} placeholder="이웃 제품 검색 (예: 라인등, 방부목)" />
          {all && <input type="hidden" name="all" value="1" />}
        </form>
        {list.length === 0 ? (
          <Empty icon={Users} title="아직 이웃이 기록한 제품이 없어요">링크 붙여넣기로 먼저 기록해 보세요. 내 기록이 다음 이웃에게 도움이 돼요.</Empty>
        ) : (
          <ul className="space-y-2 pc:grid pc:grid-cols-2 pc:gap-3 pc:space-y-0">
            {list.map(([k, { p, homes }]) => {
              const has = mineKeys.has(k) || mineKeys.has(p.sourceProductId ?? "");
              return (
                <li key={k} className="card flex items-center gap-3 p-3">
                  <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} art={PRODUCT_ART[p.category] ?? PRODUCT_ART.etc} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.name}</p>
                    {p.spec && <p className="truncate text-[13px] text-mute">{p.spec}</p>}
                    <p className="text-[12px] text-ink">이웃 {homes.size}집이 기록</p>
                  </div>
                  {has ? (
                    <span className="text-[13px] text-mute">담았어요</span>
                  ) : (
                    <form action={addFromNeighbor.bind(null, p.id)}>
                      <SubmitButton className="btn-soft !px-3 !py-2 text-[13px]" pendingText="…">담기</SubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!wide && (
          <a href="?all=1" className="block text-center text-[13px] text-mute underline">전국 이웃 제품도 보기</a>
        )}
      </main>
    </>
  );
}
