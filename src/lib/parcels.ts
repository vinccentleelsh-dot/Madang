/**
 * 주소로 단지 배치도 초안 만들기: 필지(연속지적도)와 건축물대장 값을 다루는 순수 함수.
 * 브라우저와 서버가 함께 쓰므로 서버 전용 모듈을 import하지 마세요.
 *
 * PNU(필지 고유번호) 19자리 = 법정동코드 10 + 대지 1·산 2 + 본번 4 + 부번 4
 */

export type Ring = [number, number][];
/** 지도에서 받은 필지. rings는 경도·위도 */
export type Parcel = { pnu: string; jibun: string; jimok: string; dong: string; rings: Ring[] };
/** 필지 하나의 쓰임. home·empty는 세대 목록에 들어가고 common(길·공원·관리동)은 그림에만 남아요 */
export type LotKind = "home" | "empty" | "common";
export type Building = { road: string; home: boolean; purpose: string };
/** name은 길·공용 땅에 붙이는 이름 (관리동, 놀이터) */
export type DraftLot = { pnu: string; kind: LotKind; lotNo: string; jibun: string; road: string; name: string; note: string };

/** 그림의 0,0이 있는 경도·위도와, 그림 한 칸이 몇 분의 1미터인지 */
export type Anchor = { lng: number; lat: number; perMeter: number };

/** 저장하는 배치도. 좌표는 왼쪽 위를 0으로 둔 10cm 단위 정수. at은 배경 지도를 맞출 왼쪽 위의 위치 */
export type ComplexMap = { w: number; h: number; at?: { lng: number; lat: number }; lots: { unitId: string | null; name: string; common: boolean; rings: number[][] }[] };

export const MAX_LOTS = 300;

// ── 주소 → PNU ─────────────────────────────────────────────

/** 주소 찾기(우편번호 서비스) 결과에서 필지 고유번호를 만듭니다. 지번을 알 수 없으면 null */
export function pnuFromPostcode(d: Record<string, string | undefined>): string | null {
  const bcode = d.bcode ?? "";
  if (!/^\d{10}$/.test(bcode)) return null;
  const m = /(산\s*)?(\d{1,4})(?:-(\d{1,4}))?(?:번지)?\s*$/.exec((d.jibunAddress || d.autoJibunAddress || "").replace(/\(.*?\)/g, "").trim());
  if (m) return bcode + (m[1] ? "2" : "1") + m[2].padStart(4, "0") + (m[3] ?? "").padStart(4, "0");
  // 건물관리번호 = 법정동코드 10 + 대지 0·산 1 + 본번 4 + 부번 4 + 일련번호
  const b = /^(\d{10})([01])(\d{8})/.exec(d.buildingCode ?? "");
  return b ? b[1] + (b[2] === "1" ? "2" : "1") + b[3] : null;
}

/** 법정동코드 + "120-15"나 "산 12-3" → 필지 고유번호. 모양이 다르면 null */
export function pnuOf(bcode: string, jibun: string): string | null {
  const m = /^(산\s*)?(\d{1,4})(?:-(\d{1,4}))?$/.exec(jibun.trim());
  return /^\d{10}$/.test(bcode) && m ? bcode + (m[1] ? "2" : "1") + m[2].padStart(4, "0") + (m[3] ?? "").padStart(4, "0") : null;
}

/** 2611010100 1 0120 0015 → "120-15", 산이면 "산 12-3" */
export function jibunOf(pnu: string): string {
  const bon = Number(pnu.slice(11, 15));
  const bu = Number(pnu.slice(15, 19));
  return `${pnu[10] === "2" ? "산 " : ""}${bon}${bu ? `-${bu}` : ""}`;
}

/** 본번까지 같은 땅끼리 묶는 값 */
export const blockOf = (pnu: string) => pnu.slice(0, 15);

// ── 연속지적도 응답 ─────────────────────────────────────────

type Feature = { properties?: Record<string, unknown> | null; geometry?: { type?: string; coordinates?: unknown } | null };

