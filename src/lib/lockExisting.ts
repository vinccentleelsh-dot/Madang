import "server-only";
import { and, count, eq, is, isNotNull, isNull, ne, sql, type SQL } from "drizzle-orm";
import { getTableConfig, PgCustomColumn, PgTable, type PgColumn } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/db";
import { emailKey, isSealed, isSealedBytes, seal, sealBytes, sealOn, tokenHash, unseal, unsealBytes } from "./seal";

type Db = Awaited<ReturnType<typeof getDb>>;

/** 잠그는 형식(encText 등)을 쓰는 칸을 스키마에서 모두 찾습니다. 새 칸도 저절로 포함됩니다. */
export function lockedColumns(): { table: PgTable; col: PgColumn }[] {
  return (Object.values(schema) as unknown[])
    .filter((t): t is PgTable => is(t, PgTable))
    .flatMap((table) => getTableConfig(table).columns.filter((c) => is(c, PgCustomColumn)).map((col) => ({ table, col })));
}

const idOf = (t: PgTable) => (t as unknown as { id: PgColumn }).id;
const isBytes = (c: PgColumn) => c.getSQLType() === "bytea";

// 이메일·링크는 찾는 값(색인)이 먼저 있어야 잠근 뒤에도 로그인과 링크가 됩니다.
const LOOKUPS: { table: PgTable; col: PgColumn; key: PgColumn; make: (v: string) => string | null }[] = [
  { table: schema.users, col: schema.users.email, key: schema.users.emailKey, make: emailKey },
  { table: schema.shareCards, col: schema.shareCards.token, key: schema.shareCards.tokenHash, make: tokenHash },
  { table: schema.complexNotices, col: schema.complexNotices.shareToken, key: schema.complexNotices.shareTokenHash, make: tokenHash },
];

function openRows(col: PgColumn): SQL {
  const lookup = LOOKUPS.find((l) => l.col === col);
  return and(
    isNotNull(col),
    isBytes(col) ? sql`substring(${col} from 1 for 6) <> ${"MDENC1"}::bytea` : and(ne(sql`${col}`, ""), sql`${col} not like 'enc1.%'`),
    lookup && isNotNull(lookup.key),
  )!;
}

const roughRows = (t: typeof schema.homes | typeof schema.posts) =>
  sql`(${t.lat} <> round(${t.lat}::numeric, 2)::float8 or ${t.lng} <> round(${t.lng}::numeric, 2)::float8)`;

/** 한 번에 여러 줄의 값을 바꿉니다. 그 사이 누가 고친 줄(old가 다름)은 건드리지 않습니다. */
async function swap(db: Db, table: PgTable, set: PgColumn, check: PgColumn | null, rows: { id: string; old: string; next: string }[]) {
  if (!rows.length) return;
  const values = sql.join(rows.map((r) => sql`(${r.id}::text, ${r.old}::text, ${r.next}::text)`), sql`, `);
  await db.execute(sql`
    update ${table} set ${sql.identifier(set.name)} = v.next
    from (values ${values}) as v(id, old, next)
    where ${idOf(table)} = v.id ${check ? sql`and ${check} = v.old` : sql`and ${set} is null`}`);
}

/**
 * 열쇠를 등록하기 전에 평문으로 저장된 줄을 잠급니다. 여러 번 불러도 안전하고, 시간이 다 되면 남은 수를 돌려줍니다.
 * 잠근 값을 다시 열어 원래 값과 같은지 확인한 줄만 바꿉니다.
 */
export async function lockExisting(budgetMs = 20_000): Promise<number> {
  if (!sealOn()) throw new Error("DATA_KEY가 없어요");
  const db = await getDb();
  const until = Date.now() + budgetMs;

  for (const { table, col, key, make } of LOOKUPS) {
    const rows = await db.select({ id: idOf(table), v: sql<string>`${col}` }).from(table).where(and(isNotNull(col), isNull(key)));
    await swap(db, table, key, null, rows.map((r) => ({ id: String(r.id), old: "", next: make(unseal(r.v))! })));
  }

  for (const t of [schema.homes, schema.posts]) {
    await db
      .update(t)
      .set({ lat: sql`round(${t.lat}::numeric, 2)::float8`, lng: sql`round(${t.lng}::numeric, 2)::float8` })
      .where(roughRows(t));
  }

  for (const { table, col } of lockedColumns()) {
    if (isBytes(col)) continue;
    while (Date.now() < until) {
      const rows = await db.select({ id: idOf(table), v: sql<string>`${col}` }).from(table).where(openRows(col)).limit(200);
      const next = rows.map((r) => ({ id: String(r.id), old: r.v, next: seal(r.v) }));
      if (next.some((r) => !isSealed(r.next) || unseal(r.next) !== r.old)) throw new Error("잠근 값을 다시 열어 보니 달라요");
      await swap(db, table, col, col, next);
      if (rows.length < 200) break;
    }
  }

  while (Date.now() < until) {
    const rows = await db.select({ id: schema.images.id, data: schema.images.data }).from(schema.images).where(openRows(schema.images.data)).limit(4);
    await Promise.all(
      rows.map(async (r) => {
        const box = sealBytes(r.data);
        if (!isSealedBytes(box) || !unsealBytes(box).equals(r.data)) throw new Error("잠근 사진을 다시 열어 보니 달라요");
        await db.update(schema.images).set({ data: sql`${box}::bytea` }).where(and(eq(schema.images.id, r.id), openRows(schema.images.data)));
      }),
    );
    if (rows.length < 4) break;
  }
  return openCount();
}

/** 아직 평문인 값의 수 */
export async function openCount(): Promise<number> {
  const db = await getDb();
  const counts = await Promise.all([
    ...lockedColumns().map(({ table, col }) => db.select({ n: count() }).from(table).where(openRows(col))),
    ...LOOKUPS.map(({ table, col, key }) => db.select({ n: count() }).from(table).where(and(isNotNull(col), isNull(key)))),
    ...[schema.homes, schema.posts].map((t) => db.select({ n: count() }).from(t).where(roughRows(t))),
  ]);
  return counts.reduce((sum, [r]) => sum + r.n, 0);
}
