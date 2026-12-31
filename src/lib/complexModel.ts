/**
 * 단지 3D 모형: 배치도 위에 세우는 집, 땅 높이, 놀이터 같은 것의 모양을 다루는 순수 함수.
 * 브라우저와 서버가 함께 쓰므로 서버 전용 모듈을 import하지 마세요.
 *
 * 좌표는 배치도의 왼쪽 위를 0으로 둔 미터이고 y는 남쪽으로 커져요. (배치도는 10cm 단위라 10으로 나눠 맞춰요)
 * 집이 어느 땅의 것인지는 따로 적지 않고 놓인 자리로 찾아요. 배치도를 다시 만들어도 집이 그대로 남게요.
 */
import { boxOf, fromMeters, labelAt, toMeters, unpackRings, type ComplexMap, type Ring } from "./parcels";

export type Point = [number, number];
/** 네모난 동. x·y는 가운데, l은 용마루 방향 길이, w는 폭, a는 방향(도, 동쪽이 0이고 시계 방향) */
export type Wing = { k: "g" | "f" | "d"; x: number; y: number; l: number; w: number; a: number; f: number; c: number; s?: "L" | "R" | "S" };
/** 네모가 아닌 동. 꼭짓점을 그대로 적어요 */
export type Poly = { k: "p"; pts: Point[]; f: number; c: number };
/** 삼각형으로 그대로 적은 모양. p는 x, 높이, y를 이어 적은 꼭짓점이고 i는 그 번호. m: 유리·지붕·태양광·비치는 난간, s: 매끈하게, n: 그림자 없음 */
export type Mesh = { c: string; m?: "g" | "r" | "p" | "t"; s?: 1; n?: 1; p: number[]; i: number[] };
/** 도면으로 만든 집. pts는 위에서 본 테두리, mesh의 높이는 땅에서부터 */
export type Solid = { k: "m"; pts: Point[]; f: number; c: number; mesh: Mesh[] };
export type Part = Wing | Poly | Solid;
export const isWing = (p: Part): p is Wing => p.k === "g" || p.k === "f" || p.k === "d";
export type House = Part[];
export type Thing = { k: "play" | "court"; pts: Point[] } | { k: "road"; rings: Point[][] } | { k: "stairs"; a: Point; b: Point };
/** 땅의 높낮이를 바둑판으로 적은 것. 왼쪽 위(x, y)부터 step 미터 간격 */
export type Terrain = { x: number; y: number; step: number; cols: number; h: number[] };
export type ComplexModel = {
  v: 1;
  /** 0,0의 경도·위도. 배치도를 다시 만들어 시작점이 바뀌면 이만큼 옮겨요 */
  at?: { lng: number; lat: number };
  houses: House[];
  /** 땅 안의 한 점과 그 땅의 높이(m) */
  levels: [number, number, number][];
  /** 입주했지만 집을 세우지 않을 땅 안의 한 점 */
  bare: Point[];
  things: Thing[];
  terrain?: Terrain;
  /** 땅과 길, 옹벽을 그대로 적은 것. 있으면 바닥을 저절로 만들지 않아요 */
  land?: Mesh[];
  /** 나무: x, y, 크기, 종류(0 숲, 1 길가, 2 마당) */
  woods?: ([number, number, number] | [number, number, number, number])[];
};

export const EMPTY_MODEL: ComplexModel = { v: 1, houses: [], levels: [], bare: [], things: [] };

export const ROOFS = [
  { value: "g", label: "뾰족지붕" },
  { value: "f", label: "평지붕" },
  { value: "d", label: "옥상 테라스" },
] as const;

/** 지붕 색. 번호로 저장하니 순서를 바꾸지 마세요 */
export const COLORS = [
  { label: "짙은 회색", hex: "#4a5054" },
  { label: "회색", hex: "#7d8a90" },
  { label: "밝은 회색", hex: "#aeb9bd" },
  { label: "흰색", hex: "#eceae3" },
  { label: "나무색", hex: "#d9c7a2" },
  { label: "초록", hex: "#6f9a5b" },
  { label: "벽돌색", hex: "#a5583f" },
  { label: "푸른 회색", hex: "#8aa0ad" },
] as const;

export const FLOOR_M = 3.1;
export const MAX_PARTS = 12;

const r2 = (n: number) => Math.round(n * 100) / 100;
const rad = (deg: number) => (deg * Math.PI) / 180;

// ── 도형 ──────────────────────────────────────────────────

