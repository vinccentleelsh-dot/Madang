import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getUser } from "@/lib/auth";
import { getMembership } from "@/lib/complex";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = await getDb();

  // 단지 자료(도면·계약서)와 장부 영수증 사진은 주소를 알아도 그 단지의 승인된 회원만 봅니다.
  const has = JSON.stringify([id]);
  const [items, ledger] = await Promise.all([
    db.selectDistinct({ complexId: schema.complexItems.complexId }).from(schema.complexItems).where(sql`${schema.complexItems.imageIds} @> ${has}::jsonb`),
    db.selectDistinct({ complexId: schema.complexLedger.complexId }).from(schema.complexLedger).where(sql`${schema.complexLedger.imageIds} @> ${has}::jsonb`),
  ]);
  const owners = new Set([...items, ...ledger].map((r) => r.complexId));
  if (owners.size) {
    const user = await getUser();
    const m = user && (await getMembership(user.id));
    if (!m || m.member.status !== "approved" || !owners.has(m.complex.id)) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const [img] = await db.select().from(schema.images).where(eq(schema.images.id, id)).limit(1);
  if (!img) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: { "Content-Type": img.mime, "Cache-Control": owners.size ? "private, no-store" : "public, max-age=31536000, immutable" },
  });
}
