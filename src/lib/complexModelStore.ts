import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { EMPTY_MODEL, followMap } from "@/lib/complexModel";

/** 단지의 배치도와 세대, 저장한 모형. 배치도가 없으면 모형도 그릴 수 없어 null */
export async function loadModel(complexId: string) {
  const db = await getDb();
  const [[map], units, [saved]] = await Promise.all([
    db.select({ data: schema.complexMaps.data }).from(schema.complexMaps).where(eq(schema.complexMaps.complexId, complexId)).limit(1),
    db.select({ id: schema.complexUnits.id, lotNo: schema.complexUnits.lotNo, occupied: schema.complexUnits.occupied, road: schema.complexUnits.road }).from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complexId)),
    db.select({ data: schema.complexModels.data }).from(schema.complexModels).where(eq(schema.complexModels.complexId, complexId)).limit(1),
  ]);
  if (!map) return null;
  return { map: map.data, units, model: saved ? followMap(saved.data, map.data) : EMPTY_MODEL, saved: Boolean(saved) };
}
