import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { eq, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { emailKey } from "./seal";

// 누구인지 알 수 없는 값으로 바꿔 저장합니다. 열쇠(DATA_KEY)가 있으면 열쇠로 섞어 맞춰 볼 수도 없습니다.
const keyOf = (name: string) => emailKey(`limit:${name}`) ?? createHash("sha256").update(`limit:${name}`).digest("base64url");

/** 한 번 센 뒤, 정해진 시간 안의 횟수가 max를 넘었으면 false. 여러 서버가 동시에 불러도 정확히 셉니다. */
export async function hit(name: string, max: number, windowMs: number): Promise<boolean> {
  const db = await getDb();
  const t = schema.rateLimits;
  const now = new Date();
  const until = new Date(now.getTime() + windowMs);
  const [row] = await db
    .insert(t)
    .values({ key: keyOf(name), n: 1, until })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        n: sql`case when ${t.until} < now() then 1 else ${t.n} + 1 end`,
        until: sql`case when ${t.until} < now() then excluded.until else ${t.until} end`,
      },
    })
    .returning({ n: t.n });
  // 지난 줄은 가끔 한꺼번에 치웁니다
  if (Math.random() < 0.02) await db.delete(t).where(lt(t.until, now));
  return row.n <= max;
}

export async function clearHits(name: string) {
  const db = await getDb();
  await db.delete(schema.rateLimits).where(eq(schema.rateLimits.key, keyOf(name)));
}

/** 요청을 보낸 쪽의 주소. Vercel이 직접 채우는 값이라 이용자가 꾸밀 수 없습니다. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
