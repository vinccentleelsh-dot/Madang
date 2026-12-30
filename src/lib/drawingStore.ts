import "server-only";
import { and, count, eq, isNotNull, isNull, lt, sql, sum } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Vault } from "./drawingCrypto";
import { LOCK_OVERHEAD, MAX_DRAWING, MAX_HOME_DRAWINGS, partBytes, partCount, sizeLabel, type LockedDrawing } from "./drawings";

/**
 * 서비스 전체 도면 용량의 기본 상한(MB). 도면은 DB에 들어 있고 Supabase 무료 요금제의 DB는 500MB라,
 * 도면 때문에 서비스가 멈추지 않게 여유를 두고 막아요. DRAWINGS_TOTAL_MB로 바꿀 수 있어요.
 */
const TOTAL_MB = 300;
export const totalCap = () => (Number(process.env.DRAWINGS_TOTAL_MB) || TOTAL_MB) * 1024 * 1024;

const { drawings, drawingParts, drawingVaults } = schema;
type Result<T> = ({ ok: true } & T) | { ok: false; status: number; error: string };
const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const BROKEN = "파일이 올라오다 끊겼어요. 다시 올려 주세요.";

export async function getVault(homeId: string): Promise<Vault | null> {
  const db = await getDb();
  const [v] = await db
    .select({ byPassphrase: drawingVaults.byPassphrase, byRecovery: drawingVaults.byRecovery })
    .from(drawingVaults)
    .where(eq(drawingVaults.homeId, homeId))
    .limit(1);
  return v ?? null;
}

const locked = { id: drawings.id, size: drawings.size, info: drawings.info, createdAt: drawings.createdAt };
const toLocked = (r: { id: string; size: number; info: string | null; createdAt: Date }): LockedDrawing => ({ ...r, info: r.info!, createdAt: r.createdAt.toISOString() });

export async function listDrawings(homeId: string) {
  const db = await getDb();
  return (await db.select(locked).from(drawings).where(and(eq(drawings.homeId, homeId), isNotNull(drawings.info)))).map(toLocked);
}
export async function getDrawing(homeId: string, id: string) {
  const db = await getDb();
  const [r] = await db.select(locked).from(drawings).where(and(eq(drawings.id, id), eq(drawings.homeId, homeId), isNotNull(drawings.info))).limit(1);
  return r ? toLocked(r) : null;
}

/** 올리기 시작: 자리를 만들어 두고, 잠근 조각이 다 오면 finishDrawing이 보이게 해요. */
export async function startDrawing(homeId: string, size: number): Promise<Result<{ id: string }>> {
  if (!Number.isInteger(size) || size <= 0 || size > MAX_DRAWING) return fail(400, `파일 하나는 ${sizeLabel(MAX_DRAWING)}까지 올릴 수 있어요.`);
  if (!(await getVault(homeId))) return fail(409, "도면 암호를 먼저 정해 주세요.");
  const db = await getDb();
  // 올리다 만 것은 한 시간 뒤 치워요
  await db.delete(drawings).where(and(eq(drawings.homeId, homeId), isNull(drawings.info), lt(drawings.createdAt, new Date(Date.now() - 3600e3))));
  const [mine] = await db.select({ n: sum(drawings.size).mapWith(Number) }).from(drawings).where(eq(drawings.homeId, homeId));
  if ((mine?.n ?? 0) + size > MAX_HOME_DRAWINGS) {
    return fail(400, `도면 보관함은 모두 ${sizeLabel(MAX_HOME_DRAWINGS)}까지예요. 안 쓰는 도면을 지우고 다시 올려 주세요.`);
  }
  const [all] = await db.select({ n: sum(drawings.size).mapWith(Number) }).from(drawings);
  if ((all?.n ?? 0) + size > totalCap()) return fail(507, "지금은 서비스의 도면 저장 공간이 가득 찼어요. 나중에 다시 올려 주세요.");
  const [row] = await db.insert(drawings).values({ homeId, size }).returning({ id: drawings.id });
  return { ok: true, id: row.id };
}

async function uploading(homeId: string, id: string) {
  const db = await getDb();
  const [d] = await db.select({ size: drawings.size }).from(drawings).where(and(eq(drawings.id, id), eq(drawings.homeId, homeId), isNull(drawings.info))).limit(1);
  return d ?? null;
}

export async function savePart(homeId: string, id: string, n: number, data: Buffer): Promise<Result<object>> {
  const d = await uploading(homeId, id);
  if (!d) return fail(404, "올리던 도면을 찾지 못했어요. 처음부터 다시 올려 주세요.");
  if (!Number.isInteger(n) || n < 0 || n >= partCount(d.size) || data.length !== partBytes(d.size, n) + LOCK_OVERHEAD) return fail(400, BROKEN);
  const db = await getDb();
  await db
    .insert(drawingParts)
    .values({ drawingId: id, n, data })
    .onConflictDoUpdate({ target: [drawingParts.drawingId, drawingParts.n], set: { data } });
  return { ok: true };
}

export async function finishDrawing(homeId: string, id: string, info: string): Promise<Result<object>> {
  const d = await uploading(homeId, id);
  if (!d) return fail(404, "올리던 도면을 찾지 못했어요. 처음부터 다시 올려 주세요.");
  const db = await getDb();
  const [got] = await db
    .select({ parts: count(), bytes: sql<number>`coalesce(sum(octet_length(${drawingParts.data})), 0)`.mapWith(Number) })
    .from(drawingParts)
    .where(eq(drawingParts.drawingId, id));
  if (got.parts !== partCount(d.size) || got.bytes !== lockedSize(d.size)) return fail(400, BROKEN);
  await db.update(drawings).set({ info }).where(eq(drawings.id, id));
  return { ok: true };
}

export const lockedSize = (size: number) => size + partCount(size) * LOCK_OVERHEAD;

/** 잠근 조각을 하나씩 읽어 흘려보내요. 큰 파일도 메모리에 통째로 올리지 않아요. */
export function drawingStream(id: string, size: number) {
  let n = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const db = await getDb();
        const [part] = await db
          .select({ data: drawingParts.data })
          .from(drawingParts)
          .where(and(eq(drawingParts.drawingId, id), eq(drawingParts.n, n)))
          .limit(1);
        if (!part) throw new Error(`drawing part ${n} missing`);
        controller.enqueue(new Uint8Array(part.data));
        if (++n >= partCount(size)) controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
  });
}