export function readParcels(features: unknown): Parcel[] {
  if (!Array.isArray(features)) return [];
  const out = new Map<string, Parcel>();
  for (const f of features as Feature[]) {
    const pnu = String(f?.properties?.pnu ?? "");
    const g = f?.geometry;
    if (!/^\d{19}$/.test(pnu) || !g) continue;
    const polys = (g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : []) as Ring[][];
    const rings = polys
      .flat()
      .map((r) => r.map(([x, y]): [number, number] => [Number(x), Number(y)]))
      .filter((r) => r.length >= 4 && r.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
    if (!rings.length) continue;
    const old = out.get(pnu);
    if (old) {
      old.rings.push(...rings);
      continue;
    }
    // jibun은 '120-15대'나 '808 대'처럼 끝에 지목 글자가 붙어 옵니다
    const jimok = /[가-힣]$/.exec(String(f.properties?.jibun ?? "").trim())?.[0] ?? "";
    const dong = String(f.properties?.addr ?? "").trim().split(/\s+/).filter((w) => /[동리가읍면]$/.test(w)).pop() ?? "";
    out.set(pnu, { pnu, jibun: jibunOf(pnu), jimok, dong, rings });
  }
  return [...out.values()];
}

// ── 그리기 ────────────────────────────────────────────────

export type Box = { x: number; y: number; w: number; h: number };

// 경도·위도 1도의 길이(m). 단지 크기에서는 오차가 무시할 만해요
const LAT_M = 110_950;
const lngM = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);

/** 경도·위도를 origin을 0으로 둔 미터로 (y는 아래로) */
export function toMeters(rings: Ring[], [lng0, lat0]: [number, number]): Ring[] {
  return rings.map((r) => r.map(([lng, lat]) => [(lng - lng0) * lngM(lat0), (lat0 - lat) * LAT_M]));
}

/** toMeters의 반대: origin에서 오른쪽 x, 아래로 y미터인 곳의 경도·위도 */
export const fromMeters = (x: number, y: number, [lng0, lat0]: [number, number]): { lng: number; lat: number } => ({ lng: lng0 + x / lngM(lat0), lat: lat0 - y / LAT_M });

export const MAX_ZOOM = 19;
export type Tile = { z: number; row: number; col: number; x: number; y: number; w: number; h: number };

/** 보이는 네모를 덮는 웹 메르카토르 타일과, 그림에서 놓일 자리. 화면이 세로로 길어도 비지 않게 넉넉히 덮어요 */
export function tilesFor(box: Box, at: Anchor, maxZoom: number): Tile[] {
  const half = Math.max(box.w, box.h) * 0.8;
  const meters = (half * 2) / at.perMeter;
  const world = 40_075_017 * Math.cos((at.lat * Math.PI) / 180);
  // 타일 한 장이 덮는 네모의 1/4 안팎이 되게 (화면에서 200px 안팎)
  const z = Math.max(6, Math.min(maxZoom, Math.round(Math.log2((world * 4.5) / meters))));
  const n = 2 ** z;
  const corner = (dx: number, dy: number) => fromMeters((box.x + box.w / 2 + dx * half) / at.perMeter, (box.y + box.h / 2 + dy * half) / at.perMeter, [at.lng, at.lat]);
  const colOf = (lng: number) => ((lng + 180) / 360) * n;
  const rowOf = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const latOf = (row: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / n))) * 180) / Math.PI;
  const [a, b] = [corner(-1, -1), corner(1, 1)];
  const xOf = (col: number) => ((col / n) * 360 - 180 - at.lng) * lngM(at.lat) * at.perMeter;
  const yOf = (row: number) => (at.lat - latOf(row)) * LAT_M * at.perMeter;
  const out: Tile[] = [];
  for (let row = Math.floor(rowOf(a.lat)); row <= Math.floor(rowOf(b.lat)); row++)
    for (let col = Math.floor(colOf(a.lng)); col <= Math.floor(colOf(b.lng)); col++) out.push({ z, row, col, x: xOf(col), y: yOf(row), w: xOf(col + 1) - xOf(col), h: yOf(row + 1) - yOf(row) });
  return out;
}

export function boxOf(rings: Ring[]): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rings)
    for (const [x, y] of r) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export const pad = (b: Box, m: number): Box => ({ x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 });

