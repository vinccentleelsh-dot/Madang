import "server-only";
import { getDb, schema } from "@/db";

export async function notify(userId: string, kind: string, title: string, href?: string) {
  const db = await getDb();
  await db.insert(schema.notifications).values({ userId, kind, title, href });
}