export function inRing(ring: Ring, [x, y]: Point): boolean {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}
/** 구멍이 있거나 여러 조각인 땅도 짝수·홀수로 셉니다 */
export const inLot = (rings: Ring[], p: Point) => rings.filter((r) => inRing(r, p)).length % 2 === 1;

export function distToRing(ring: Ring, [x, y]: Point): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 1) % ring.length];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
}

const ringArea = (r: Ring) => Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0) / 2);
export const largest = (rings: Ring[]) => rings.reduce((a, b) => (ringArea(b) > ringArea(a) ? b : a));

/** 위에서 본 동의 테두리. 네모는 [뒤왼쪽, 앞왼쪽, 앞오른쪽, 뒤오른쪽] 순서로, 0→1이 용마루 방향 */
export function outline(p: Part): Point[] {
  if (!isWing(p)) return p.pts;
  const [ux, uy] = [Math.cos(rad(p.a)), Math.sin(rad(p.a))];
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => [p.x + (ux * s * p.l) / 2 - (uy * t * p.w) / 2, p.y + (uy * s * p.l) / 2 + (ux * t * p.w) / 2]);
}

export function centerOf(house: House): Point {
  const b = boxOf(house.map(outline));
  return [b.x + b.w / 2, b.y + b.h / 2];
}

const moveMesh = (m: Mesh, go: (p: Point) => Point): Mesh => {
  const p = [...m.p];
  for (let i = 0; i < p.length; i += 3) [p[i], p[i + 2]] = go([p[i], p[i + 2]]);
  return { ...m, p };
};
const movePlain = (p: Poly | Solid, go: (p: Point) => Point): Part => (p.k === "m" ? { ...p, pts: p.pts.map(go), mesh: p.mesh.map((m) => moveMesh(m, go)) } : { ...p, pts: p.pts.map(go) });

/** 점 하나를 옮기고, 가운데(c)를 축으로 돌리고, 키우는 일을 집 전체에 */
export function transform(house: House, o: { dx?: number; dy?: number; turn?: number; scale?: number; about?: Point }): House {
  const { dx = 0, dy = 0, turn = 0, scale = 1 } = o;
  const [cx, cy] = o.about ?? centerOf(house);
  const [cos, sin] = [Math.cos(rad(turn)), Math.sin(rad(turn))];
  const go = ([x, y]: Point): Point => [r2(cx + ((x - cx) * cos - (y - cy) * sin) * scale + dx), r2(cy + ((x - cx) * sin + (y - cy) * cos) * scale + dy)];
  return house.map((p): Part => {
    if (!isWing(p)) return movePlain(p, go);
    const [x, y] = go([p.x, p.y]);
    return { ...p, x, y, l: r2(p.l * scale), w: r2(p.w * scale), a: r2((((p.a + turn) % 360) + 360) % 360) };
  });
}

// ── 집 모양 고르기 ──────────────────────────────────────────

export const SHAPES = [
  { value: "one", label: "ㅡ자" },
  { value: "ell", label: "ㄱ자" },
  { value: "cup", label: "ㄷ자" },
  { value: "two", label: "두 동" },
] as const;
export type Shape = (typeof SHAPES)[number]["value"];

const wing = (x: number, y: number, l: number, w: number, a: number, f: number, k: Wing["k"] = "g"): Wing => ({ k, x, y, l, w, a, f, c: f > 1 ? 0 : 1 });
// 남쪽(y가 큰 쪽)을 마당으로 비워 둔 모양. 380㎡ 땅에 알맞은 크기예요
const TEMPLATES: Record<Shape, House> = {
  one: [wing(0, 0, 14, 6.5, 0, 2)],
  ell: [wing(0, -3, 14, 5.6, 0, 2), wing(4.2, 2.8, 6, 5.6, 90, 1)],
  cup: [wing(0, -4.6, 14, 5.4, 0, 2), wing(-4.6, 1.6, 7, 4.8, 90, 1), wing(4.6, 1.6, 7, 4.8, 90, 1)],
  two: [wing(-1, -4.2, 12, 5.4, 0, 2), wing(1.5, 4, 8, 5, 0, 1)],
};

