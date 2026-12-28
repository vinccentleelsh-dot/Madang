import "server-only";
import { and, eq, inArray, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { areaKey, matchComplex, type Match, type Place } from "@/lib/complexFind";

/**
 * 그 주소에 있는 단지. 정확히 맞는 단지가 있으면 그것만, 없으면 가까운 단지를 최대 3곳.
 * 부르는 쪽은 회원이 아닌 사람에게 단지 이름 말고는 보여 주지 마세요.
 */
export async function complexesAt(place: Place, status: "open" | "requested" = "open"): Promise<{ id: string; name: string; match: Match }[]> {
  const db = await getDb();
  const { complexes, homes, complexUnits } = schema;
  const area = areaKey(place);
  // 같은 시·군·구의 집만 추린 뒤 견줍니다. 시·도 이름은 적는 법이 여럿이라 areaKey로 다시 확인합니다.
  const near = await db
    .selectDistinct({ code: homes.complexCode, sido: homes.sido, sigungu: homes.sigungu, village: homes.village })
    .from(homes)
    .innerJoin(complexes, eq(complexes.code, homes.complexCode))
    .where(eq(complexes.status, status));
  const inArea = near.filter((h) => areaKey(h) === area);
  const codes = [...new Set(inArea.map((h) => h.code!))];
  const list = await db
    .select({ id: complexes.id, code: complexes.code, name: complexes.name, address: complexes.address, area: complexes.area, village: complexes.village, bcode: complexes.bcode, jibun: complexes.jibun })
    .from(complexes)
    .where(and(eq(complexes.status, status), or(eq(complexes.area, area), codes.length ? inArray(complexes.code, codes) : undefined)));
  if (!list.length) return [];
  const units = await db
    .select({ complexId: complexUnits.complexId, jibun: complexUnits.jibun, road: complexUnits.road })
    .from(complexUnits)
    .where(inArray(complexUnits.complexId, list.map((c) => c.id)));
  const found = list.flatMap((c) => {
    const match = matchComplex(place, {
      address: c.address ?? "",
      area: c.area ?? "",
      village: c.village ?? "",
      bcode: c.bcode ?? "",
      jibun: c.jibun ?? "",
      homes: inArea.filter((h) => h.code === c.code),
      units: units.filter((u) => u.complexId === c.id),
    });
    return match ? [{ id: c.id, name: c.name, match }] : [];
  });
  const exact = found.filter((f) => f.match === "exact");
  return exact.length ? exact : found.slice(0, 3);
}
