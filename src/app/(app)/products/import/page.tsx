import Link from "next/link";
import { count, desc, eq, isNotNull, and, max } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { aiEnabled } from "@/lib/ai";
import { requireHome } from "@/lib/auth";
import { Header, Notice } from "@/components/ui";
import { shortDate } from "@/lib/util";
import { sameKey } from "@/lib/productImport";
import { ImportProducts } from "./ImportProducts";
import { ChevronRight } from "lucide-react";

export default async function ImportProductsPage({ searchParams }: { searchParams: Promise<{ undone?: string }> }) {
  const { home } = await requireHome();
  const { undone } = await searchParams;
  const db = await getDb();
  const mine = await db
    .select({ name: schema.products.name, place: schema.products.place, model: schema.products.model })
    .from(schema.products)
    .where(eq(schema.products.homeId, home.id));
  const at = max(schema.products.createdAt);
  const past = await db
    .select({ id: schema.products.importId, n: count(), at })
    .from(schema.products)
    .where(and(eq(schema.products.homeId, home.id), isNotNull(schema.products.importId)))
    .groupBy(schema.products.importId)
    .orderBy(desc(at))
    .limit(10);

  return (
    <>
      <Header title="엑셀로 한꺼번에 등록" back="/products" />
      <main className="reveal space-y-5 p-4">
        {undone && <Notice>등록한 제품을 모두 지웠어요. 표를 고쳐서 다시 올릴 수 있어요.</Notice>}
        <ImportProducts existing={[...new Set(mine.map(sameKey))]} ai={aiEnabled()} />
        {past.length > 0 && (
          <section className="space-y-2">
            <h3 className="section-title">지난번에 등록한 묶음</h3>
            <ul className="card divide-y divide-line">
              {past.map((p) => (
                <li key={p.id}>
                  <Link href={`/products?import=${p.id}`} className="flex items-center gap-2 px-4 py-3">
                    <span className="flex-1">
                      <span className="block font-semibold">제품 {p.n}개</span>
                      <span className="text-[13px] text-mute">{shortDate(p.at)} 등록 · 눌러서 보거나 되돌리기</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