export const pathOf = (rings: Ring[]) => rings.map((r) => `M${r.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join("L")}Z`).join("");

const areaOf = (r: Ring) => Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0) / 2);

/** 번지 글자를 놓을 자리와 크기: 가장 큰 덩어리를 가로로 훑어 제일 넓은 곳의 가운데 */
export function labelAt(rings: Ring[], text: string): { x: number; y: number; size: number } {
  const ring = rings.reduce((a, b) => (areaOf(b) > areaOf(a) ? b : a));
  const box = boxOf([ring]);
  let best = { x: box.x + box.w / 2, y: box.y + box.h / 2, w: 0, score: -1 };
  for (let i = 1; i < 12; i++) {
    const y = box.y + (box.h * i) / 12;
    const xs = ring
      .flatMap(([x1, y1], j) => {
        const [x2, y2] = ring[(j + 1) % ring.length];
        return y1 > y !== y2 > y ? [x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)] : [];
      })
      .sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const w = xs[k + 1] - xs[k];
      const score = w * (1 - Math.abs(i - 6) / 12); // 비슷하게 넓으면 가운데 쪽
      if (score > best.score) best = { x: (xs[k] + xs[k + 1]) / 2, y, w, score };
    }
  }
  const em = [...text].reduce((n, c) => n + (/[가-힣]/.test(c) ? 1 : 0.62), 0); // 한글은 숫자보다 넓어요
  const fit = (best.w || box.w) / Math.max(1.6, em);
  return { x: best.x, y: best.y, size: Math.min(fit * 0.8, box.h * 0.45) };
}

/** 저장할 배치도로: 고른 땅만, 왼쪽 위를 0으로 둔 10cm 단위. rings는 origin에서 잰 미터 */
export function packMap(lots: { name: string; common: boolean; rings: Ring[] }[], origin: [number, number]): { w: number; h: number; at: { lng: number; lat: number }; lots: { name: string; common: boolean; rings: number[][] }[] } {
  const b = boxOf(lots.flatMap((l) => l.rings));
  const n = (v: number) => Math.round(v * 10);
  return {
    w: Math.max(1, n(b.w)),
    h: Math.max(1, n(b.h)),
    at: fromMeters(b.x, b.y, origin),
    lots: lots.map((l) => ({ name: l.name, common: l.common, rings: l.rings.map((r) => r.flatMap(([x, y]) => [n(x - b.x), n(y - b.y)])) })),
  };
}

export const unpackRings = (rings: number[][]): Ring[] => rings.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]));

// ── 처음에 골라 둘 땅 ───────────────────────────────────────

/** 내 집과 본번이 같고 12m 안으로 이어진 땅들. 단지는 큰 땅 하나를 나눠 본번이 같은 경우가 많아요 */
export function guessComplex(start: string, lots: { pnu: string; box: Box }[]): string[] {
  const same = lots.filter((l) => blockOf(l.pnu) === blockOf(start));
  const found = new Set(same.some((l) => l.pnu === start) ? [start] : []);
  const gap = (a: Box, b: Box) => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h);
  const queue = same.filter((l) => found.has(l.pnu));
  for (let cur = queue.pop(); cur && found.size < MAX_LOTS; cur = queue.pop())
    for (const l of same)
      if (!found.has(l.pnu) && gap(cur.box, l.box) <= 12) {
        found.add(l.pnu);
        queue.push(l);
      }
  return [...found];
}

// ── 건축물대장 표제부 ────────────────────────────────────────

/** "경기도 양평군 양서면 솔내길 6 (양수리)" → "솔내길 6" */
export function shortRoad(address: string): string {
  const t = address.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
  return /(\S*(?:로|길)(?: ?\d+번?길)?) (?:지하 ?)?(\d+(?:-\d+)?)(?: |$)/.exec(t)?.slice(1, 3).join(" ") ?? "";
}

