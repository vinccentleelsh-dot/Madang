import Link from "next/link";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { PRODUCT_CATEGORIES, labelOf } from "@/lib/constants";
import { Empty, Header, Thumb } from "@/components/ui";
import { imgSrc, shortDate } from "@/lib/util";
import { undoImport } from "./actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CircleCheck, FileSpreadsheet, MapPin, Package, Plus, SearchX } from "lucide-react";
import { SearchField } from "@/components/SearchField";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; place?: string; import?: string }> }) {
  const { home } = await requireHome();
  const { q = "", cat = "", place = "", import: importId = "" } = await searchParams;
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
  if (importId) conds.push(eq(schema.products.importId, importId));
  const list = await db.select().from(schema.products).where(and(...conds)).orderBy(sql`${schema.products.purchasedAt} desc nulls last`, desc(schema.products.createdAt));
  const all = await db.select({ category: schema.products.category, place: schema.products.place }).from(schema.products).where(eq(schema.products.homeId, home.id));
  const cats = PRODUCT_CATEGORIES.filter((c) => all.some((a) => a.category === c.value));
  const places = [...new Set(all.map((a) => a.place).filter(Boolean))] as string[];
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams(Object.entries({ q, cat, place, ...o }).filter(([, v]) => v)).toString();

  return (
    <>
      <Header title="제품·자재 기록" right={<Link href="/products/new" className="btn-sm"><Plus size={15} strokeWidth={2.4} aria-hidden />기록</Link>} />
      <main className="reveal space-y-4 p-4">
        {importId && list.length > 0 && !q && !cat && !place && (
          <div className="flex items-start gap-2 rounded-2xl bg-moss-600 px-4 py-3.5 text-[14px] text-white">
            <CircleCheck size={18} strokeWidth={2} className="mt-px shrink-0" aria-hidden />
            <p className="flex-1 font-semibold">엑셀에서 제품 {list.length}개를 등록했어요.</p>
            <form action={undoImport.bind(null, importId)}>
              <ConfirmButton className="text-white/85 underline underline-offset-2" message={`이번에 등록한 ${list.length}개를 모두 지울까요?\n그 뒤에 고친 내용과 붙인 사진도 함께 사라져요.`}>되돌리기</ConfirmButton>
            </form>
          </div>
        )}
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
        {!q && !cat && !place && !importId && (
          <Link href="/products/import" className="btn-soft w-full"><FileSpreadsheet size={17} strokeWidth={1.9} aria-hidden />엑셀 표로 한꺼번에 등록</Link>
        )}
      </main>
    </>
  );
}
