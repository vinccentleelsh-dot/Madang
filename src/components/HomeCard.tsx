import { HEATING, HOUSE_TYPES, PRODUCT_CATEGORIES, STRUCTURES, labelOf } from "@/lib/constants";
import type { schema } from "@/db";

type Home = typeof schema.homes.$inferSelect;
type Product = typeof schema.products.$inferSelect;

/** 기사님용 집 정보 카드 본문 (미리보기와 공개 페이지 공용) */
export function HomeCard({ home, products, showAddress, note }: { home: Home; products: Product[]; showAddress: boolean; note?: string | null }) {
  const groups = PRODUCT_CATEGORIES.map((c) => ({ c, items: products.filter((p) => p.category === c.value) })).filter((g) => g.items.length);
  return (
    <div className="space-y-4">
      <div className="card p-4">
        <p className="text-[12px] font-semibold text-moss-600">수리·점검 오시는 분께</p>
        <h2 className="text-[20px] font-display font-semibold">{home.name}</h2>
        <p className="text-[14px] text-mute">
          {[labelOf(HOUSE_TYPES, home.houseType), home.structure !== "unknown" && labelOf(STRUCTURES, home.structure), home.builtYear && `${home.builtYear}년 준공`, home.areaM2 && `연면적 ${home.areaM2}㎡`, home.heating && labelOf(HEATING, home.heating), home.building?.floorsUp && `지상 ${home.building.floorsUp}층`, home.building?.roof && `지붕 ${home.building.roof}`, home.building?.septic && `오수정화시설 ${home.building.septic}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="mt-1 text-[14px]">{showAddress ? home.address : `${home.sido} ${home.sigungu} ${home.village}`}</p>
        {note && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-sand p-3 text-[14px]">{note}</p>}
      </div>
      {groups.map(({ c, items }) => (
        <section key={c.value}>
          <h3 className="mb-1.5 text-[14px] font-bold text-mute">{c.label}</h3>
          <ul className="card divide-y divide-line">
            {items.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <p className="font-semibold">{p.name}</p>
                <p className="text-[13px] text-mute">
                  {[p.brand, p.model, p.spec, p.place && `위치: ${p.place}`, p.purchasedAt && `구매 ${p.purchasedAt}`].filter(Boolean).join(" · ")}
                </p>
                {p.memo && <p className="mt-1 text-[13px]">{p.memo}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
