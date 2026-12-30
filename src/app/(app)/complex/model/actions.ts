"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOfficer } from "@/lib/complex";
import { alignFile, type ComplexModel } from "@/lib/complexModel";
import { modelFileSchema, modelSchema } from "@/lib/complexModelSchema";
import { loadModel } from "@/lib/complexModelStore";

export async function saveModel(input: ComplexModel): Promise<{ error: string }> {
  const { complex } = await requireOfficer();
  const parsed = modelSchema.safeParse(input);
  if (!parsed.success) return { error: "저장하지 못했어요. 집이 단지 밖으로 멀리 나가 있지 않은지 봐 주세요." };
  const db = await getDb();
  const [map] = await db.select({ data: schema.complexMaps.data }).from(schema.complexMaps).where(eq(schema.complexMaps.complexId, complex.id)).limit(1);
  if (!map) return { error: "배치도가 없어서 저장하지 못했어요. 배치도를 먼저 만들어 주세요." };
  const data: ComplexModel = { ...parsed.data, at: map.data.at };
  await db
    .insert(schema.complexModels)
    .values({ complexId: complex.id, data })
    .onConflictDoUpdate({ target: schema.complexModels.complexId, set: { data, updatedAt: new Date() } });
  revalidatePath("/complex", "layout");
  redirect("/complex/model?saved=1");
}

/** 고친 모양을 모두 지우고, 땅 크기에 맞춰 저절로 세운 집으로 돌아갑니다 */
export async function resetModel() {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db.delete(schema.complexModels).where(eq(schema.complexModels.complexId, complex.id));
  revalidatePath("/complex", "layout");
  redirect("/complex/model");
}

/** 모형 파일을 우리 배치도에 맞춰 돌려줍니다. 아직 저장하지 않아요 */
export async function readModelFile(text: string): Promise<{ ok: true; model: ComplexModel; matched: number } | { ok: false; message: string }> {
  const { complex } = await requireOfficer();
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(0, 3_000_000));
  } catch {
    return { ok: false, message: "모형 파일이 아니에요. 파일을 다시 골라 주세요." };
  }
  const file = modelFileSchema.safeParse(raw);
  if (!file.success) return { ok: false, message: "모형 파일을 읽지 못했어요. 파일이 바뀌었거나 다른 파일일 수 있어요." };
  const m = await loadModel(complex.id);
  if (!m) return { ok: false, message: "배치도를 먼저 만들어 주세요." };
  const fit = alignFile(file.data, m.map, m.units);
  return fit ? { ok: true, model: fit.model, matched: fit.matched } : { ok: false, message: "이 파일의 땅이 우리 배치도와 맞지 않아요. 다른 단지의 파일이거나 배치도의 번지가 다를 수 있어요." };
}