/** 땅의 긴 변과 나란하게, 땅 안에 들어가는 크기로 집을 놓습니다. 너무 좁으면 null */
export function fitHouse(rings: Ring[], shape: Shape): House | null {
  const ring = largest(rings);
  const area = ringArea(ring);
  if (area < 60) return null;
  let [long, dir] = [0, 0];
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    const d = Math.hypot(bx - ax, by - ay);
    if (d > long) [long, dir] = [d, (Math.atan2(by - ay, bx - ax) * 180) / Math.PI];
  });
  const turn = dir - 90 * Math.round(dir / 90); // -45~45도: 큰 동은 북쪽, 마당은 남쪽
  const mid = labelAt([ring], "0");
  const box = boxOf([ring]);
  const base = TEMPLATES[shape];
  let scale = Math.min(1.25, Math.sqrt(area / 380));
  for (let i = 0; i < 18; i++, scale *= 0.92) {
    if (scale < 0.4) return null;
    for (const up of [0.08, 0.04, 0, -0.05]) {
      const h = transform(base, { turn, scale, dx: mid.x, dy: mid.y - box.h * up, about: [0, 0] });
      const corners = h.flatMap(outline);
      if (corners.every((c) => inRing(ring, c) && distToRing(ring, c) > 0.9)) return h;
    }
  }
  return null;
}

// ── 배치도와 합치기 ─────────────────────────────────────────

export type ModelLot = {
  i: number;
  unitId: string | null;
  name: string;
  common: boolean;
  rings: Ring[]; // 미터
  mid: Point; // 땅 안의 한 점
  h: number;
  m2: number;
  house: House | null;
  /** 직접 세운 집이 아니라 땅 크기에 맞춰 저절로 세운 집 */
  auto: boolean;
};

const AUTO_COLORS = [0, 1, 0, 2, 7];
/** 이름이 건물인 공용 땅에는 집을 세워 둬요 */
const HALL = /관리|회관|경비|사무/;

export function lotsOf(map: ComplexMap, units: { id: string; lotNo: string; occupied: boolean }[], model: ComplexModel): ModelLot[] {
  const byId = new Map(units.map((u) => [u.id, u]));
  const lots = map.lots.map((l, i): ModelLot => {
    const rings = unpackRings(l.rings).map((r) => {
      const m = r.map(([x, y]): Point => [x / 10, y / 10]);
      const [a, b] = [m[0], m[m.length - 1]];
      return m.length > 3 && a[0] === b[0] && a[1] === b[1] ? m.slice(0, -1) : m;
    });
    const at = labelAt(rings, "0");
    const unit = l.unitId ? byId.get(l.unitId) : undefined;
    return { i, unitId: unit?.id ?? null, name: unit ? unit.lotNo || l.name : l.name, common: l.common, rings, mid: [at.x, at.y], h: 0, m2: Math.round(ringArea(largest(rings))), house: null, auto: false };
  });
  const at = (p: Point) => lotAt(lots, p);
  for (const [x, y, h] of model.levels) {
    const l = at([x, y]);
    if (l) l.h = h;
  }
  for (const h of model.houses) {
    const l = ownerOf(lots, h);
    if (l) l.house = [...(l.house ?? []), ...h];
  }
  const bare = new Set(model.bare.map(at));
  for (const l of lots) {
    if (l.house || bare.has(l)) continue;
    const unit = l.unitId ? byId.get(l.unitId) : undefined;
    if (unit ? !unit.occupied : !HALL.test(l.name)) continue;
    const pick = Math.round(l.mid[0] * 7 + l.mid[1] * 13);
    const kind = SHAPES[(pick * 7) % 5 % SHAPES.length].value;
    l.house = (unit ? fitHouse(l.rings, kind) : null) ?? fitHouse(l.rings, "one");
    // 모양이 다 같으면 어느 집인지 알아보기 어려워서 자리마다 다르게 해요. 배치도가 같으면 늘 같은 모양이에요
    if (l.house) l.house = l.house.map((p) => ({ ...p, c: AUTO_COLORS[pick % AUTO_COLORS.length] }));
    l.auto = Boolean(l.house);
  }
  return lots;
}

const lotAt = (lots: ModelLot[], p: Point) => lots.find((l) => inLot(l.rings, p));
/** 집이 놓인 땅. 가운데가 걸친 땅이 먼저고, 없으면 모서리가 닿은 땅 */
export const ownerOf = (lots: ModelLot[], h: House) => lotAt(lots, centerOf(h)) ?? lots.find((l) => h.some((p) => outline(p).some((q) => inLot(l.rings, q))));

