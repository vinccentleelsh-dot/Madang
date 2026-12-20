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
    const client = postgres(url, { max: 5, prepare: false });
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
