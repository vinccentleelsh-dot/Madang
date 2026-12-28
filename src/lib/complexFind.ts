/** 주소가 어느 단지에 있는지 알아보는 순수 함수들. 브라우저와 서버가 함께 쓰므로 서버 전용 모듈을 import하지 마세요. */
import { fillRegion } from "@/lib/address";
import { jibunOf, pnuFromPostcode, shortRoad } from "@/lib/parcels";

/** 찾을 주소. bcode(법정동코드)와 jibun은 모르면 빈칸 */
export type Place = { address: string; sido: string; sigungu: string; village: string; bcode: string; jibun: string };

/** 견줄 단지. homes는 이 단지를 '우리 집 단지'로 적어 둔 집들의 동네(주소는 쓰지 않음) */
export type KnownComplex = {
  address: string;
  area: string;
  village: string;
  bcode: string;
  jibun: string;
  homes: { sido: string; sigungu: string; village: string }[];
  units: { jibun: string; road: string }[];
};

/** exact: 그 주소가 단지 안 · near: 같은 본번이나 같은 길이라 우리 단지일 수 있음 */
export type Match = "exact" | "near";

/** 주소 찾기(우편번호 서비스) 결과를 Place로 */
export function placeFromPostcode(d: Record<string, string | undefined>): Place {
  const pnu = pnuFromPostcode(d);
  const village = d.bname1 && d.bname2 ? `${d.bname1} ${d.bname2}` : d.bname2 || d.bname || d.bname1 || "";
  const r = fillRegion({ address: d.roadAddress || d.autoRoadAddress || d.jibunAddress || d.address || "", sido: d.sido ?? "", sigungu: d.sigungu ?? "", village });
  return { ...r, bcode: pnu ? pnu.slice(0, 10) : "", jibun: pnu ? jibunOf(pnu) : "" };
}

/** 직접 적은 주소. 지번을 적었으면 지번도 읽습니다 */
export function placeFromText(text: string): Place {
  const r = fillRegion({ address: text, sido: "", sigungu: "", village: "" });
  const jibun = shortRoad(text) ? "" : (/(?:산\s*)?\d+(?:-\d+)?(?=\s*(?:번지)?\s*$)/.exec(r.address)?.[0] ?? "");
  return { ...r, bcode: "", jibun };
}

const squeeze = (s: string) => s.replace(/\s|번지/g, "");
/** 경기도와 경기, 충청북도와 충북을 같게 */
const sidoKey = (s: string) => squeeze(s).replace(/^(충|전|경)[청라상](남|북)도$/, "$1$2").slice(0, 2);
/** 시·도와 시·군·구. 길 이름은 이 안에서 겹치지 않습니다 */
export const areaKey = (p: { sido: string; sigungu: string }) => {
  const sido = sidoKey(p.sido);
  return sido === "세종" ? sido : `${sido} ${squeeze(p.sigungu)}`;
};
/** complexes에 저장할 칸 */
export const placeColumns = (p: Place) => ({ address: p.address, area: areaKey(p), village: p.village || null, bcode: p.bcode || null, jibun: p.jibun || null });
/** 저장한 단지를 다시 Place로 */
export function placeOf(c: { address: string | null; area: string | null; village: string | null; bcode: string | null; jibun: string | null }): Place {
  const [sido = "", sigungu = ""] = (c.area ?? "").split(" ");
  return { address: c.address ?? "", sido, sigungu, village: c.village ?? "", bcode: c.bcode ?? "", jibun: c.jibun ?? "" };
}
const dongKey = (p: { sido: string; sigungu: string; village: string }) => `${areaKey(p)} ${p.village.trim().split(/\s+/).at(-1) ?? ""}`;
/** "어진동 499-15" → "499-15" */
const lotOf = (s: string) => /산?\d+(?:-\d+)?$/.exec(squeeze(s))?.[0] ?? "";
const mainLot = (s: string) => lotOf(s).split("-")[0];
/** "솔내길 6" → "솔내길". 큰 도로는 여러 마을을 지나가서 '길'만 봅니다 */
const laneOf = (road: string) => /^(\S*길)\d/.exec(squeeze(road))?.[1] ?? "";

export function matchComplex(p: Place, c: KnownComplex): Match | null {
  const sameDong = Boolean(p.bcode && p.bcode === c.bcode) || (Boolean(p.village) && [placeOf(c), ...c.homes].some((h) => h.village && dongKey(h) === dongKey(p)));
  const sameArea = [c.area, ...c.homes.map(areaKey)].includes(areaKey(p));

  const lots = [c.jibun, ...c.units.map((u) => u.jibun)].map(lotOf).filter(Boolean);
  const roads = [shortRoad(c.address), ...c.units.map((u) => u.road)].map(squeeze).filter(Boolean);
  const lot = lotOf(p.jibun);
  const road = squeeze(shortRoad(p.address));

  if (sameDong && lot && lots.includes(lot)) return "exact";
  if (sameArea && road && roads.includes(road)) return "exact";

  // 단지 한 곳의 땅은 보통 본번이 같습니다. 세대 하나만 있는 본번은 우연일 수 있어 빼요
  const main = mainLot(p.jibun);
  if (sameDong && main && (mainLot(c.jibun) === main || lots.filter((l) => mainLot(l) === main).length > 1)) return "near";
  const lane = laneOf(road);
  if (sameArea && lane && roads.some((r) => laneOf(r) === lane)) return "near";
  // 주소를 하나도 적지 않은 단지는 같은 동네면 물어봅니다
  if (sameDong && !lots.length && !roads.length) return "near";
  return null;
}
