import "server-only";
import { and, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { emailKey, emailKeys } from "./seal";

/** 이메일로 가입자를 찾습니다. 아직 잠그지 않은 예전 줄은 평문으로 비교합니다. */
export async function findUserByEmail(email: string) {
  const db = await getDb();
  const [user] = await db
    .select()
    .from(schema.users)
    .where(or(inArray(schema.users.emailKey, emailKeys(email)), and(isNull(schema.users.emailKey), sql`${schema.users.email} = ${email}`)))
    .limit(1);
  return user ?? null;
}

/** 가입할 때 넣을 이메일 칸들 */
export const emailColumns = (email: string | null) => ({ email, emailKey: email ? emailKey(email) : null });
