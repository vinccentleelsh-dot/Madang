import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { PLACES, PRODUCT_CATEGORIES, labelOf } from "@/lib/constants";
import { sameProduct } from "@/lib/productGroup";
import { Header, Thumb } from "@/components/ui";
import { cn, imgSrc, shortDate, won } from "@/lib/util";
import { deleteProduct, setPlace, toggleLendable, toggleShared } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CircleCheck, ShoppingCart } from "lucide-react";

export default async function ProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; ask?: string }> }) {
  const { home } = await requireHome();
  const { id } = await params;
  const { saved, ask } = await searchParams;
  const db = await getDb();
  const [p] = await db.select().from(schema.products).where(and(eq(schema.products.id, id), eq(schema.products.homeId, home.id))).limit(1);
  if (!p) notFound();
  const others = await db.select({ homeId: schema.products.homeId }).from(schema.products).where(sameProduct(p));
  const users = new Set(others.map((o) => o.homeId)).size;
  const rebuy = p.url ?? `https://search.shopping.naver.com/search/all?query=${encodeURIComponent([p.brand, p.name, p.model].filter(Boolean).join(" "))}`;
  const photos = [...p.imageIds.map((i) => imgSrc(i)!), ...(p.imageUrl ? [p.imageUrl] : [])];
  const rows: [string, string | null][] = [
    ["규격", p.spec],
    ["브랜드·모델", [p.brand, p.model].filter(Boolean).join(" ") || null],
    ["설치 위치", p.place],
    ["수량·가격", [p.qty, won(p.price)].filter(Boolean).join(" · ") || null],
    ["구매일", shortDate(p.purchasedAt)],
    ["구매처", p.shop],
    ["바코드", p.barcode],
  ];

  return (
    <>
      <Header title="제품 기록" back="/products" right={<Link href={`/products/${p.id}/edit`} className="text-[14px] font-semibold text-moss-700">고치기</Link>} />
      <main className={cn("reveal space-y-4 p-4", photos.length > 0 && "page-wide pc:grid pc:grid-cols-2 pc:items-start pc:gap-8 pc:space-y-0")}>
        {(saved || (ask === "place" && !p.place)) && (
        <div className="space-y-4 pc:col-span-2">
          {saved && <p className="flex items-start gap-2 rounded-2xl bg-moss-600 px-4 py-3.5 text-[14px] font-semibold text-white"><CircleCheck size={18} strokeWidth={2} className="mt-px shrink-0" aria-hidden />기록했어요. 다음에 &lsquo;{p.name.slice(0, 12)}&rsquo;로 바로 찾을 수 있어요.</p>}
          {ask === "place" && !p.place && (
            <form action={setPlace.bind(null, p.id)} className="card space-y-2 p-4">
              <p className="font-bold">설치 위치만 적어 주세요</p>
              <div className="flex flex-wrap gap-1.5">
                {PLACES.slice(0, 8).map((pl) => (
                  <button key={pl} name="place" value={pl} className="chip">{pl}</button>
                ))}
              </div>
            </form>
          )}
        </div>
        )}
        {photos.length > 0 ? (
          <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pc:sticky pc:top-24 pc:mx-0 pc:grid pc:grid-cols-2 pc:px-0">
            {photos.map((src) => (
              <Thumb key={src} src={src} className="aspect-square w-[78%] shrink-0 snap-center rounded-2xl pc:w-full pc:first:col-span-2" />
            ))}
          </div>
        ) : null}
        <div className="space-y-4">
          <div>
            <p className="text-[13px] font-semibold text-moss-600">{labelOf(PRODUCT_CATEGORIES, p.category)}</p>
            <h2 className="mt-0.5 text-[21px] font-display font-semibold leading-snug">{p.name}</h2>
          </div>
          <dl className="card divide-y divide-line">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex gap-3 px-4 py-3 text-[15px]">
                <dt className="w-24 shrink-0 text-mute">{k}</dt>
                <dd className="min-w-0 flex-1 break-words">{v}</dd>
              </div>
            ))}
            {p.memo && (
              <div className="px-4 py-3 text-[15px]">
                <dt className="text-mute">메모</dt>
                <dd className="mt-1 whitespace-pre-wrap">{p.memo}</dd>
              </div>
            )}
          </dl>
          <a href={rebuy} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">
            <ShoppingCart size={18} strokeWidth={1.9} aria-hidden />같은 제품 다시 사기{!p.url && " (검색)"}
          </a>
          <form action={toggleLendable.bind(null, p.id)} className="card flex items-center gap-3 p-4">
            <div className="flex-1">
              <p className="font-bold">이웃에게 빌려줄 수 있음</p>
              <p className="text-[13px] text-mute">켜면 공구 나눔에 바로 올라가요. 따로 등록할 필요 없어요.</p>
            </div>
            <button className={`relative h-7 w-12 rounded-full transition ${p.lendable ? "bg-moss-600" : "bg-line"}`} aria-label="빌려주기 켜고 끄기">
              <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition ${p.lendable ? "left-[22px]" : "left-0.5"}`} />
            </button>
          </form>
          <form action={toggleShared.bind(null, p.id)} className="card flex items-center gap-3 p-4">
            <div className="flex-1">
              <p className="font-bold">이웃 제품 찾기에 보이기</p>
              <p className="text-[13px] text-mute">제품명·모델·규격·구매처·사진이 보여요. 가격, 설치 위치, 메모는 나만 봐요.</p>
            </div>
            <button className={`relative h-7 w-12 rounded-full transition ${p.shared ? "bg-moss-600" : "bg-line"}`} role="switch" aria-checked={p.shared} aria-label="이웃 제품 찾기에 보이기">
              <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition ${p.shared ? "left-[22px]" : "left-0.5"}`} />
            </button>
          </form>
          <Link href={`/neighbors?board=qa&q=${encodeURIComponent(p.name.slice(0, 20))}`} className="card flex items-center justify-between p-4">
            <span>
              <b>이 제품을 쓰는 이웃</b> {users}명
            </span>
            <span className="text-[13px] text-mute">후기와 질문 보기 ›</span>
          </Link>
          <form action={deleteProduct.bind(null, p.id)} className="pt-4 text-center">
            <ConfirmButton message={"이 제품 기록을 지울까요?\n사진과 메모도 함께 사라지고 되돌릴 수 없어요."}>이 기록 지우기</ConfirmButton>
          </form>
        </div>
      </main>
    </>
  );
}