/** 표제부 줄들을 필지별로 모읍니다. 한 땅에 여러 동이면 집이 있는 쪽을 앞세워요 */
export function readBuildings(items: Record<string, unknown>[]): Map<string, Building> {
  const out = new Map<string, Building>();
  const s = (v: unknown) => (v == null ? "" : String(v).trim());
  for (const r of items) {
    const san = s(r.platGbCd);
    if (san !== "0" && san !== "1") continue; // 2는 블록 번호라 지번이 아님
    const pnu = s(r.sigunguCd).padStart(5, "0") + s(r.bjdongCd).padStart(5, "0") + (san === "1" ? "2" : "1") + s(r.bun).padStart(4, "0") + s(r.ji).padStart(4, "0");
    if (!/^\d{19}$/.test(pnu)) continue;
    const purpose = s(r.mainPurpsCdNm);
    const next: Building = { road: shortRoad(s(r.newPlatPlc)), home: /주택/.test(purpose) || /^0[12]000$/.test(s(r.mainPurpsCd)), purpose };
    const old = out.get(pnu);
    if (!old) out.set(pnu, next);
    else out.set(pnu, { road: old.road || next.road, home: old.home || next.home, purpose: old.home || !next.home ? old.purpose || next.purpose : next.purpose });
  }
  return out;
}

// ── 초안 ─────────────────────────────────────────────────

// 도로, 공원, 하천(천), 구거, 유지, 제방, 수도용지, 철도용지
const COMMON_JIMOK = /[도공천구유제수철]/;

export type Naming = "bubun" | "jibun";

/** 본번이 모두 같으면 단지에서는 보통 뒷번호(120-15 → 15번지)로 불러요 */
export const defaultNaming = (pnus: string[]): Naming => (pnus.length > 1 && new Set(pnus.map(blockOf)).size === 1 ? "bubun" : "jibun");

export function lotName(pnu: string, naming: Naming): string {
  const bu = Number(pnu.slice(15, 19));
  return naming === "bubun" && bu ? String(bu) : jibunOf(pnu).replace(" ", "");
}

/** buildings가 null이면 건축물대장을 못 읽은 것: 지목만 보고 나눕니다 */
export function makeDraft(parcels: Parcel[], buildings: Map<string, Building> | null, naming: Naming): DraftLot[] {
  const seen = new Map<string, number>();
  for (const p of parcels) seen.set(p.jibun, (seen.get(p.jibun) ?? 0) + 1);
  return parcels
    .map((p): DraftLot => {
      const b = buildings?.get(p.pnu);
      const kind: LotKind = b?.home ? "home" : b || COMMON_JIMOK.test(p.jimok) ? "common" : "empty";
      return {
        pnu: p.pnu,
        kind,
        lotNo: lotName(p.pnu, naming),
        // 두 동네에 걸친 단지라 지번이 겹치면 동네 이름을 붙여요
        jibun: seen.get(p.jibun)! > 1 && p.dong ? `${p.dong} ${p.jibun}` : p.jibun,
        road: b?.road ?? "",
        name: "",
        note: b && !b.home ? b.purpose : "",
      };
    })
    .sort((a, b) => a.pnu.localeCompare(b.pnu));
}

// ── 이미 있는 세대와 맞추기 ─────────────────────────────────

type UnitKey = { lotNo: string; jibun: string };
const squeeze = (s: string) => s.replace(/\s|번지/g, "");
const tail = (s: string) => /산?\d+(?:-\d+)?$/.exec(squeeze(s))?.[0] ?? squeeze(s);

/** 지번이 같은 세대. 세대에 지번이 비어 있으면 번지로 찾아요. 둘 이상이면 정하지 않습니다 */
export function matchUnit<T extends UnitKey>(lot: UnitKey, units: T[]): T | null {
  const exact = units.filter((u) => u.jibun && squeeze(u.jibun) === squeeze(lot.jibun));
  if (exact.length === 1) return exact[0];
  const byTail = units.filter((u) => u.jibun && tail(u.jibun) === tail(lot.jibun) && (!/[가-힣]{2}/.test(u.jibun) || !/[가-힣]{2}/.test(lot.jibun)));
  if (byTail.length) return byTail.length === 1 ? byTail[0] : null;
  const byNo = units.filter((u) => !u.jibun && u.lotNo && squeeze(u.lotNo) === squeeze(lot.lotNo));
  return byNo.length === 1 ? byNo[0] : null;
}
