import { sql } from "drizzle-orm";
import { getDb } from "@/db";

/** 배포 상태 확인용. 비밀값 없이 어느 단계에서 막혔는지만 알려 줍니다. */
export async function GET() {
  const mode = process.env.DATABASE_URL ? "postgres" : "pglite";
  try {
    const db = await getDb();
    await db.execute(sql`select 1 from users limit 1`);
    return Response.json({ ok: true, db: mode, weather: process.env.KMA_SERVICE_KEY ? "kma" : "open-meteo" });
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string; message?: string }; message?: string };
    const message = String(err.cause?.message ?? err.message ?? "")
      .replace(/postgres(ql)?:\/\/\S+/g, "[url]")
      .slice(0, 200);
    return Response.json({ ok: false, db: mode, code: err.cause?.code ?? err.code ?? null, message }, { status: 500 });
  }
}
