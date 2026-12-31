// 우리 집 그림: 방·벽·문·창을 담는 모양과, 그것을 그릴 때 쓰는 계산 (DB·React 없음)
//
// 길이는 모두 mm, x는 오른쪽, y는 아래쪽. 높이는 그 층의 방바닥이 0이에요.
// 벽은 두 가지 방식이 있어요.
//   - 보통: 방만 그리면 방의 테두리에서 벽을 만들어요. 방 테두리는 벽의 중심선이에요.
//   - walls가 있는 층: 도면을 보고 벽을 하나하나 적은 층. 그대로 그리고, 방은 벽 안쪽 모양이에요.
import { z } from "zod";

export type Pt = [number, number];

export const MATERIALS = [
  { value: "wood", label: "마루" },
  { value: "tile", label: "타일" },
  { value: "stone", label: "석재" },
  { value: "concrete", label: "콘크리트" },
  { value: "deck", label: "데크" },
  { value: "grass", label: "잔디" },
] as const;
const MATERIAL = z.enum(["wood", "tile", "stone", "concrete", "deck", "grass"]);
export type Material = z.infer<typeof MATERIAL>;

export const OPENINGS = [
  { value: "door", label: "여닫이문" },
  { value: "slide", label: "미닫이문" },
  { value: "win", label: "창문" },
  { value: "gap", label: "트인 곳" },
] as const;

const ITEM = z.enum(["cab", "island", "counter", "sink", "cook", "dish", "basin", "toilet", "tub", "wash", "fridge", "bed", "sofa", "table", "stairs", "car"]);
export type ItemKind = z.infer<typeof ITEM>;

const num = z.number().min(-500_000).max(500_000);
const size = z.number().min(10).max(100_000);
const pt = z.tuple([num, num]);
const id = z.string().min(1).max(40);

