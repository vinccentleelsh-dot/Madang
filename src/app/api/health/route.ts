import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { registerStatus } from "@/lib/buildingRegister";
import { currentKid } from "@/lib/seal";
import { getWeather } from "@/lib/weather";
import { withTimeout } from "@/lib/trace";

/** 배포 상태 확인용. 비밀값 없이 어느 단계에서 막혔는지만 알려 줍니다. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.has("deep")) return deepCheck();
  // /api/health?draft — '주소로 배치도 만들기'에 필요한 키가 있고 건축물대장이 답하는지
  if (params.has("draft")) return Response.json({ mapKey: Boolean(process.env.VWORLD_KEY), register: await registerStatus() });
  if (params.has("parallel")) return parallelCheck();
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

/**
 * /api/health?deep — 화면이 멈출 때 원인 찾기용. 표마다 2초 안에 읽히는지, 오래 붙잡힌 잠금이 있는지만 봅니다.
 * 쿼리 내용·사용자 정보는 내보내지 않습니다.
 */
async function deepCheck() {
  try {
    const db = await getDb();
    const tables = (await db.execute(sql`select tablename as t from pg_tables where schemaname = 'public' order by 1`)) as unknown as { t: string }[];
    const probe = await Promise.all(
      tables.map(async ({ t }) => {
        const started = performance.now();
        try {
          await db.transaction(async (tx) => {
            await tx.execute(sql`set local lock_timeout = '2s'`);
            await tx.execute(sql`set local statement_timeout = '4s'`);
            await tx.execute(sql.raw(`select 1 from "${t.replace(/"/g, "")}" limit 1`));
          });
          return { t, ms: Math.round(performance.now() - started) };
        } catch (e) {
          const err = e as { code?: string; cause?: { code?: string } };
          return { t, ms: Math.round(performance.now() - started), error: err.cause?.code ?? err.code ?? "error" };
        }
      }),
    );
    const sessions = await db.execute(sql`
      select state, wait_event_type as wait, count(*)::int as n,
             max(extract(epoch from now() - xact_start))::int as "oldestXactSec"
      from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()
      group by 1, 2 order by 3 desc`);
    const heavyLocks = await db.execute(sql`
      select c.relname as "table", l.mode, a.state,
             extract(epoch from now() - a.xact_start)::int as "xactSec",
             extract(epoch from now() - a.state_change)::int as "stateSec"
      from pg_locks l
      join pg_class c on c.oid = l.relation
      join pg_stat_activity a on a.pid = l.pid
      where l.granted and l.mode in ('AccessExclusiveLock', 'ExclusiveLock', 'ShareRowExclusiveLock')
        and c.relnamespace = 'public'::regnamespace and a.pid <> pg_backend_pid()
      order by 4 desc nulls last limit 20`);
    const blocked = await db.execute(sql`
      select count(*)::int as n from pg_stat_activity
      where datname = current_database() and cardinality(pg_blocking_pids(pid)) > 0`);
    return Response.json({
      ok: probe.every((p) => !p.error),
      slow: probe.filter((p) => p.error || p.ms > 500),
      tables: probe.length,
      sessions,
      heavyLocks,
      blocked,
    });
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string; message?: string }; message?: string };
    return Response.json({ ok: false, code: err.cause?.code ?? err.code ?? null, message: String(err.cause?.message ?? err.message ?? "").slice(0, 200) }, { status: 500 });
  }
}

/**
 * /api/health?parallel — 트랜잭션 없는 조회 12개를 한꺼번에 보내 모두 끝나는지 봅니다 (각 5초 제한).
 * 한 연결에 여러 조회를 이어 보내는(파이프라이닝) 경우 pooler에서 멈추는지 확인하는 용도.
 */
async function parallelCheck() {
  const db = await getDb();
  const started = performance.now();
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      withTimeout(db.execute(sql`select pg_sleep(0.02), ${i}::int as i`), 5_000, `q${i}`).then(
        () => Math.round(performance.now() - started),
        () => -1,
      ),
    ),
  );
  return Response.json({ ok: results.every((ms) => ms >= 0), done: results.filter((ms) => ms >= 0).length, of: results.length, ms: results, port: dbPort() });
}

/** pooler 포트만 (6543 트랜잭션 모드, 5432 세션 모드) */
function dbPort(): string | null {
  try {
    return new URL(process.env.DATABASE_URL ?? "").port || "5432";
  } catch {
    return null;
  }
}
