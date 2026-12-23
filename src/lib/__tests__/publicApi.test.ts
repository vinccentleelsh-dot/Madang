import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

// 새 테이블을 만들 때 .enableRLS()를 빠뜨리면 여기서 걸립니다.
test("모든 테이블이 공개 API(anon·authenticated)에 닫혀 있다", async () => {
  const pg = new PGlite();
  // Supabase처럼 두 역할에 기본 권한을 준 상태에서 시작
  await pg.exec(`
    create role anon; create role authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });

  const open = await pg.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`);
  assert.deepEqual(open.rows, []);
  const granted = await pg.query(`select table_name from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated')`);
  assert.deepEqual(granted.rows, []);

  // 앱(테이블 주인)은 그대로 읽고 쓴다
  await pg.exec(`insert into users (id, nickname) values ('u1', '이웃')`);
  assert.equal((await pg.query(`select id from users`)).rows.length, 1);
  await pg.exec(`set role anon`);
  await assert.rejects(pg.query(`select id from users`), /permission denied/);
  await pg.close();
});
