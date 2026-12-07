import "server-only";
import { and, eq, ne, or, type SQL } from "drizzle-orm";
import { schema } from "@/db";

type P = typeof schema.products.$inferSelect;

/** 같은 제품으로 볼 조건: 담기 출처가 같거나, 같은 상품 링크·바코드 */
export function sameProduct(p: P): SQL {
  const root = p.sourceProductId ?? p.id;
  const conds: SQL[] = [eq(schema.products.id, root), eq(schema.products.sourceProductId, root)];
  if (p.url) conds.push(eq(schema.products.url, p.url));
  if (p.barcode) conds.push(eq(schema.products.barcode, p.barcode));
  return and(or(...conds), ne(schema.products.homeId, p.homeId))!;
}
