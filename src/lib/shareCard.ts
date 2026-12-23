import "server-only";
import { and, eq, gt, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "./auth";
import { cardMessage } from "./kakaoMessage";
import { byToken } from "./linkToken";
import { shortDate, siteBase } from "./util";

/** 아직 열려 있는 내 집 카드와, 카카오톡으로 보낼 글·주소 */
export async function openCard(home: Home, token: string) {
  const db = await getDb();
  const [card] = await db
    .select()
    .from(schema.shareCards)
    .where(and(byToken(schema.shareCards.tokenHash, schema.shareCards.token, token), eq(schema.shareCards.homeId, home.id), gt(schema.shareCards.expiresAt, new Date())))
    .limit(1);
  if (!card) return null;
  const products = card.productIds.length
    ? await db.select().from(schema.products).where(and(inArray(schema.products.id, card.productIds), eq(schema.products.homeId, home.id)))
    : [];
  return {
    card,
    products,
    url: `${siteBase()}/card/${card.token}`,
    message: cardMessage({ homeName: home.name, productNames: products.map((p) => p.name), until: shortDate(card.expiresAt) }),
  };
}
