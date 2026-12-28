import "server-only";
import { and, eq, or, sql, type AnyColumn } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getMemberships } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";

/**
 * 사진을 볼 수 있는지. 사진 번호(id)를 알아도 권한이 없으면 볼 수 없습니다.
 * 남의 사진 번호를 자기 글이나 자기 단지에 붙여 열어 보지 못하게, 올린 사람과 붙인 사람이 맞는지도 확인합니다.
 * - own: 내가 올린 사진 · shared: 이웃에게 공개한 글·제품·공구, 내가 참여한 대여 · complex: 우리 단지 자료와 영수증
 */
export async function imageAccess(userId: string, img: { id: string; userId: string | null }): Promise<"own" | "shared" | "complex" | null> {
  if (img.userId === userId) return "own";
  const db = await getDb();
  const holds = (col: AnyColumn) => sql`${col} @> ${JSON.stringify([img.id])}::jsonb`;
  const { posts, products, tools, rentals, complexItems, complexLedger, complexMembers } = schema;

  // 지금 보는 단지가 아니어도, 들어가 있는 단지의 사진이면 볼 수 있습니다
  const inOne = async (cid: string) => {
    const [items, ledger, uploader] = await Promise.all([
      db.select({ by: complexItems.createdBy }).from(complexItems).where(and(eq(complexItems.complexId, cid), holds(complexItems.imageIds))),
      db.select({ by: complexLedger.createdBy }).from(complexLedger).where(and(eq(complexLedger.complexId, cid), holds(complexLedger.imageIds))),
      img.userId
        ? db.select({ id: complexMembers.id }).from(complexMembers).where(and(eq(complexMembers.complexId, cid), eq(complexMembers.userId, img.userId), eq(complexMembers.status, "approved"))).limit(1)
        : [],
    ]);
    const uses = [...items, ...ledger];
    // 탈퇴한 사람이 남긴 단지 사진은 올린 사람이 비어 있음
    return uses.length > 0 && (img.userId === null || uploader.length > 0 || uses.some((u) => u.by === img.userId));
  };
  const membership = getMemberships(userId).then(async (all) => (await Promise.all(all.filter(isUsable).map((m) => inOne(m.complex.id)))).some(Boolean));
  if (img.userId === null) return (await membership) ? "complex" : null;

  const by = img.userId;
  const [inComplex, post, product, tool, rental] = await Promise.all([
    membership,
    db.select({ id: posts.id }).from(posts).where(and(eq(posts.userId, by), holds(posts.imageIds))).limit(1),
    db
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.userId, by),
          holds(products.imageIds),
          or(eq(products.shared, true), sql`exists (select 1 from ${posts} p where p.user_id = ${by} and p.product_ids @> jsonb_build_array(${products.id}))`),
        ),
      )
      .limit(1),
    db.select({ id: tools.id }).from(tools).where(and(eq(tools.ownerId, by), eq(tools.imageId, img.id), eq(tools.active, true))).limit(1),
    // 대여를 주고받은 두 사람은 공구 사진과 건네받을 때·반납할 때 사진을 봅니다
    db
      .select({ id: rentals.id })
      .from(rentals)
      .innerJoin(tools, eq(tools.id, rentals.toolId))
      .where(
        and(
          or(eq(rentals.borrowerId, userId), eq(tools.ownerId, userId)),
          or(and(eq(tools.imageId, img.id), eq(tools.ownerId, by)), and(or(eq(rentals.handoverImageId, img.id), eq(rentals.returnImageId, img.id)), or(eq(rentals.borrowerId, by), eq(tools.ownerId, by)))),
        ),
      )
      .limit(1),
  ]);
  if (inComplex) return "complex";
  return post.length || product.length || tool.length || rental.length ? "shared" : null;
}
