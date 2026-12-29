import "server-only";
import { createHash } from "node:crypto";
import * as webpush from "web-push";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { kindInfo, type PushKeys, type PushMessage } from "@/lib/pushText";
import { cachedUntilRejected } from "@/lib/cachedPromise";
import { siteBase } from "@/lib/util";

// 웹 푸시: 브라우저 회사(구글·애플·모질라·마이크로소프트)의 알림 서버를 거쳐 기기로 보냅니다.
// 내용은 기기마다 다른 열쇠로 잠겨 있어 중간의 회사는 읽을 수 없습니다 (RFC 8291).

type Vapid = { publicKey: string; privateKey: string };
const g = globalThis as unknown as { __madangVapid?: Promise<Vapid> };

/**
 * 보내는 쪽이 마당임을 증명하는 서명 열쇠. 처음 쓸 때 서버가 만들어 DB에 둡니다 (DATA_KEY가 있으면 잠가서).
 * 이 열쇠가 바뀌면 켜 둔 기기가 모두 끊기므로, 여러 서버가 동시에 만들어도 먼저 저장된 것만 씁니다.
 */
async function loadVapid(): Promise<Vapid> {
  const db = await getDb();
  const read = async () => (await db.select().from(schema.serverKeys).where(eq(schema.serverKeys.id, "vapid")).limit(1))[0]?.value;
  const saved = await read();
  if (saved) return saved;
  await db.insert(schema.serverKeys).values({ id: "vapid", value: webpush.generateVAPIDKeys() }).onConflictDoNothing();
  return (await read())!;
}
const vapid = () =>
  cachedUntilRejected(
    () => g.__madangVapid,
    (p) => (g.__madangVapid = p),
    loadVapid,
  );

export const vapidPublicKey = async () => (await vapid()).publicKey;

export const endpointHash = (endpoint: string) => createHash("sha256").update(`push:${endpoint}`).digest("base64url");

/** 한 사람이 켤 수 있는 기기 수. 넘으면 오래된 것부터 지웁니다 */
const MAX_DEVICES = 10;

export async function saveDevice(userId: string, sessionId: string, endpoint: string, keys: PushKeys) {
  const db = await getDb();
  await db
    .insert(schema.pushSubscriptions)
    .values({ userId, sessionId, endpointHash: endpointHash(endpoint), endpoint, keys })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpointHash, set: { userId, sessionId, endpoint, keys } });
  const all = await db
    .select({ id: schema.pushSubscriptions.id })
    .from(schema.pushSubscriptions)
    .where(eq(schema.pushSubscriptions.userId, userId))
    .orderBy(desc(schema.pushSubscriptions.createdAt));
  const old = all.slice(MAX_DEVICES).map((r) => r.id);
  if (old.length) await db.delete(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.id, old));
}

export async function removeDevice(userId: string, endpoint: string) {
  const db = await getDb();
  await db.delete(schema.pushSubscriptions).where(and(eq(schema.pushSubscriptions.userId, userId), eq(schema.pushSubscriptions.endpointHash, endpointHash(endpoint))));
}

/** 그 사람이 켠 기기로 보냅니다. 끈 갈래면 보내지 않고, 없어진 기기는 지웁니다. 보낸 기기 수를 돌려줍니다. */
export async function sendPush(userId: string, kind: string, msg: PushMessage): Promise<number> {
  const db = await getDb();
  const devices = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId));
  if (!devices.length) return 0;
  const [prefs] = await db.select().from(schema.pushPrefs).where(eq(schema.pushPrefs.userId, userId)).limit(1);
  if (prefs && !prefs[kindInfo(kind).topic]) return 0;
  const sent = await Promise.all(devices.map((d) => deliver(d, msg, kind)));
  return sent.filter(Boolean).length;
}

/** 시험 알림: 갈래 설정과 상관없이 이 기기 하나로만 */
export async function sendTest(userId: string, endpoint: string, msg: PushMessage): Promise<boolean> {
  const db = await getDb();
  const [d] = await db
    .select()
    .from(schema.pushSubscriptions)
    .where(and(eq(schema.pushSubscriptions.userId, userId), eq(schema.pushSubscriptions.endpointHash, endpointHash(endpoint))))
    .limit(1);
  return d ? deliver(d, msg, "test") : false;
}

async function deliver(d: typeof schema.pushSubscriptions.$inferSelect, msg: PushMessage, kind: string): Promise<boolean> {
  const daily = kind === "weather" || kind === "task";
  try {
    await webpush.sendNotification({ endpoint: d.endpoint, keys: d.keys }, JSON.stringify(msg), {
      vapidDetails: { subject: siteBase().startsWith("https://") ? siteBase() : "https://madang-weld.vercel.app", ...(await vapid()) },
      TTL: (daily ? 12 : 72) * 3600, // 꺼져 있던 기기에 철 지난 날씨가 가지 않게
      urgency: kind === "task" ? "normal" : "high",
      timeout: 10_000,
    });
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      // 알림을 막았거나 브라우저를 지운 기기
      const db = await getDb();
      await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, d.id));
    } else {
      console.error("알림을 보내지 못했어요", kind, new URL(d.endpoint).hostname, status ?? (e as Error).message, (e as { body?: string }).body?.slice(0, 200));
    }
    return false;
  }
}
