import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, notExists, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { CurrentUser, Home } from "@/lib/auth";
import { KNOWN_CLIENTS, connectOpenFor, parseClient, pkceOk, refreshPlan, type AiClient } from "@/lib/aiOauth";
import type { Grant } from "@/lib/aiGrants";

const CODE_MIN = 5;
const ACCESS_MIN = 60;
const REFRESH_DAYS = 60;
const CALL_DAYS = 90;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const make = (kind: string) => `${kind}_${randomBytes(32).toString("base64url")}`;
const after = (min: number) => new Date(Date.now() + min * 60_000);

/** AI 앱이 공개한 문서를 읽어 이름과 돌아갈 주소를 확인합니다. 정해 둔 앱이 아니면 null */
export async function findClient(id: string | undefined): Promise<AiClient | null> {
  const known = KNOWN_CLIENTS.find((c) => c.id === id);
  if (!known) return null;
  try {
    const res = await fetch(known.id, { redirect: "error", signal: AbortSignal.timeout(3000), headers: { Accept: "application/json" }, next: { revalidate: 3600 } });
    const text = res.ok ? await res.text() : "";
    if (text && text.length < 20_000) return parseClient(known.id, JSON.parse(text)) ?? known;
  } catch {
    // 잠깐 못 읽으면 확인해 둔 값으로
  }
  return known;
}

/** 허락한 직후 앱에 건네는 한 번짜리 교환 번호 */
export async function issueCode(v: { userId: string; client: AiClient; redirectUri: string; challenge: string; grants: Grant[] }): Promise<string> {
  const db = await getDb();
  const code = make("mdc");
  await db.delete(schema.aiCodes).where(lt(schema.aiCodes.expiresAt, after(-24 * 60)));
  await db.insert(schema.aiCodes).values({
    hash: hash(code),
    userId: v.userId,
    clientId: v.client.id,
    clientName: v.client.name,
    redirectUri: v.redirectUri,
    challenge: v.challenge,
    grants: v.grants,
    expiresAt: after(CODE_MIN),
  });
  return code;
}

export type Tokens = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };

async function issueTokens(connectionId: string): Promise<Tokens> {
  const db = await getDb();
  const access = make("mda");
  const refresh = make("mdr");
  await db.insert(schema.aiTokens).values([
    { hash: hash(access), connectionId, kind: "access", expiresAt: after(ACCESS_MIN) },
    { hash: hash(refresh), connectionId, kind: "refresh", expiresAt: after(REFRESH_DAYS * 24 * 60) },
  ]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_MIN * 60, refresh_token: refresh, scope: "madang offline_access" };
}

/** 교환 번호 → 출입증. 번호가 틀리거나 이미 썼으면 null */
export async function exchangeCode(v: { code: string; clientId: string; redirectUri: string; verifier: string }): Promise<Tokens | null> {
  const db = await getDb();
  const t = schema.aiCodes;
  const [row] = await db.select().from(t).where(eq(t.hash, hash(v.code))).limit(1);
  if (!row || row.clientId !== v.clientId || row.redirectUri !== v.redirectUri || !pkceOk(v.verifier, row.challenge)) return null;
  if (!connectOpenFor(row.userId)) return null;
  const [mine] = await db
    .update(t)
    .set({ usedAt: new Date() })
    .where(and(eq(t.hash, row.hash), isNull(t.usedAt), gt(t.expiresAt, new Date())))
    .returning({ hash: t.hash });
  if (!mine) {
    // 같은 번호가 두 번 왔으면 처음에 준 출입증도 믿지 않습니다
    if (row.connectionId) await db.delete(schema.aiConnections).where(eq(schema.aiConnections.id, row.connectionId));
    return null;
  }
  const [c] = await db
    .insert(schema.aiConnections)
    .values({ userId: row.userId, clientId: row.clientId, clientName: row.clientName, grants: row.grants })
    .returning({ id: schema.aiConnections.id });
  await db.update(t).set({ connectionId: c.id }).where(eq(t.hash, row.hash));
  return issueTokens(c.id);
}