const RoomShape = z.object({
  id,
  name: z.string().max(20),
  floor: MATERIAL,
  poly: z.array(pt).min(3).max(60),
  /** 이 방에 이어 둔 제품 기록의 공간 이름. 없으면 방 이름으로 찾아요 */
  places: z.array(z.string().max(60)).max(30).optional(),
  /** 마당·데크처럼 벽과 지붕이 없는 자리 */
  out: z.boolean().optional(),
  /** 바닥이 뚫린 계단 자리: 입체에서 바닥을 깔지 않아요 */
  open: z.boolean().optional(),
  at: pt.optional(),
});
const OpeningShape = z.object({
  id,
  kind: z.enum(["door", "slide", "win", "gap"]),
  at: pt,
  w: size,
  /** 바닥에서 창턱까지, 바닥에서 위 끝까지 */
  sill: z.number().min(-2000).max(10_000),
  top: z.number().min(0).max(10_000),
  /** 여닫이문이 열리는 쪽 네 가지 */
  flip: z.number().int().min(0).max(3).optional(),
  /** 벽이 없는 자리에 있는 문의 방향(도) */
  dir: z.number().min(-360).max(360).optional(),
  glass: z.boolean().optional(),
});
const ItemShape = z.object({
  id,
  kind: ITEM,
  at: pt,
  w: size,
  d: size,
  h: z.number().min(0).max(10_000),
  rot: z.number().min(-360).max(360),
  /** 칸 수 (수납장 문, 계단 단) */
  n: z.number().int().min(1).max(60).optional(),
  /** 계단: 첫 단이 시작하는 높이와 한 단의 높이 */
  z: z.number().min(-10_000).max(10_000).optional(),
  rise: z.number().min(-400).max(400).optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
const WallShape = z.object({ a: pt, b: pt, t: z.number().min(10).max(3000), top: z.number().min(0).max(20_000).optional(), glass: z.boolean().optional() });
const TraceShape = z.object({ x: num, y: num, /** 그림 한 점이 몇 mm인지 */ k: z.number().min(0.01).max(1000), rot: z.number().min(-360).max(360), w: z.number().min(1).max(20_000), h: z.number().min(1).max(20_000), alpha: z.number().min(0).max(1) });
const FloorShape = z.object({
  id,
  name: z.string().max(20),
  under: z.boolean().optional(),
  /** 바닥에서 천장까지, 이 층 바닥의 두께 */
  h: z.number().min(1500).max(20_000),
  slab: z.number().min(0).max(3000),
  z: num.optional(),
  rooms: z.array(RoomShape).max(120),
  openings: z.array(OpeningShape).max(300),
  items: z.array(ItemShape).max(300),
  walls: z.array(WallShape).max(400).optional(),
  trace: TraceShape.optional(),
});
const ON = z.array(z.string().max(40)).max(12);
const RoofShape = z.object({ /** 용마루와 나란한 변이 0→1 */ rect: z.tuple([pt, pt, pt, pt]), eave: num, ridge: num, on: ON });
const SolidShape = z.object({ poly: z.array(pt).min(3).max(200), holes: z.array(z.array(pt).min(3).max(200)).max(20).optional(), z0: num, z1: num, m: z.string().max(12), side: z.string().max(12).optional(), on: ON });
/** 정원: 식물 기록장의 '위치'마다 땅의 자리 하나, 그 자리에 심은 식물의 점. 손대지 않은 것은 적지 않고 그때그때 알아서 놓아요 (gardenPlan.ts) */
const GardenShape = z.object({
  zones: z.array(z.object({ name: z.string().max(60), poly: z.array(pt).length(4), /** 위층에 있는 자리. 없으면 땅 */ floor: z.string().max(40).optional() })).max(60),
  plants: z.array(z.object({ /** 기록장의 식물 */ id: z.string().max(60), /** 점을 놓을 때의 위치. 기록장에서 위치를 바꾸면 새로 놓아요 */ loc: z.string().max(60), at: z.array(pt).max(60), s: z.number().min(0.3).max(3).optional() })).max(300),
});
const PlanShape = z.object({
  v: z.literal(1),
  floors: z.array(FloorShape).min(1).max(8),
  roof: z.enum(["gable", "flat"]),
  /** 직접 적은 지붕과 바깥 구조물 (도면을 보고 만든 그림에만) */
  roofs: z.array(RoofShape).max(20).optional(),
  solids: z.array(SolidShape).max(1500).optional(),
  ground: z.array(pt).min(3).max(100).optional(),
  garden: GardenShape.optional(),
});

export type Room = z.infer<typeof RoomShape>;
export type Opening = z.infer<typeof OpeningShape>;
export type Item = z.infer<typeof ItemShape>;
export type PlanWall = z.infer<typeof WallShape>;
export type Trace = z.infer<typeof TraceShape>;
export type Floor = z.infer<typeof FloorShape>;
export type Roof = z.infer<typeof RoofShape>;
export type Solid = z.infer<typeof SolidShape>;
export type GardenPlan = z.infer<typeof GardenShape>;
export type HousePlan = z.infer<typeof PlanShape>;

/** 저장해 둔 것이나 파일에서 읽은 것. 모양이 다르면 null */
export function readPlan(data: unknown): HousePlan | null {
  const r = PlanShape.safeParse(data);
  if (!r.success) return null;
  const ids = r.data.floors.map((f) => f.id);
  return new Set(ids).size === ids.length ? r.data : null;
}

const FILE_KIND = "madang-house-plan";
/** 그림 파일. 밑에 깐 도면은 넣지 않아요. */
export function planToFile(plan: HousePlan) {
  return JSON.stringify({ kind: FILE_KIND, plan: { ...plan, floors: plan.floors.map((f) => ({ ...f, trace: undefined })) } });
}
export function planFromFile(text: string): HousePlan | null {
  try {
    const o = JSON.parse(text);
    if (o?.kind !== FILE_KIND) return null;
    const p = readPlan(o.plan);
    return p && { ...p, floors: p.floors.map((f) => ({ ...f, trace: undefined })) };
  } catch {
    return null;
  }
}

/** 잠그기 전 그림의 최대 크기(글자 수)와, 밑에 까는 도면 사진의 최대 크기 */
export const MAX_PLAN = 1_500_000;
export const MAX_TRACE = 2_500_000;

export const newId = () => Math.random().toString(36).slice(2, 10);
export const isEmpty = (p: HousePlan) => p.floors.every((f) => !f.rooms.length);

// ── 셈 ─────────────────────────────────────────────────

export const areaOf = (p: Pt[]) => Math.abs(signedArea(p)) / 1e6;
export const signedArea = (p: Pt[]) => p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - y * p[(i + 1) % p.length][0], 0) / 2;
export const areaText = (m2: number) => `${m2.toFixed(1)}㎡ · ${(m2 / 3.3058).toFixed(1)}평`;
export const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function bounds(list: Pt[]) {
  const xs = list.map((p) => p[0]), ys = list.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export function inside([x, y]: Pt, poly: Pt[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** 점에서 선분까지의 거리와, 시작점에서 떨어진 길이 */
export function toSegment(p: Pt, a: Pt, b: Pt) {
  const l = dist(a, b) || 1;
  const u: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const s = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
  const t = Math.max(0, Math.min(l, s));
  return { s, l, u, d: Math.hypot(p[0] - a[0] - u[0] * t, p[1] - a[1] - u[1] * t) };
}

/** 이름을 적기 좋은 자리: 벽에서 가장 먼 안쪽 점 */
export function labelAt(poly: Pt[]): Pt {
  const { x0, y0, x1, y1 } = bounds(poly);
  let best: Pt = [(x0 + x1) / 2, (y0 + y1) / 2], far = -1;
  const mid = best;
  for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) {
    const p: Pt = [x0 + ((x1 - x0) * i) / 14, y0 + ((y1 - y0) * j) / 14];
    if (!inside(p, poly)) continue;
    // 거의 비슷하면 가운데에 가까운 쪽
    const d = Math.min(...poly.map((a, k) => toSegment(p, a, poly[(k + 1) % poly.length]).d)) - dist(p, mid) * 0.05;
    if (d > far) [best, far] = [p, d];
  }
  return best;
}

/** 사각형 물건의 네 모서리 (뒤 왼쪽부터 시계 방향). 뒤는 돌리기 전의 위쪽이에요. */
export function itemRect({ at, w, d, rot }: Pick<Item, "at" | "w" | "d" | "rot">, m = 0): Pt[] {
  return ([[-w / 2 + m, -d / 2 + m], [w / 2 - m, -d / 2 + m], [w / 2 - m, d / 2 - m], [-w / 2 + m, d / 2 - m]] as Pt[]).map((p) => place(p, at, rot));
}
/** 물건 안의 자리(가운데가 0,0)를 그림의 자리로 */
export function place([x, y]: Pt, at: Pt, rot: number): Pt {
  const r = (rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [at[0] + x * c - y * s, at[1] + x * s + y * c];
}

// ── 벽 ─────────────────────────────────────────────────

export const OUTER = 250;
export const INNER = 120;

/** pa·pb: 모서리가 맞물리게 양 끝을 더 늘이는 길이 */
export type WallLine = PlanWall & { pa: number; pb: number; outer?: boolean };
export type Hole = { o: Opening; s0: number; s1: number };
export type CutWall = WallLine & { len: number; u: Pt; n: Pt; holes: Hole[]; gone: boolean };
export type Joint = { at: Pt; r: number };

const NEAR = 15;

/** 방 테두리가 겹치는 곳은 안쪽 벽 하나, 혼자인 곳은 바깥벽으로 */
export function deriveWalls(rooms: Room[]): { walls: WallLine[]; joints: Joint[] } {
  type Group = { u: Pt; n: Pt; off: number; spans: [number, number][] };
  const groups: Group[] = [];
  for (const r of rooms) {
    if (r.out) continue;
    r.poly.forEach((p, i) => {
      const q = r.poly[(i + 1) % r.poly.length], l = dist(p, q);
      if (l < NEAR) return;
      let u: Pt = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      if (u[0] < -1e-6 || (Math.abs(u[0]) <= 1e-6 && u[1] < 0)) u = [-u[0], -u[1]];
      // 이미 있는 줄과 거의 같은 자리면 그 줄에 붙여요
      let g = groups.find((x) => Math.abs(x.u[0] * u[1] - x.u[1] * u[0]) < 0.005 && [p, q].every((c) => Math.abs(c[0] * x.n[0] + c[1] * x.n[1] - x.off) < NEAR));
      if (!g) groups.push((g = { u, n: [-u[1], u[0]], off: -p[0] * u[1] + p[1] * u[0], spans: [] }));
      const s = [p, q].map((c) => c[0] * g.u[0] + c[1] * g.u[1]).sort((a, b) => a - b);
      g.spans.push([s[0], s[1]]);
    });
  }
  const walls: WallLine[] = [];
  for (const g of groups) {
    const cuts: number[] = [];
    for (const c of g.spans.flat().sort((a, b) => a - b)) if (!cuts.length || c - cuts[cuts.length - 1] > NEAR) cuts.push(c);
    let run: { s0: number; s1: number; outer: boolean } | null = null;
    const flush = () => {
      if (!run) return;
      const at = (s: number): Pt => [g.u[0] * s + g.n[0] * g.off, g.u[1] * s + g.n[1] * g.off];
      walls.push({ a: at(run.s0), b: at(run.s1), t: run.outer ? OUTER : INNER, outer: run.outer, pa: 0, pb: 0 });
      run = null;
    };
    for (let i = 0; i < cuts.length - 1; i++) {
      const m = (cuts[i] + cuts[i + 1]) / 2, n = g.spans.filter(([a, b]) => a < m && m < b).length;
      if (!n) flush();
      else if (run && (run as { outer: boolean }).outer === (n === 1)) (run as { s1: number }).s1 = cuts[i + 1];
      else {
        flush();
        run = { s0: cuts[i], s1: cuts[i + 1], outer: n === 1 };
      }
    }
    flush();
  }
  // 모서리: 직각으로 만나면 상대 벽의 반만큼 늘이고, 비스듬하면 둥근 기둥으로 메워요
  const joints: Joint[] = [];
  for (const w of walls) for (const end of ["a", "b"] as const) {
    const { u } = toSegment(w[end], w.a, w.b);
    for (const o of walls) {
      if (o === w) continue;
      const hit = toSegment(w[end], o.a, o.b);
      if (hit.d > NEAR) continue;
      const cos = Math.abs(u[0] * hit.u[0] + u[1] * hit.u[1]);
      if (cos > 0.999) continue;
      if (cos < 0.02) w[end === "a" ? "pa" : "pb"] = Math.max(w[end === "a" ? "pa" : "pb"], o.t / 2);
      else joints.push({ at: w[end], r: Math.min(w.t, o.t) / 2 });
    }
  }
  return { walls, joints };
}

/** 벽마다 문과 창이 뚫리는 자리. free는 벽이 없는 곳에 둔 문이에요. */
export function cutWalls(floor: Floor): { walls: CutWall[]; joints: Joint[]; free: Opening[] } {
  const { walls, joints } = floor.walls ? { walls: floor.walls.map((w): WallLine => ({ ...w, pa: 0, pb: 0 })), joints: [] } : deriveWalls(floor.rooms);
  const cut = walls.map((w): CutWall => {
    const { l, u } = toSegment(w.a, w.a, w.b);
    return { ...w, len: l, u, n: [-u[1], u[0]], holes: [], gone: false };
  });
  const free: Opening[] = [];
  for (const o of floor.openings) {
    const w = o.dir === undefined ? wallNear(cut, o.at) : null;
    if (!w) {
      if (o.dir !== undefined) free.push(o);
      continue;
    }
    const { s } = toSegment(o.at, w.a, w.b);
    const s0 = Math.max(0, s - o.w / 2), s1 = Math.min(w.len, s + o.w / 2);
    if (s1 - s0 > 50) w.holes.push({ o, s0, s1 });
  }
  for (const w of cut) {
    w.holes.sort((a, b) => a.s0 - b.s0);
    let end = 0;
    w.holes = w.holes.filter((h) => {
      h.s0 = Math.max(h.s0, end);
      if (h.s1 - h.s0 < 50) return false;
      end = h.s1;
      return true;
    });
    w.gone = w.holes.some((h) => h.o.kind === "gap" && h.s1 - h.s0 > w.len - w.t - 60);
  }
  return { walls: cut, joints, free };
}

/** 가장 가까운 벽. 벽 두께의 절반보다 조금 더 떨어진 것까지 */
export function wallNear<T extends WallLine>(walls: T[], p: Pt, slack = 60): T | null {
  let best: T | null = null, d = Infinity;
  for (const w of walls) {
    if (w.glass) continue;
    const hit = toSegment(p, w.a, w.b).d;
    if (hit <= w.t / 2 + slack && hit < d) [best, d] = [w, hit];
  }
  return best;
}

/** 벽의 일부를 네모로. i0·i1은 두께 방향 (-0.5 ~ 0.5) */
export function wallQuad(w: CutWall, s0: number, s1: number, i0 = -0.5, i1 = 0.5): Pt[] {
  const p = (s: number, i: number): Pt => [w.a[0] + w.u[0] * s + w.n[0] * w.t * i, w.a[1] + w.u[1] * s + w.n[1] * w.t * i];
  return [p(s0, i0), p(s1, i0), p(s1, i1), p(s0, i1)];
}

/** 문이 열린 모습: 경첩, 닫힌 끝, 열린 끝 */
export function doorSwing(a: Pt, b: Pt, flip = 0): { hinge: Pt; closed: Pt; open: Pt } {
  const [hinge, closed] = flip & 1 ? [b, a] : [a, b];
  const side = (flip & 2 ? -1 : 1) * (flip & 1 ? -1 : 1);
  return { hinge, closed, open: [hinge[0] - (closed[1] - hinge[1]) * side, hinge[1] + (closed[0] - hinge[0]) * side] };
}
/** 벽 없이 둔 문의 양 끝 */
export const freeEnds = (o: Opening): [Pt, Pt] => [place([-o.w / 2, 0], o.at, o.dir ?? 0), place([o.w / 2, 0], o.at, o.dir ?? 0)];

// ── 층 쌓기와 지붕 ─────────────────────────────────────

export type Level = { floor: Floor; z: number; bottom: number; top: number };
/** 1층 바닥이 0. 지하는 그 아래로, 위층은 그 위로 쌓아요. */
export function stack(plan: HousePlan): Level[] {
  const f = plan.floors, first = Math.max(0, f.findIndex((x) => !x.under));
  const z = f.map((x) => x.z ?? 0);
  for (let i = first + 1; i < f.length; i++) z[i] = f[i].z ?? z[i - 1] + f[i - 1].h + f[i].slab;
  for (let i = first - 1; i >= 0; i--) z[i] = f[i].z ?? z[i + 1] - f[i + 1].slab - f[i].h;
  return f.map((floor, i) => ({ floor, z: z[i], bottom: z[i] - floor.slab, top: z[i] + floor.h }));
}

/** 방들을 덮는 네모 몇 개 (박공지붕 한 채씩). ㄱ자 집은 두 채가 서로 물려요. */
export function roofRects(rooms: Room[]): [Pt, Pt, Pt, Pt][] {
  const out: [Pt, Pt, Pt, Pt][] = [];
  const left = rooms.filter((r) => !r.out);
  while (left.length) {
    // 비스듬한 채는 따로: 첫 방의 가장 긴 변과 같은 방향인 방끼리 묶어요
    const deg = facing(left[0].poly);
    const same = left.filter((r) => Math.abs(((facing(r.poly) - deg + 135) % 90) - 45) < 2);
    for (const r of same) left.splice(left.indexOf(r), 1);
    const polys = same.map((r) => r.poly.map((p) => place(p, [0, 0], -deg)));
    const line = (k: 0 | 1) => {
      const c: number[] = [];
      for (const v of polys.flat().map((p) => p[k]).sort((a, b) => a - b)) if (!c.length || v - c[c.length - 1] > 100) c.push(v);
      return c;
    };
    const xs = line(0), ys = line(1), nx = xs.length - 1, ny = ys.length - 1;
    if (nx > 60 || ny > 60 || nx < 1 || ny < 1) continue;
    const on = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => polys.some((p) => inside([(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2], p))));
    const cell = (i: number, j: number) => (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
    const done = on.map((c) => c.map(() => false));
    const total = on.reduce((s, c, i) => s + c.reduce((q, v, j) => q + (v ? cell(i, j) : 0), 0), 0);
    for (let k = 0, covered = 0; k < 6 && covered < total * 0.985; k++) {
      let best = { gain: 0, area: 0, r: [0, 0, 0, 0] };
      for (let i0 = 0; i0 < nx; i0++) for (let j0 = 0; j0 < ny; j0++) {
        let jMax = ny, gain = 0;
        const col = Array(ny).fill(0) as number[];
        for (let i1 = i0; i1 < nx && on[i1][j0]; i1++) {
          let j = j0;
          while (j < jMax && on[i1][j]) j++;
          jMax = j;
          gain = 0;
          for (let y = j0; y < jMax; y++) gain += col[y] += done[i1][y] ? 0 : cell(i1, y);
          const area = (xs[i1 + 1] - xs[i0]) * (ys[jMax] - ys[j0]);
          if (gain > best.gain + 1 || (gain > best.gain - 1 && area > best.area)) best = { gain, area, r: [i0, i1 + 1, j0, jMax] };
        }
      }
      if (!best.gain) break;
      const [i0, i1, j0, j1] = best.r;
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) done[i][j] = true;
      covered += best.gain;
      const e = OUTER / 2, x0 = xs[i0] - e, x1 = xs[i1] + e, y0 = ys[j0] - e, y1 = ys[j1] + e;
      const c: Pt[] = x1 - x0 >= y1 - y0 ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : [[x1, y0], [x1, y1], [x0, y1], [x0, y0]];
      out.push(c.map((p) => place(p, [0, 0], deg)) as [Pt, Pt, Pt, Pt]);
    }
  }
  return out;
}
/** 가장 긴 변의 방향 (0~90도) */
export function facing(poly: Pt[]) {
  let best = 0, deg = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], l = dist(p, q);
    if (l > best + 1) [best, deg] = [l, (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI];
  });
  const d = ((deg % 90) + 90) % 90;
  return d > 89.9 ? 0 : d;
}

const PITCH = 0.5; // 지붕 물매: 반 너비 1에 높이 0.5
export function roofsOf(plan: HousePlan): Roof[] {
  if (plan.roofs) return plan.roofs;
  if (plan.roof !== "gable") return [];
  const top = [...stack(plan)].reverse().find((l) => l.floor.rooms.some((r) => !r.out));
  return top ? roofRects(top.floor.rooms).map((rect) => ({ rect, eave: top.top, ridge: top.top + (dist(rect[1], rect[2]) / 2) * PITCH, on: ["all"] })) : [];
}

// ── 방과 제품 기록 잇기 ─────────────────────────────────

const plain = (s: string) => s.normalize("NFC").replace(/[\s·,/()\-_]/g, "").toLowerCase();
/** 이 방의 제품을 찾을 공간 이름들. 직접 이어 둔 것이 없으면 '안방', '2층 안방'처럼 이름이 같은 것 */
export function placesOf(room: Room, floorName: string, all: string[]): string[] {
  if (room.places) return room.places;
  const names = [plain(room.name), plain(floorName + room.name)];
  return room.name ? all.filter((p) => names.includes(plain(p))) : [];
}