/** 땅 하나의 집이나 높이를 바꿉니다. house: null은 집 없음, "auto"는 저절로 세운 집으로 되돌리기 */
export function editLot(model: ComplexModel, lots: ModelLot[], i: number, change: { house?: House | null | "auto"; h?: number }): ComplexModel {
  const lot = lots[i];
  const other = (p: Point) => lotAt(lots, p) !== lot;
  const next = { ...model };
  if (change.h !== undefined) next.levels = [...model.levels.filter(([x, y]) => other([x, y])), [r2(lot.mid[0]), r2(lot.mid[1]), change.h]];
  if (change.house !== undefined) {
    next.houses = model.houses.filter((h) => ownerOf(lots, h) !== lot);
    next.bare = model.bare.filter(other);
    if (change.house === null) next.bare.push([r2(lot.mid[0]), r2(lot.mid[1])]);
    else if (change.house !== "auto") next.houses.push(change.house);
  }
  return next;
}

/** 그 자리의 땅 높이. 바둑판이 있으면 그 값, 없으면 가까운 땅들의 높이를 섞어요 */
export function groundAt(lots: ModelLot[], terrain: Terrain | undefined, [x, y]: Point): number {
  if (terrain) {
    const rows = terrain.h.length / terrain.cols;
    const cx = Math.max(0, Math.min(terrain.cols - 1.001, (x - terrain.x) / terrain.step));
    const cy = Math.max(0, Math.min(rows - 1.001, (y - terrain.y) / terrain.step));
    const [i, j] = [Math.floor(cx), Math.floor(cy)];
    const [u, v] = [cx - i, cy - j];
    const g = (a: number, b: number) => terrain.h[Math.min(rows - 1, b) * terrain.cols + Math.min(terrain.cols - 1, a)];
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  }
  let [n, d] = [0, 0];
  for (const l of lots) {
    if (l.common) continue;
    const w = 1 / (distToRing(largest(l.rings), [x, y]) + 0.6) ** 3;
    n += w * l.h;
    d += w;
  }
  return d ? n / d : 0;
}

/** 배치도를 다시 만들어 시작점이 달라졌으면 모형을 그만큼 옮깁니다 */
export function followMap(model: ComplexModel, map: ComplexMap): ComplexModel {
  if (!model.at || !map.at) return model;
  const [p] = toMeters([[[model.at.lng, model.at.lat]]], [map.at.lng, map.at.lat])[0];
  if (Math.hypot(...p) < 0.05) return model;
  return { ...move(model, (q) => [r2(q[0] + p[0]), r2(q[1] + p[1])], 0), at: map.at };
}

function move(m: ComplexModel, go: (p: Point) => Point, turn: number): ComplexModel {
  const [tx, ty] = m.terrain ? go([m.terrain.x, m.terrain.y]) : [0, 0];
  return {
    ...m,
    houses: m.houses.map((h) => h.map((p): Part => {
      if (!isWing(p)) return movePlain(p, go);
      const [x, y] = go([p.x, p.y]);
      return { ...p, x, y, a: r2((((p.a + turn) % 360) + 360) % 360) };
    })),
    levels: m.levels.map(([x, y, h]) => [...go([x, y]), h]),
    bare: m.bare.map(go),
    things: m.things.map((t): Thing => (t.k === "stairs" ? { ...t, a: go(t.a), b: go(t.b) } : t.k === "road" ? { ...t, rings: t.rings.map((r) => r.map(go)) } : { ...t, pts: t.pts.map(go) })),
    ...(m.terrain && { terrain: { ...m.terrain, x: tx, y: ty } }),
    ...(m.land && { land: m.land.map((x) => moveMesh(x, go)) }),
    ...(m.woods && { woods: m.woods.map(([x, y, s, k = 0]) => [...go([x, y]), s, k] as [number, number, number, number]) }),
  };
}

// ── 모형 파일 ──────────────────────────────────────────────

/** 다른 곳에서 만든 모형. lots의 번지와 자리로 우리 배치도에 맞춰 넣어요 */
export type ModelFile = Omit<ComplexModel, "at"> & { lots: { name: string; mid: Point }[] };

/** 고른 파일이 모형 파일일 수 없으면 까닭을 알려 줍니다. 서버로 보내기 전에 봐요 */
export function wrongModelFile(file: { name: string; size: number }): string | null {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase();
  if (ext !== "json") return `이름이 .json으로 끝나는 모형 파일만 올릴 수 있어요.${ext ? ` 고른 파일은 .${ext} 파일이에요.` : ""}`;
  return file.size > 3_000_000 ? "파일이 너무 커요. 모형 파일이 맞는지 봐 주세요." : null;
}

