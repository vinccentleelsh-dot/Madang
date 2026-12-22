import Link from "next/link";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { PRODUCT_CATEGORIES, labelOf } from "@/lib/constants";
import { Empty, Header, Thumb } from "@/components/ui";
import { cn, imgSrc, shortDate, won } from "@/lib/util";
import { undoImport } from "./actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CircleCheck, FileSpreadsheet, Package, Plus, SearchX } from "lucide-react";
import { SearchField } from "@/components/SearchField";

/** PC 표의 칸 너비 (제목 줄과 제품 줄이 같이 써요). 창이 좁으면 이름·가격만 두고, 구매처는 아주 넓을 때만 보여요. */
const ROW =
  "pc:grid pc:grid-cols-[44px_minmax(0,1fr)_96px] pc:items-center pc:gap-x-3 pc:px-4 xl:grid-cols-[44px_minmax(0,1fr)_76px_92px_96px_84px] min-[88rem]:grid-cols-[44px_minmax(0,1fr)_76px_92px_110px_96px_84px]";
const CELL = "hidden truncate text-[13px] text-mute xl:block";
const SHOP = "hidden truncate min-[88rem]:block";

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
  const inPlace = (p: string) => all.filter((a) => a.place === p).length;
  const places = ([...new Set(all.map((a) => a.place).filter(Boolean))] as string[]).sort((a, b) => inPlace(b) - inPlace(a) || a.localeCompare(b, "ko"));
  // 옆 숫자는 다른 쪽 필터를 켠 채로 눌렀을 때 나올 개수. 검색 중에는 맞지 않아 숨겨요.
  const count = (c: string, p: string) => (q || importId ? undefined : all.filter((a) => (!c || a.category === c) && (!p || a.place === p)).length);
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams(Object.entries({ q, cat, place, ...o }).filter(([, v]) => v)).toString();

  return (
    <>
      <Header title="제품·자재 기록" right={
          <>
            <Link href="/products/import" className="chip mr-1.5 hidden pc:inline-flex"><FileSpreadsheet size={15} strokeWidth={1.9} aria-hidden />엑셀로 등록</Link>
            <Link href="/products/new" className="btn-sm"><Plus size={15} strokeWidth={2.4} aria-hidden />기록</Link>
          </>
        }
      />
      <main className={cn("reveal page-wide space-y-4 p-4", all.length > 0 && "pc:grid pc:grid-cols-[200px_minmax(0,1fr)] pc:grid-rows-[auto_auto_1fr] pc:items-start pc:gap-x-8 pc:gap-y-5 pc:space-y-0")}>
        {importId && list.length > 0 && !q && !cat && !place && (
          <div className="flex items-start gap-2 rounded-2xl bg-moss-600 px-4 py-3.5 text-[14px] text-white pc:col-span-2">
            <CircleCheck size={18} strokeWidth={2} className="mt-px shrink-0" aria-hidden />
            <p className="flex-1 font-semibold">엑셀에서 제품 {list.length}개를 등록했어요.</p>
            <form action={undoImport.bind(null, importId)}>
              <ConfirmButton className="text-white/85 underline underline-offset-2" message={`이번에 등록한 ${list.length}개를 모두 지울까요?\n그 뒤에 고친 내용과 붙인 사진도 함께 사라져요.`}>되돌리기</ConfirmButton>
            </form>
          </div>
        )}
        <form className="pc:col-span-2">
          <SearchField defaultValue={q} placeholder="라인등, 데크 오일, 보일러… 무엇이든 찾기" />
          {cat && <input type="hidden" name="cat" value={cat} />}
          {place && <input type="hidden" name="place" value={place} />}
        </form>
        {all.length > 0 && (
          <div className="space-y-3 pc:sticky pc:top-24 pc:row-span-2 pc:max-h-[calc(100dvh-7.5rem)] pc:space-y-7 pc:overflow-y-auto pc:pb-2">
            <Filter
              title="종류"
              options={[
                { label: "전체", href: qs({ cat: "" }), on: !cat, n: count("", place) },
                ...cats.map((c) => ({ label: c.label, href: qs({ cat: cat === c.value ? "" : c.value }), on: cat === c.value, n: count(c.value, place) })),
              ]}
            />
            {places.length > 0 && (
              <Filter
                title="공간"
                options={[
                  { label: "전체", href: qs({ place: "" }), on: !place, n: count(cat, "") },
                  ...places.map((p) => ({ label: p, href: qs({ place: place === p ? "" : p }), on: place === p, n: count(cat, p) })),
                ]}
              />
            )}
          </div>
        )}
        <div className="space-y-4">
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
            <ul className="space-y-2 pc:card pc:space-y-0 pc:divide-y pc:divide-line pc:overflow-hidden">
              {/* PC에서는 표처럼 한 줄에 */}
              <li className={cn(ROW, "hidden py-2.5 text-[12px] font-semibold text-mute pc:hidden xl:grid")} aria-hidden>
                <span className="col-span-2">제품</span><span>공간</span><span>종류</span><span className={SHOP}>구매처</span><span className="text-right">가격</span><span className="text-right">구매일</span>
              </li>
              {list.map((p) => (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className={cn("flex gap-3 max-pc:card max-pc:tap max-pc:p-3", ROW, "py-2.5 transition-colors hover:bg-sand/60")}>
                    <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} className="size-14 pc:size-11 pc:rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.name}</p>
                      {p.spec && <p className="truncate text-[13px] text-mute">{p.spec}</p>}
                      <p className="mt-0.5 text-[12px] text-mute xl:hidden">
                        {[p.place, labelOf(PRODUCT_CATEGORIES, p.category), shortDate(p.purchasedAt)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {p.lendable && <span className="self-start text-[11px] font-semibold text-moss-600 pc:hidden">나눔</span>}
                    <span className={CELL}>{p.place}</span>
                    <span className={CELL}>{labelOf(PRODUCT_CATEGORIES, p.category)}</span>
                    <span className={cn(SHOP, "text-[13px] text-mute")}>{p.shop}</span>
                    <span className={cn(CELL, "text-right tabular-nums text-ink pc:block")}>{won(p.price)}</span>
                    <span className={cn(CELL, "text-right tabular-nums")}>{shortDate(p.purchasedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!q && !cat && !place && !importId && (
            <Link href="/products/import" className="btn-soft w-full pc:hidden"><FileSpreadsheet size={17} strokeWidth={1.9} aria-hidden />엑셀 표로 한꺼번에 등록</Link>
          )}
        </div>
      </main>
    </>
  );
}

type Option = { label: string; href: string; on: boolean; n?: number };

/** 휴대폰에서는 이름표를 붙인 칩 한 줄, PC에서는 왼쪽 세로 목록 */
function Filter({ title, options }: { title: string; options: Option[] }) {
  return (
    <nav aria-label={title} className="flex items-center gap-2.5 pc:block">
      <p className="shrink-0 text-[13px] font-semibold text-mute pc:mb-1.5 pc:px-3">{title}</p>
      <ul className="-mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5 pl-0.5 pr-4 pc:mr-0 pc:flex-col pc:gap-0.5 pc:p-0">
        {options.map((o) => (
          <li key={o.label}>
            <Link
              href={o.href}
              aria-current={o.on ? "true" : undefined}
              className={cn(
                o.on ? "max-pc:chip-on pc:bg-moss-100 pc:font-semibold" : "max-pc:chip pc:hover:bg-sand",
                "pc:flex pc:items-center pc:gap-2 pc:rounded-xl pc:px-3 pc:py-2 pc:text-[14px] pc:transition-colors",
              )}
            >
              <span className="pc:min-w-0 pc:flex-1 pc:truncate">{o.label}</span>
              {o.n != null && <span className="text-[12px] tabular-nums opacity-55">{o.n}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
