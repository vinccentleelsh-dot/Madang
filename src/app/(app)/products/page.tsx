import Link from "next/link";
import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { PRODUCT_CATEGORIES, labelOf } from "@/lib/constants";
import { Empty, Header, Thumb } from "@/components/ui";
import { imgSrc, shortDate } from "@/lib/util";
import { MapPin, Package, Plus, SearchX } from "lucide-react";
import { SearchField } from "@/components/SearchField";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; place?: string }> }) {
  const { home } = await requireHome();
  const { q = "", cat = "", place = "" } = await searchParams;
  const db = await getDb();
  const conds: (SQL | undefined)[] = [eq(schema.products.homeId, home.id)];
  if (q) {
    const like = `%${q}%`;
    conds.push(
      or(
        ilike(schema.products.name, like),
        ilike(schema.products.brand, like),
        ilike(schema.products.model, like),
        ilike(schema.products.spec, like),
        ilike(schema.products.place, like),
        ilike(schema.products.shop, like),
        ilike(schema.products.memo, like),
      ),
    );
  }
  if (cat) conds.push(eq(schema.products.category, cat));
  if (place) conds.push(eq(schema.products.place, place));
  const list = await db.select().from(schema.products).where(and(...conds)).orderBy(desc(schema.products.purchasedAt), desc(schema.products.createdAt));
  const all = await db.select({ category: schema.products.category, place: schema.products.place }).from(schema.products).where(eq(schema.products.homeId, home.id));
  const cats = PRODUCT_CATEGORIES.filter((c) => all.some((a) => a.category === c.value));
  const places = [...new Set(all.map((a) => a.place).filter(Boolean))] as string[];
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams(Object.entries({ q, cat, place, ...o }).filter(([, v]) => v)).toString();

  return (
    <>
      <Header title="제품·자재 기록" right={<Link href="/products/new" className="btn-sm"><Plus size={15} strokeWidth={2.4} aria-hidden />기록</Link>} />
      <main className="reveal space-y-4 p-4">
        <form className="relative">
          <SearchField defaultValue={q} placeholder="라인등, 데크 오일, 보일러… 무엇이든 찾기" />
          {cat && <input type="hidden" name="cat" value={cat} />}
          {place && <input type="hidden" name="place" value={place} />}
        </form>
        {(cats.length > 0 || places.length > 0) && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            <Link href={qs({ cat: "", place: "" })} className={!cat && !place ? "chip-on" : "chip"}>전체 {all.length}</Link>
            {cats.map((c) => (
              <Link key={c.value} href={qs({ cat: cat === c.value ? "" : c.value })} className={cat === c.value ? "chip-on" : "chip"}>{c.label}</Link>
            ))}
            {places.map((p) => (
              <Link key={p} href={qs({ place: place === p ? "" : p })} className={place === p ? "chip-on" : "chip"}><MapPin size={13} strokeWidth={2} aria-hidden />{p}</Link>
            ))}
          </div>
        )}
        {(q || cat || place) && <p className="text-[13px] text-mute">{list.length}개 찾았어요</p>}
        {list.length === 0 ? (
          all.length === 0 ? (
            <Empty icon={Package} title="아직 기록한 제품이 없어요" action={{ href: "/products/new", label: "첫 제품 기록하기" }}>
              쇼핑 링크만 붙여넣으면 이름·가격·구매처가 채워져요. 다시 살 때 여기서 바로 찾을 수 있어요.
            </Empty>
          ) : (
            <Empty icon={SearchX} title="찾는 기록이 없어요" action={{ href: "/products/new", label: "지금 기록하기" }}>다른 단어로 찾거나, 지금 바로 기록해 두세요.</Empty>
          )
        ) : (
          <ul className="space-y-2">
            {list.map((p) => (
              <li key={p.id}>
                <Link href={`/products/${p.id}`} className="card tap flex gap-3 p-3">
                  <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.name}</p>
                    {p.spec && <p className="truncate text-[13px] text-mute">{p.spec}</p>}
                    <p className="mt-0.5 text-[12px] text-mute">
                      {[p.place, labelOf(PRODUCT_CATEGORIES, p.category), shortDate(p.purchasedAt)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {p.lendable && <span className="self-start text-[11px] font-semibold text-moss-600">나눔</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
