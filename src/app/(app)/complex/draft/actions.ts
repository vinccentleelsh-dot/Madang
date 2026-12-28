"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireOfficer } from "@/lib/complex";
import { MAX_BLOCKS, RegisterError, lookupBuildings, type RegisterFailure } from "@/lib/buildingRegister";
import { placeColumns } from "@/lib/complexFind";
import { MAX_LOTS, blockOf, matchUnit, type Building } from "@/lib/parcels";

const REGISTER_MESSAGES: Record<RegisterFailure, string> = {
  off: "건축물대장 연결을 아직 켜지 않아서 집이 있는 땅을 표시하지 못했어요.",
  apply: "건축물대장 정보 신청이 아직 끝나지 않아서 집이 있는 땅을 표시하지 못했어요.",
  limit: "오늘 건축물대장을 볼 수 있는 횟수를 다 써서 집이 있는 땅을 표시하지 못했어요.",
  down: "건축물대장이 응답하지 않아서 집이 있는 땅을 표시하지 못했어요.",
};

export type BuildingReply = { ok: true; buildings: [string, Building][] } | { ok: false; message: string };

/** 고른 땅에 집이 있는지 건축물대장에서 찾습니다 */
export async function checkBuildings(input: string[]): Promise<BuildingReply> {
  await requireOfficer();
  const pnus = z.array(z.string().regex(/^\d{19}$/)).min(1).max(MAX_LOTS).parse(input);
  if (new Set(pnus.map(blockOf)).size > MAX_BLOCKS) return { ok: false, message: "본번이 다른 땅이 너무 많아서 집이 있는 땅을 표시하지 못했어요." };
  try {
    return { ok: true, buildings: [...(await lookupBuildings(pnus))] };
  } catch (e) {
    return { ok: false, message: REGISTER_MESSAGES[e instanceof RegisterError ? e.reason : "down"] };
  }
}

const coord = z.number().int().min(0).max(100_000);
const mapSchema = z.object({
  w: coord,
  h: coord,
  at: z.object({ lng: z.number().min(124).max(132), lat: z.number().min(33).max(39) }),
  // 처음 찾은 주소. 단지 주소가 비어 있을 때만 적어 둡니다
  place: z.object({ address: z.string().trim().min(1).max(120), sido: z.string().max(20), sigungu: z.string().min(1).max(30), village: z.string().max(40), bcode: z.string().regex(/^\d{10}$/), jibun: z.string().max(20) }).optional(),
  lots: z
    .array(
      z.object({
        kind: z.enum(["home", "empty", "common"]),
        lotNo: z.string().trim().max(10),
        jibun: z.string().trim().max(20),
        road: z.string().trim().max(40),
        name: z.string().trim().max(10),
        rings: z.array(z.array(coord).min(6).max(4000).refine((r) => r.length % 2 === 0)).min(1).max(20),
      }),
    )
    .min(1)
    .max(MAX_LOTS),
});

/** 초안 저장: 없는 세대는 넣고, 있는 세대는 비어 있던 지번·도로명만 채웁니다. 입주 여부와 별명은 건드리지 않아요. */
export async function saveDraft(input: z.input<typeof mapSchema>): Promise<{ error: string }> {
  const { complex } = await requireOfficer();
  const parsed = mapSchema.safeParse(input);
  if (!parsed.success) return { error: "저장하지 못했어요. 땅을 조금 덜 고르거나 번지를 짧게 고쳐 주세요." };
  const { w, h, at, lots, place } = parsed.data;
  const db = await getDb();
  const result = await db.transaction(async (tx) => {
    // 두 번 눌러도 세대가 겹쳐 들어가지 않게 단지 줄을 잡아 둡니다
    await tx.select({ id: schema.complexes.id }).from(schema.complexes).where(eq(schema.complexes.id, complex.id)).for("update");
    const units = await tx.select().from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complex.id));
    const used = new Set<string>();
    const added: (typeof schema.complexUnits.$inferInsert)[] = [];
    let filled = 0;
    const placed = [];
    for (const lot of lots) {
      let unitId: string | null = null;
      if (lot.kind !== "common") {
        const unit = matchUnit(lot, units);
        if (unit && !used.has(unit.id)) {
          unitId = unit.id;
          const fill = { ...(!unit.jibun && lot.jibun && { jibun: lot.jibun }), ...(!unit.road && lot.road && { road: lot.road }) };
          if (Object.keys(fill).length) {
            await tx.update(schema.complexUnits).set(fill).where(eq(schema.complexUnits.id, unit.id));
            filled++;
          }
        } else {
          unitId = crypto.randomUUID();
          added.push({ id: unitId, complexId: complex.id, lotNo: lot.lotNo, jibun: lot.jibun, road: lot.road, occupied: lot.kind === "home" });
        }
        used.add(unitId);
      }
      placed.push({ unitId, name: lot.kind === "common" ? lot.name : lot.lotNo, common: lot.kind === "common", rings: lot.rings });
    }
    if (added.length) await tx.insert(schema.complexUnits).values(added);
    const data = { w, h, at, lots: placed };
    await tx
      .insert(schema.complexMaps)
      .values({ complexId: complex.id, data })
      .onConflictDoUpdate({ target: schema.complexMaps.complexId, set: { data, updatedAt: new Date() } });
    // 단지 설정의 세대 수·필지 수는 비어 있을 때만
    const homes = lots.filter((l) => l.kind === "home").length;
    const all = lots.filter((l) => l.kind !== "common").length;
    const counts = { ...(!complex.households && homes && { households: homes }), ...(!complex.lots && all && { lots: all }), ...(!complex.bcode && place && placeColumns(place)) };
    if (Object.keys(counts).length) await tx.update(schema.complexes).set(counts).where(eq(schema.complexes.id, complex.id));
    return { added: added.length, filled };
  });
  revalidatePath("/complex", "layout");
  redirect(`/complex/units?added=${result.added}&filled=${result.filled}`);
}

/** 배치도 그림만 지웁니다. 세대 목록은 그대로 둬요. */
export async function deleteMap() {
  const { complex } = await requireOfficer();
  const db = await getDb();
  await db.delete(schema.complexMaps).where(eq(schema.complexMaps.complexId, complex.id));
  revalidatePath("/complex", "layout");
  redirect("/complex/units");
}
