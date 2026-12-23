import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq, gt, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { HomeCard } from "@/components/HomeCard";
import { byToken } from "@/lib/linkToken";
import { shortDate } from "@/lib/util";

export const metadata: Metadata = { title: "집 정보 카드 · 마당", robots: { index: false, follow: false } };

export default async function PublicCard({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [card] = await db
    .select()
    .from(schema.shareCards)
    .where(and(byToken(schema.shareCards.tokenHash, schema.shareCards.token, token), gt(schema.shareCards.expiresAt, new Date())))
    .limit(1);
  if (!card) notFound();
  const [home] = await db.select().from(schema.homes).where(eq(schema.homes.id, card.homeId)).limit(1);
  if (!home) notFound();
  const products = card.productIds.length
    ? await db.select().from(schema.products).where(and(inArray(schema.products.id, card.productIds), eq(schema.products.homeId, home.id)))
    : [];
  return (
    <main className="reveal space-y-4 p-4 pt-6 pc:mx-auto pc:max-w-[720px] pc:py-12">
      <HomeCard home={home} products={products} showAddress={card.showAddress} note={card.note} />
      <p className="text-center text-[12px] text-mute">마당 · 이 링크는 {shortDate(card.expiresAt)}까지 열려 있어요</p>
    </main>
  );
}
