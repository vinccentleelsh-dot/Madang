import "server-only";
import path from "node:path";
import { mkdirSync } from "node:fs";
import * as schema from "./schema";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import journal from "../../drizzle/meta/_journal.json";
import { cachedUntilRejected, needsMigration } from "@/lib/cachedPromise";

type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __madangDb?: Promise<DB> };

async function create(): Promise<DB> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(url, {
      max: 5,
      // Supabase 트랜잭션 pooler(6543)는 prepared statement를 못 씁니다.
      prepare: false,
      // 한 연결에 조회를 여러 개 이어 보내면(파이프라이닝) pooler에서 응답이 멈춥니다.
      // 실서비스에서 동시 조회 12개 중 1~4개만 끝나고 나머지는 멈춘 것을 확인(/api/health?parallel).
      // 연결마다 한 번에 하나씩만 보내고, 나머지는 다른 연결을 쓰거나 차례를 기다립니다.
      max_pipeline: 1,
      // 쉬는 연결은 20초 뒤 닫아 pooler 자리를 오래 붙잡지 않고, 연결이 안 되면 10초에 포기합니다.
      idle_timeout: 20,
      connect_timeout: 10,
    });
    const db = drizzle(client, { schema });
    try {
      // 새 서버가 뜰 때마다 DDL을 보내지 않도록, 이미 최신이면 마이그레이션을 건너뜁니다.
      if (needsMigration(await lastAppliedMigration(client), LATEST_MIGRATION)) {
        await migrate(db, { migrationsFolder });
      }
    } catch (e) {
      await client.end({ timeout: 1 }).catch(() => {});
      throw e;
    }
    return db as unknown as DB;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as DB;
}

const LATEST_MIGRATION = Math.max(...journal.entries.map((e) => e.when));

/** DB에 적용된 마지막 마이그레이션 시각. 기록 테이블이 아직 없으면 null. */
async function lastAppliedMigration(client: import("postgres").Sql): Promise<number | null> {
  try {
    const rows = await client`select max(created_at) as last from drizzle.__drizzle_migrations`;
    const last = rows[0]?.last;
    return last == null ? null : Number(last);
  } catch (e) {
    const code = (e as { code?: string }).code;
    // 42P01: 테이블 없음, 3F000: 스키마 없음 → 처음 설치
    if (code === "42P01" || code === "3F000") return null;
    throw e;
  }
}

/**
 * 첫 호출 때 연결하고 마이그레이션을 적용합니다.
 * 실패하면 기억하지 않고 다음 요청 때 다시 연결합니다.
 * (예전에는 실패도 기억해서, DB가 잠깐 느렸던 서버는 꺼질 때까지 모든 화면이 열리지 않았습니다.)
 */
export function getDb(): Promise<DB> {
  return cachedUntilRejected(
    () => g.__madangDb,
    (p) => (g.__madangDb = p),
    create,
  );
}

export { schema };
