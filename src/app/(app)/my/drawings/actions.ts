"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import type { Vault, WrappedKey } from "@/lib/drawingCrypto";
import { MAX_INFO } from "@/lib/drawings";

// 여기로 오는 것은 모두 브라우저에서 잠근 값이에요. 도면 암호나 복구 코드를 받는 함수를 만들지 마세요.
const Wrapped = z.strictObject({ salt: z.base64().max(64), iterations: z.number().int().min(100_000).max(10_000_000), box: z.base64().max(200) });
const VaultShape = z.strictObject({ byPassphrase: Wrapped, byRecovery: Wrapped });

function refresh() {
  revalidatePath("/my");
  revalidatePath("/my/drawings", "layout");
  revalidatePath("/my/plan");
}

/** 처음 한 번만. 이미 있으면 덮어쓰지 않아요 (덮어쓰면 전에 올린 도면을 못 열어요). */
export async function saveVault(vault: Vault): Promise<{ ok: boolean }> {
  const { home } = await requireHome();
  const db = await getDb();
  const rows = await db
    .insert(schema.drawingVaults)
    .values({ homeId: home.id, ...VaultShape.parse(vault) })
    .onConflictDoNothing()
    .returning({ id: schema.drawingVaults.homeId });
  refresh();
  return { ok: rows.length === 1 };
}

export async function savePassphrase(byPassphrase: WrappedKey) {
  const { home } = await requireHome();
  const db = await getDb();
  await db.update(schema.drawingVaults).set({ byPassphrase: Wrapped.parse(byPassphrase) }).where(eq(schema.drawingVaults.homeId, home.id));
  refresh();
}

/** 암호와 복구 코드를 모두 잃었을 때: 열 수 없는 도면과 잠금을 지우고 처음부터 */
export async function resetVault() {
  const { home } = await requireHome();
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(schema.drawings).where(eq(schema.drawings.homeId, home.id));
    await tx.delete(schema.housePlanParts).where(eq(schema.housePlanParts.homeId, home.id)); // 같은 열쇠로 잠근 집 그림
    await tx.delete(schema.drawingVaults).where(eq(schema.drawingVaults.homeId, home.id));
  });
  refresh();
}

export async function saveInfo(id: string, info: string) {
  const { home } = await requireHome();
  const db = await getDb();
  await db
    .update(schema.drawings)
    .set({ info: z.base64().min(1).max(MAX_INFO).parse(info) })
    .where(and(eq(schema.drawings.id, id), eq(schema.drawings.homeId, home.id), isNotNull(schema.drawings.info)));
  refresh();
}

/** 올리다 실패한 도면을 치울 때도 써요 */
export async function discardDrawing(id: string) {
  const { home } = await requireHome();
  const db = await getDb();
  await db.delete(schema.drawings).where(and(eq(schema.drawings.id, id), eq(schema.drawings.homeId, home.id)));
  refresh();
}

export async function deleteDrawing(id: string) {
  await discardDrawing(id);
  redirect("/my/drawings");
}