/** 번지가 같은 땅끼리 겹치도록 옮기고 돌립니다. 맞는 땅이 적거나 어긋나면 null */
export function alignFile(file: ModelFile, map: ComplexMap, units: { id: string; lotNo: string; occupied: boolean }[]) {
  const plain = (s: string) => s.replace(/\s|번지/g, "");
  // 한쪽은 '7', 다른 쪽은 '120-7'로 적었을 수 있어요
  return alignBy(plain, file, map, units) ?? alignBy((s) => plain(s).replace(/^\d+-/, ""), file, map, units);
}
function alignBy(key: (s: string) => string, file: ModelFile, map: ComplexMap, units: { id: string; lotNo: string; occupied: boolean }[]): { model: ComplexModel; matched: number; off: number } | null {
  const mine = new Map<string, Point[]>();
  for (const l of lotsOf(map, units, EMPTY_MODEL)) if (l.name) mine.set(key(l.name), [...(mine.get(key(l.name)) ?? []), l.mid]);
  let pairs = file.lots.flatMap((l) => {
    const to = mine.get(key(l.name));
    return to?.length === 1 ? [{ from: l.mid, to: to[0] }] : [];
  });
  if (pairs.length < 3) return null;
  const solve = () => {
    const n = pairs.length;
    const avg = (f: (p: (typeof pairs)[number]) => number) => pairs.reduce((s, p) => s + f(p), 0) / n;
    const [fx, fy, tx, ty] = [avg((p) => p.from[0]), avg((p) => p.from[1]), avg((p) => p.to[0]), avg((p) => p.to[1])];
    let [c, s] = [0, 0];
    for (const { from, to } of pairs) {
      const [a, b, u, v] = [from[0] - fx, from[1] - fy, to[0] - tx, to[1] - ty];
      c += a * u + b * v;
      s += a * v - b * u;
    }
    const t = Math.atan2(s, c);
    const go = ([x, y]: Point): Point => [r2(tx + (x - fx) * Math.cos(t) - (y - fy) * Math.sin(t)), r2(ty + (x - fx) * Math.sin(t) + (y - fy) * Math.cos(t))];
    return { t, go, err: pairs.map((p) => Math.hypot(go(p.from)[0] - p.to[0], go(p.from)[1] - p.to[1])) };
  };
  // 번지를 잘못 적은 땅 몇 곳이 전체를 끌고 가지 않게, 크게 어긋난 짝은 빼고 한 번 더 맞춰요
  let fit = solve();
  const mid = [...fit.err].sort((a, b) => a - b)[Math.floor(fit.err.length / 2)];
  const kept = pairs.filter((_, i) => fit.err[i] <= Math.max(3, mid * 2.5));
  if (kept.length >= 3 && kept.length < pairs.length) {
    pairs = kept;
    fit = solve();
  }
  const off = Math.max(...fit.err);
  if (off > 8 || Math.abs(fit.t) > 0.2) return null;
  const { v, houses, levels, bare, things, terrain, land, woods } = file;
  return { model: { ...move({ v, houses, levels, bare, things, terrain, land, woods }, fit.go, (fit.t * 180) / Math.PI), ...(map.at && { at: map.at }) }, matched: pairs.length, off: r2(off) };
}

// ── 해 ───────────────────────────────────────────────────

/** 그날 그 시각(한국 시각, 소수)의 해. east·north·up은 길이가 1인 방향 */
export function sunAt(month: number, day: number, hour: number, at: { lng: number; lat: number }): { up: number; east: number; north: number } {
  const n = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][month - 1] + day;
  const b = (2 * Math.PI * (n - 1 + (hour - 12) / 24)) / 365;
  const { sin, cos } = Math;
  // 균시차(분)와 적위: NOAA 식
  const eot = 229.18 * (0.000075 + 0.001868 * cos(b) - 0.032077 * sin(b) - 0.014615 * cos(2 * b) - 0.040849 * sin(2 * b));
  const dec = 0.006918 - 0.399912 * cos(b) + 0.070257 * sin(b) - 0.006758 * cos(2 * b) + 0.000907 * sin(2 * b) - 0.002697 * cos(3 * b) + 0.00148 * sin(3 * b);
  const lat = rad(at.lat);
  const t = rad((hour * 60 + eot + 4 * (at.lng - 135)) / 4 - 180);
  return { up: sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(t), east: -cos(dec) * sin(t), north: sin(dec) * cos(lat) - cos(dec) * sin(lat) * cos(t) };
}

/** 배치도 가운데의 경도·위도. 위치를 모르는 옛 배치도는 우리나라 가운데로 */
export const placeOf = (map: ComplexMap) => (map.at ? fromMeters(map.w / 20, map.h / 20, [map.at.lng, map.at.lat]) : { lng: 127.5, lat: 36.5 });