export async function refreshTokens(v: { token: string; clientId: string }): Promise<Tokens | null> {
  const db = await getDb();
  const t = schema.aiTokens;
  const [row] = await db
    .select({ t, c: schema.aiConnections })
    .from(t)
    .innerJoin(schema.aiConnections, eq(schema.aiConnections.id, t.connectionId))
    .where(and(eq(t.hash, hash(v.token)), eq(t.kind, "refresh")))
    .limit(1);
  if (!row || row.c.clientId !== v.clientId || !connectOpenFor(row.c.userId)) return null;
  const plan = refreshPlan(row.t);
  if (plan === "stolen") await db.delete(schema.aiConnections).where(eq(schema.aiConnections.id, row.c.id));
  if (plan !== "ok") return null;
  await db.update(t).set({ usedAt: new Date() }).where(and(eq(t.hash, row.t.hash), isNull(t.usedAt)));
  await db.delete(t).where(and(eq(t.connectionId, row.c.id), lt(t.expiresAt, new Date())));
  return issueTokens(row.c.id);
}

/** 앱이 스스로 연결을 끊을 때 */
export async function revokeToken(token: string) {
  const db = await getDb();
  const [row] = await db.select({ id: schema.aiTokens.connectionId }).from(schema.aiTokens).where(eq(schema.aiTokens.hash, hash(token))).limit(1);
  if (row) await db.delete(schema.aiConnections).where(eq(schema.aiConnections.id, row.id));
}

export type AiCaller = { connectionId: string; clientId: string; grants: Grant[]; user: CurrentUser; home: Home };

/** 출입증을 가진 요청이 누구의 무엇을 볼 수 있는지. 연결을 끊었거나 기한이 지났으면 null */
export async function callerOf(token: string): Promise<AiCaller | null> {
  const db = await getDb();
  const [row] = await db
    .select({ c: schema.aiConnections, user: schema.users, home: schema.homes })
    .from(schema.aiTokens)
    .innerJoin(schema.aiConnections, eq(schema.aiConnections.id, schema.aiTokens.connectionId))
    .innerJoin(schema.users, eq(schema.users.id, schema.aiConnections.userId))
    .innerJoin(schema.homes, eq(schema.homes.ownerId, schema.users.id))
    .where(and(eq(schema.aiTokens.hash, hash(token)), eq(schema.aiTokens.kind, "access"), gt(schema.aiTokens.expiresAt, new Date())))
    .limit(1);
  if (!row || !connectOpenFor(row.user.id)) return null;
  return { connectionId: row.c.id, clientId: row.c.clientId, grants: row.c.grants, user: row.user, home: row.home };
}

/** AI가 한 일을 남깁니다. 90일이 지난 것은 지웁니다. */
export async function noteCall(connectionId: string, what: string) {
  const db = await getDb();
  await db.insert(schema.aiCalls).values({ connectionId, what: what.slice(0, 200) });
  await db.update(schema.aiConnections).set({ lastUsedAt: new Date() }).where(eq(schema.aiConnections.id, connectionId));
  await db.delete(schema.aiCalls).where(and(eq(schema.aiCalls.connectionId, connectionId), lt(schema.aiCalls.createdAt, after(-CALL_DAYS * 24 * 60))));
}

/** 내 연결과 최근에 한 일. 출입증 기한이 모두 지난 연결은 이미 끊긴 것이라 치웁니다. */
export async function myConnections(userId: string) {
  const db = await getDb();
  const c = schema.aiConnections;
  await db.delete(c).where(
    and(
      eq(c.userId, userId),
      lt(c.createdAt, after(-10)), // 방금 만들어 출입증을 넣기 직전인 연결은 두기
      notExists(db.select({ x: sql`1` }).from(schema.aiTokens).where(and(eq(schema.aiTokens.connectionId, c.id), gt(schema.aiTokens.expiresAt, new Date())))),
    ),
  );
  const list = await db.select().from(c).where(eq(c.userId, userId)).orderBy(desc(c.createdAt));
  const calls = await db
    .select({ id: schema.aiCalls.id, what: schema.aiCalls.what, at: schema.aiCalls.createdAt, client: c.clientName })
    .from(schema.aiCalls)
    .innerJoin(c, eq(c.id, schema.aiCalls.connectionId))
    .where(eq(c.userId, userId))
    .orderBy(desc(schema.aiCalls.createdAt))
    .limit(20);
  return { list, calls };
}

export async function disconnect(userId: string, connectionId: string) {
  const db = await getDb();
  await db.delete(schema.aiConnections).where(and(eq(schema.aiConnections.id, connectionId), eq(schema.aiConnections.userId, userId)));
}
