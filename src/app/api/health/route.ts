import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { currentKid } from "@/lib/seal";
import { getWeather } from "@/lib/weather";

/** 배포 상태 확인용. 비밀값 없이 어느 단계에서 막혔는지만 알려 줍니다. */
export async function GET() {
  const mode = process.env.DATABASE_URL ? "postgres" : "pglite";
  try {
    const db = await getDb();
    await db.execute(sql`select 1 from users limit 1`);
    // DB까지 한 번 다녀오는 시간(ms). 같은 지역이면 몇 ms, 멀면 100ms 넘게 나옵니다.
    const dbMs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      await db.execute(sql`select 1`);
      dbMs.push(Math.round(performance.now() - t));
    }
    const lock = currentKid(); // 잠금 열쇠의 확인 번호 (없으면 null). 열쇠는 알 수 없음
    // 양평군 근처 좌표로 날씨 연동을 함께 확인 (기상청 키가 있으면 kma)
    const w = await getWeather(37.49, 127.49);
    return Response.json({ ok: true, db: mode, lock, dbMs, region: process.env.VERCEL_REGION ?? null, dbRegion: dbRegion(), weather: w ? { source: w.source, temp: w.temp, sky: w.sky } : null });
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string; message?: string }; message?: string };
    const message = String(err.cause?.message ?? err.message ?? "")
      .replace(/postgres(ql)?:\/\/\S+/g, "[url]")
      .slice(0, 200);
    return Response.json({ ok: false, db: mode, code: err.cause?.code ?? err.code ?? null, message }, { status: 500 });
  }
}

/** Supabase pooler 주소에 들어 있는 지역 이름만 꺼냅니다 (예: ap-northeast-2). 주소·비밀번호는 내보내지 않습니다. */
function dbRegion(): string | null {
  let host = "";
  try {
    host = new URL(process.env.DATABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
  return /^aws-\d+-([a-z0-9-]+)\.pooler\.supabase\.com$/.exec(host)?.[1] ?? (host.endsWith(".supabase.co") ? "supabase-direct" : null);
}
