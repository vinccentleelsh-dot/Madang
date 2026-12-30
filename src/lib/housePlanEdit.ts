// 우리 집 그림을 고치는 일: 방 넣기, 끌어 옮기기, 벽 밀기, 문·창·가구 놓기 (React 없음)
// 모두 새 층을 돌려줘요. 끄는 동안에는 끌기 시작한 때의 층에서 매번 다시 셈해요.
import { INNER, OUTER, areaOf, bounds, cutWalls, dist, facing, inside, itemRect, newId, place, toSegment, wallNear, type Floor, type HousePlan, type Item, type ItemKind, type Material, type Opening, type Pt, type Room, type Trace, type WallLine } from "./housePlan";

type Preset = { name: string; floor: Material; w: number; d: number; out?: boolean };
export const ROOM_PRESETS: Preset[] = [
  { name: "거실", floor: "wood", w: 4500, d: 4200 },
  { name: "주방", floor: "wood", w: 3600, d: 3000 },
  { name: "안방", floor: "wood", w: 4200, d: 3600 },
  { name: "방", floor: "wood", w: 3300, d: 3000 },
  { name: "욕실", floor: "tile", w: 2400, d: 1800 },
  { name: "현관", floor: "stone", w: 1800, d: 1500 },
  { name: "복도", floor: "wood", w: 3600, d: 1200 },
  { name: "계단", floor: "wood", w: 1200, d: 3600 },
  { name: "드레스룸", floor: "wood", w: 2400, d: 2100 },
  { name: "다용도실", floor: "tile", w: 2400, d: 1800 },
  { name: "서재", floor: "wood", w: 3000, d: 2700 },
  { name: "창고", floor: "concrete", w: 1800, d: 1800 },
  { name: "주차장", floor: "concrete", w: 5500, d: 6000 },
  { name: "마당", floor: "grass", w: 8000, d: 5000, out: true },
  { name: "데크", floor: "deck", w: 4000, d: 2400, out: true },
];

export const ITEM_PRESETS: { kind: ItemKind; label: string; w: number; d: number; h: number; n?: number }[] = [
  { kind: "stairs", label: "계단", w: 1000, d: 3500, h: 0 },
  { kind: "cab", label: "붙박이장", w: 1800, d: 600, h: 2200, n: 2 },
  { kind: "counter", label: "싱크대", w: 2400, d: 600, h: 850 },
  { kind: "sink", label: "개수대", w: 700, d: 450, h: 860 },
  { kind: "cook", label: "인덕션", w: 600, d: 500, h: 860 },
  { kind: "island", label: "아일랜드", w: 1800, d: 900, h: 900 },
  { kind: "fridge", label: "냉장고", w: 900, d: 750, h: 1800 },
  { kind: "wash", label: "세탁기", w: 650, d: 700, h: 900 },
  { kind: "toilet", label: "변기", w: 400, d: 700, h: 420 },
  { kind: "basin", label: "세면대", w: 600, d: 480, h: 800 },
  { kind: "tub", label: "욕조", w: 1600, d: 750, h: 560 },
  { kind: "bed", label: "침대", w: 1600, d: 2050, h: 450 },
  { kind: "sofa", label: "소파", w: 2200, d: 900, h: 420 },
  { kind: "table", label: "식탁·책상", w: 1600, d: 850, h: 740 },
  { kind: "car", label: "자동차", w: 1850, d: 4700, h: 1500 },
];
export const itemLabel = (k: ItemKind) => ITEM_PRESETS.find((p) => p.kind === k)?.label ?? "가구";

const OPENING_SIZE: Record<Opening["kind"], { w: number; sill: number; top: number }> = {
  door: { w: 900, sill: 0, top: 2100 },
  slide: { w: 1600, sill: 0, top: 2100 },
  win: { w: 1800, sill: 900, top: 2100 },
  gap: { w: 1800, sill: 0, top: 2400 },
};

export const newFloor = (name: string, under = false): Floor => ({ id: newId(), name, ...(under && { under }), h: 2400, slab: 300, rooms: [], openings: [], items: [] });
export const newPlan = (): HousePlan => ({ v: 1, floors: [newFloor("1층")], roof: "gable" });

/** 위층이나 지하를 더해요 */
export function addFloor(plan: HousePlan, under: boolean): { plan: HousePlan; id: string } {
  const n = plan.floors.filter((f) => Boolean(f.under) === under).length + 1;
  const f = newFloor(under ? (n > 1 ? `지하 ${n}층` : "지하") : `${n}층`, under);
  return { plan: { ...plan, floors: under ? [f, ...plan.floors] : [...plan.floors, f] }, id: f.id };
}

const GRID = 10;
const grid = (v: number) => Math.round(v / GRID) * GRID;
const add = (p: Pt, dx: number, dy: number): Pt => [p[0] + dx, p[1] + dy];
const tidy = (poly: Pt[]) => poly.map((p): Pt => [Math.round(p[0]), Math.round(p[1])]);
export const rect = (x: number, y: number, w: number, d: number): Pt[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];

/** 네모난 방이면 그 가로·세로 (돌아가 있어도) */
export function rectSize(poly: Pt[]): { w: number; d: number } | null {
  if (poly.length !== 4) return null;
  const s = poly.map((p, i) => dist(p, poly[(i + 1) % 4]));
  const right = Math.abs((poly[1][0] - poly[0][0]) * (poly[2][0] - poly[1][0]) + (poly[1][1] - poly[0][1]) * (poly[2][1] - poly[1][1])) < 0.02 * s[0] * s[1];
  return right && Math.abs(s[0] - s[2]) < 30 && Math.abs(s[1] - s[3]) < 30 ? { w: Math.round(s[0]), d: Math.round(s[1]) } : null;
}

// ── 방 ─────────────────────────────────────────────────

const overlaps = (a: Pt[], b: Pt[]) => {
  const p = bounds(a), q = bounds(b), e = 20;
  return p.x0 < q.x1 - e && q.x0 < p.x1 - e && p.y0 < q.y1 - e && q.y0 < p.y1 - e;
};

/** 고른 방(없으면 마지막 방) 옆의 빈자리에 붙여 넣어요 */
export function freeSpot(floor: Floor, w: number, d: number, nearId?: string | null, center: Pt = [0, 0]): Pt[] {
  const near = floor.rooms.find((r) => r.id === nearId) ?? floor.rooms[floor.rooms.length - 1];
  if (!near) return rect(grid(center[0] - w / 2), grid(center[1] - d / 2), w, d);
  const order = [near, ...floor.rooms.filter((r) => r !== near).reverse()];
  for (const r of order) {
    const b = bounds(r.poly);
    for (const p of [rect(b.x1, b.y0, w, d), rect(b.x0, b.y1, w, d), rect(b.x0 - w, b.y0, w, d), rect(b.x0, b.y0 - d, w, d)]) {
      if (!floor.rooms.some((o) => overlaps(p, o.poly))) return p;
    }
  }
  const all = bounds(floor.rooms.flatMap((r) => r.poly));
  return rect(all.x1, all.y0, w, d);
}

export function addRoom(floor: Floor, preset: Preset, poly: Pt[]): { floor: Floor; id: string } {
  const same = floor.rooms.filter((r) => r.name === preset.name || new RegExp(`^${preset.name} \\d+$`).test(r.name)).length;
  const room: Room = { id: newId(), name: same ? `${preset.name} ${same + 1}` : preset.name, floor: preset.floor, poly, ...(preset.out && { out: true }) };
  return { floor: { ...floor, rooms: preset.out ? [room, ...floor.rooms] : [...floor.rooms, room] }, id: room.id };
}

/** 이 방의 테두리에 있는 문과 창. 다른 방과 함께 쓰는 벽의 것은 두고 가요 */
function ownOpenings(floor: Floor, room: Room, edges = room.poly.map((_, i) => i)) {
  const on = (r: Room, p: Pt, list = r.poly.map((_, i) => i)) => list.some((i) => toSegment(p, r.poly[i], r.poly[(i + 1) % r.poly.length]).d < 40);
  return new Set(floor.openings.filter((o) => on(room, o.at, edges) && !floor.rooms.some((r) => r !== room && !r.out && on(r, o.at))).map((o) => o.id));
}

export function moveRoom(floor: Floor, id: string, dx: number, dy: number): Floor {
  const room = floor.rooms.find((r) => r.id === id);
  if (!room) return floor;
  const mine = ownOpenings(floor, room);
  return {
    ...floor,
    rooms: floor.rooms.map((r) => (r === room ? { ...r, poly: tidy(r.poly.map((p) => add(p, dx, dy))), at: r.at && add(r.at, dx, dy) } : r)),
    openings: floor.openings.map((o) => (mine.has(o.id) ? { ...o, at: add(o.at, dx, dy) } : o)),
    items: floor.items.map((x) => (inside(x.at, room.poly) ? { ...x, at: add(x.at, dx, dy) } : x)),
  };
}

export function turnRoom(floor: Floor, id: string, deg: number): Floor {
  const room = floor.rooms.find((r) => r.id === id);
  if (!room) return floor;
  const b = bounds(room.poly), c: Pt = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const spin = (p: Pt) => place([p[0] - c[0], p[1] - c[1]], c, deg);
  const mine = ownOpenings(floor, room);
  return {
    ...floor,
    rooms: floor.rooms.map((r) => (r === room ? { ...r, poly: tidy(r.poly.map(spin)), at: undefined } : r)),
    openings: floor.openings.map((o) => (mine.has(o.id) ? { ...o, at: spin(o.at) } : o)),
    items: floor.items.map((x) => (inside(x.at, room.poly) ? { ...x, at: spin(x.at), rot: (x.rot + deg) % 360 } : x)),
  };
}

const lineHit = (p: Pt, u: Pt, q: Pt, v: Pt): Pt | null => {
  const c = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(c) < 0.05) return null;
  const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / c;
  return [p[0] + u[0] * t, p[1] + u[1] * t];
};

/** 변 하나를 바깥 방향으로 by만큼 밀어요. 양옆 변은 제 방향 그대로 늘어나요. 방이 뒤집히면 null */
function pushEdge(poly: Pt[], i: number, by: Pt): Pt[] | null {
  const n = poly.length, at = (k: number) => poly[(k + n) % n];
  const p = at(i), q = at(i + 1), { u } = toSegment(p, p, q);
  const end = (v: Pt, w: Pt): Pt => {
    const moved = add(v, ...by);
    return lineHit(moved, u, w, toSegment(w, w, v).u) ?? moved;
  };
  const next = [...poly];
  next[i] = end(p, at(i - 1));
  next[(i + 1) % n] = end(q, at(i + 2));
  const same = (k: number) => {
    const a = at(k), b = at(k + 1), c = next[(k + n) % n], d = next[(k + 1 + n) % n];
    return (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > 0 && dist(c, d) >= 200;
  };
  return same(i - 1) && same(i) && same(i + 1) ? tidy(next) : null;
}

/** 방의 한 변만 밀기. 옆방은 그대로예요 */
export function moveEdge(floor: Floor, id: string, i: number, by: Pt): Floor {
  const room = floor.rooms.find((r) => r.id === id);
  const poly = room && pushEdge(room.poly, i, by);
  if (!poly) return floor;
  const mine = ownOpenings(floor, room, [i]);
  return {
    ...floor,
    rooms: floor.rooms.map((r) => (r === room ? { ...r, poly, at: undefined } : r)),
    openings: floor.openings.map((o) => (mine.has(o.id) ? { ...o, at: add(o.at, ...by) } : o)),
  };
}

/** 벽을 밀기: 그 벽에 붙은 방이 모두 따라와요 */
export function moveWall(floor: Floor, wall: Pick<WallLine, "a" | "b">, by: Pt): Floor {
  const on = (p: Pt) => toSegment(p, wall.a, wall.b);
  const rooms = floor.rooms.map((r) => {
    if (r.out) return r;
    let poly: Pt[] | null = r.poly;
    let hit = false;
    for (let i = 0; i < r.poly.length && poly; i++) {
      const p = r.poly[i], q = r.poly[(i + 1) % r.poly.length];
      // 변이 이 벽 위에 놓여 있고, 벽과 겹치는 길이가 있을 때
      const { u, l, s } = on(p), t = on(q).s, off = (c: Pt) => Math.abs((c[0] - wall.a[0]) * -u[1] + (c[1] - wall.a[1]) * u[0]);
      if (off(p) > 20 || off(q) > 20 || Math.min(l, Math.max(s, t)) - Math.max(0, Math.min(s, t)) < 50) continue;
      poly = pushEdge(poly, i, by);
      hit = true;
    }
    return hit ? (poly ? { ...r, poly, at: undefined } : null) : r;
  });
  if (rooms.some((r) => !r)) return floor;
  return { ...floor, rooms: rooms as Room[], openings: floor.openings.map((o) => (o.dir === undefined && on(o.at).d < 40 ? { ...o, at: add(o.at, ...by) } : o)) };
}

/** 네모난 방의 가로·세로를 숫자로. 첫 모서리는 그대로 둬요 */
export function resizeRoom(floor: Floor, id: string, to: { w?: number; d?: number }): Floor {
  const room = floor.rooms.find((r) => r.id === id), cur = room && rectSize(room.poly);
  if (!room || !cur) return floor;
  const [p0, p1, p2] = room.poly, u = toSegment(p0, p0, p1).u, v = toSegment(p1, p1, p2).u;
  let next = floor;
  if (to.w && to.w >= 300) next = moveEdge(next, id, 1, [u[0] * (to.w - cur.w), u[1] * (to.w - cur.w)]);
  if (to.d && to.d >= 300) next = moveEdge(next, id, 2, [v[0] * (to.d - cur.d), v[1] * (to.d - cur.d)]);
  return next;
}

/** 변 가운데를 꺾어 ㄱ자로 만들어요. 꺾인 반쪽을 따로 밀 수 있어요 */
export function bendEdge(floor: Floor, id: string, i: number): Floor {
  const room = floor.rooms.find((r) => r.id === id);
  if (!room) return floor;
  const n = room.poly.length, p = room.poly[i], q = room.poly[(i + 1) % n], after = room.poly[(i + 2) % n];
  const deep = Math.min(1000, dist(q, after) / 2), v = toSegment(q, q, after).u;
  if (dist(p, q) < 600 || deep < 200) return floor;
  const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], by: Pt = [v[0] * deep, v[1] * deep];
  const poly = [...room.poly];
  poly[(i + 1) % n] = add(q, ...by);
  poly.splice(i + 1, 0, m, add(m, ...by));
  return { ...floor, rooms: floor.rooms.map((r) => (r === room ? { ...r, poly: tidy(poly), at: undefined } : r)) };
}

/** 모서리 하나만 옮기기 (비스듬한 벽) */
export function moveCorner(floor: Floor, id: string, i: number, to: Pt): Floor {
  return { ...floor, rooms: floor.rooms.map((r) => (r.id === id ? { ...r, poly: tidy(r.poly.map((p, k) => (k === i ? to : p))), at: undefined } : r)) };
}

// ── 맞춰 붙이기 ─────────────────────────────────────────

type Line = { p: Pt; u: Pt };
const edgesOf = (r: Room): Line[] => r.poly.map((p, i) => ({ p, u: toSegment(p, p, r.poly[(i + 1) % r.poly.length]).u }));

/** 옮긴 방의 변이 다른 방의 변과 나란하고 가까우면 딱 맞게 붙는 거리 */
function pull(moving: Line[], fixed: Line[], tol: number): Pt {
  const got: { by: Pt; n: Pt; d: number }[] = [];
  for (const m of moving) for (const f of fixed) {
    if (Math.abs(m.u[0] * f.u[1] - m.u[1] * f.u[0]) > 0.01) continue;
    const n: Pt = [-f.u[1], f.u[0]], d = (f.p[0] - m.p[0]) * n[0] + (f.p[1] - m.p[1]) * n[1];
    if (Math.abs(d) <= tol) got.push({ by: [n[0] * d, n[1] * d], n, d: Math.abs(d) });
  }
  got.sort((a, b) => a.d - b.d);
  const first = got[0], second = first && got.find((g) => Math.abs(g.n[0] * first.n[0] + g.n[1] * first.n[1]) < 0.1);
  return [(first?.by[0] ?? 0) + (second?.by[0] ?? 0), (first?.by[1] ?? 0) + (second?.by[1] ?? 0)];
}
const others = (floor: Floor, id?: string | null) => floor.rooms.filter((r) => r.id !== id).flatMap(edgesOf);

export function snapRoom(floor: Floor, id: string, dx: number, dy: number, tol: number): Pt {
  const room = floor.rooms.find((r) => r.id === id);
  if (!room) return [dx, dy];
  const by = pull(edgesOf(room).map((l) => ({ ...l, p: add(l.p, dx, dy) })), others(floor, id), tol);
  return [by[0] ? dx + by[0] : grid(dx), by[1] ? dy + by[1] : grid(dy)];
}

/** 한 변을 끈 거리에서 그 변에 수직인 만큼만. 다른 방의 변에 가까우면 붙여요 */
export function snapEdge(floor: Floor, skip: string | null, p: Pt, q: Pt, dx: number, dy: number, tol: number): Pt {
  const { u } = toSegment(p, p, q), n: Pt = [-u[1], u[0]], raw = grid(dx * n[0] + dy * n[1]);
  const moved = { p: add(p, n[0] * raw, n[1] * raw), u };
  const by = pull([moved], others(floor, skip), tol), d = raw + by[0] * n[0] + by[1] * n[1];
  return [n[0] * d, n[1] * d];
}

/** 대각선으로 끌어 그린 네모. 네 변이 가까운 방에 붙어요 */
export function drawnRect(floor: Floor, a: Pt, b: Pt, tol: number): Pt[] {
  const fixed = others(floor);
  const near = (v: number, k: 0 | 1) => {
    let best = grid(v), d = tol;
    for (const f of fixed) if (Math.abs(f.u[k]) < 0.01 && Math.abs(f.p[k] - v) < d) [best, d] = [f.p[k], Math.abs(f.p[k] - v)];
    return best;
  };
  const [x0, x1] = [near(a[0], 0), near(b[0], 0)].sort((x, y) => x - y), [y0, y1] = [near(a[1], 1), near(b[1], 1)].sort((x, y) => x - y);
  return rect(x0, y0, x1 - x0, y1 - y0);
}

// ── 문·창·가구 ─────────────────────────────────────────

export function addOpening(floor: Floor, kind: Opening["kind"], wall: WallLine, at: Pt): { floor: Floor; id: string } {
  const { s, l, u } = toSegment(at, wall.a, wall.b), p = OPENING_SIZE[kind];
  const w = kind === "gap" ? l : Math.min(p.w, Math.max(300, l - 200));
  const c = kind === "gap" ? l / 2 : Math.max(w / 2, Math.min(l - w / 2, s));
  const o: Opening = { id: newId(), kind, at: [wall.a[0] + u[0] * c, wall.a[1] + u[1] * c], w: Math.round(w), sill: p.sill, top: kind === "gap" ? floor.h : Math.min(p.top, floor.h) };
  return { floor: { ...floor, openings: [...floor.openings, o] }, id: o.id };
}

/** 문·창을 벽을 따라 옮겨요. 다른 벽 가까이 가면 그 벽으로 옮겨 붙어요 */
export function slideOpening(floor: Floor, id: string, to: Pt, tol: number): Floor {
  const o = floor.openings.find((x) => x.id === id);
  if (!o || o.dir !== undefined) return floor;
  const { walls } = cutWalls(floor), w = wallNear(walls, to, tol) ?? wallNear(walls, o.at);
  if (!w) return floor;
  const { s, l, u } = toSegment(to, w.a, w.b), half = Math.min(o.w, l) / 2, c = Math.max(half, Math.min(l - half, grid(s)));
  return { ...floor, openings: floor.openings.map((x) => (x === o ? { ...o, at: [w.a[0] + u[0] * c, w.a[1] + u[1] * c] } : x)) };
}

/** 벽이 없어진 문과 창은 치워요. 끌기가 끝났을 때 한 번 */
export function dropLoose(floor: Floor): Floor {
  const { walls } = cutWalls(floor);
  const keep = floor.openings.filter((o) => o.dir !== undefined || wallNear(walls, o.at));
  return keep.length === floor.openings.length ? floor : { ...floor, openings: keep };
}

/** 누른 자리에 놓아요. 방이 비스듬하면 물건도 그 방향으로, 벽이 가까우면 붙여요 */
export function addItem(floor: Floor, kind: ItemKind, at: Pt, rise: number): { floor: Floor; id: string } {
  const p = ITEM_PRESETS.find((x) => x.kind === kind)!;
  const room = floor.rooms.find((r) => !r.out && inside(at, r.poly)), turned = room ? facing(room.poly) : 0;
  const item: Item = { id: newId(), kind, at: [grid(at[0]), grid(at[1])], w: p.w, d: p.d, h: p.h, rot: turned > 45 ? turned - 90 : turned, ...(p.n && { n: p.n }), ...(kind === "stairs" && stairSteps(rise)) };
  const next = { ...floor, items: [...floor.items, item] };
  return { floor: moveItem(next, item.id, snapItem(next, item.id, 0, 0, 350)), id: item.id };
}
export const moveItem = (floor: Floor, id: string, by: Pt): Floor => ({ ...floor, items: floor.items.map((x) => (x.id === id ? { ...x, at: add(x.at, ...by) } : x)) });

/** 아래층(위층)의 방 모양만 가져와요. 문·창·가구는 두고 와요 */
export const copyRooms = (floor: Floor, from: Floor): Floor => ({ ...floor, rooms: from.rooms.filter((r) => !r.out).map((r) => ({ id: newId(), name: r.name, floor: r.floor, poly: r.poly })) });

// ── 밑에 깐 도면 ───────────────────────────────────────

/** 그림의 가운데 */
export const traceMid = (t: Trace): Pt => place([(t.w * t.k) / 2, (t.h * t.k) / 2], [t.x, t.y], t.rot);
/** 한 점을 축으로 돌리거나 키워요. 그 점은 화면에서 제자리에 있어요 */
export function turnTrace(t: Trace, about: Pt, deg: number, by = 1): Trace {
  const [x, y] = place([(t.x - about[0]) * by, (t.y - about[1]) * by], about, deg);
  const rot = (((t.rot + deg) % 360) + 360) % 360;
  return { ...t, x, y, rot, k: Math.min(1000, Math.max(0.01, t.k * by)) };
}
/** 두 점을 이은 선이 가로나 세로가 되게 돌릴 각도 */
export function levelDeg(a: Pt, b: Pt) {
  const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return Math.round(deg / 90) * 90 - deg;
}

/** 한 단을 18cm 안팎으로 */
export const stairSteps = (rise: number) => {
  const n = Math.max(2, Math.round(rise / 180));
  return { n, z: 0, rise: rise / n };
};

/** 물건의 네 변이 벽 면에 가까우면 붙여요 */
export function snapItem(floor: Floor, id: string, dx: number, dy: number, tol: number): Pt {
  const x = floor.items.find((i) => i.id === id);
  if (!x) return [dx, dy];
  const c = itemRect({ ...x, at: add(x.at, dx, dy) });
  const sides: Line[] = c.map((p, i) => ({ p, u: toSegment(p, p, c[(i + 1) % 4]).u }));
  const near: Line[] = [];
  for (const w of cutWalls(floor).walls) {
    if (toSegment(add(x.at, dx, dy), w.a, w.b).d > Math.hypot(x.w, x.d) / 2 + w.t + tol) continue;
    for (const k of [-0.5, 0.5]) near.push({ p: [w.a[0] + w.n[0] * w.t * k, w.a[1] + w.n[1] * w.t * k], u: w.u });
  }
  const by = pull(sides, near, tol);
  return [by[0] ? dx + by[0] : grid(dx), by[1] ? dy + by[1] : grid(dy)];
}

// ── 연습용 보기 집 (지어낸 집) ───────────────────────────

export function samplePlan(): HousePlan {
  const room = (name: string, floor: Material, x: number, y: number, w: number, d: number, more: Partial<Room> = {}): Room => ({ id: newId(), name, floor, poly: rect(x, y, w, d), ...more });
  const o = (kind: Opening["kind"], x: number, y: number, w: number, more: Partial<Opening> = {}): Opening => ({ id: newId(), kind, at: [x, y], ...OPENING_SIZE[kind], w, ...more });
  const it = (kind: ItemKind, x: number, y: number, rot = 0, more: Partial<Item> = {}): Item => {
    const p = ITEM_PRESETS.find((i) => i.kind === kind)!;
    return { id: newId(), kind, at: [x, y], w: p.w, d: p.d, h: p.h, rot, ...(p.n && { n: p.n }), ...more };
  };
  const e = OUTER / 2, n = INNER / 2;
  return {
    v: 1,
    roof: "gable",
    floors: [
      {
        ...newFloor("1층"),
        rooms: [
          room("마당", "grass", -2500, 6600, 15000, 5000, { out: true }),
          room("데크", "deck", 5400, 6600, 4800, 2000, { out: true }),
          room("주방", "wood", 0, 0, 5400, 3000),
          room("욕실", "tile", 5400, 0, 2400, 2100),
          room("계단", "wood", 7800, 0, 2400, 2100),
          room("현관", "stone", 0, 3000, 1800, 3600),
          room("거실", "wood", 5400, 2100, 4800, 4500),
          room("복도", "wood", 1800, 3000, 3600, 3600),
        ],
        openings: [o("door", 900, 6600, 950), o("slide", 1800, 4600, 1200), o("gap", 3600, 3000, 3600), o("gap", 5400, 4800, 3600), o("win", 7800, 6600, 3200, { sill: 0, top: 2200 }), o("win", 2600, 0, 2000), o("win", 10200, 4300, 1800), o("door", 6100, 2100, 750), o("win", 6600, 0, 600, { sill: 1400 }), o("gap", 9000, 2100, 1800), o("win", 3600, 6600, 1500)],
        items: [
          it("counter", 2700, e + 300, 0, { w: 4600 }), it("sink", 2600, e + 300), it("cook", 3900, e + 300), it("fridge", 5400 - n - 375, 1500, 90), it("table", 2500, 2100),
          it("toilet", 7300, e + 350), it("basin", 5400 + n + 240, 700, 270), it("sofa", 7800, 5400, 180), it("cab", e + 300, 4600, 270),
          it("stairs", 9000, 1000, 270, { ...stairSteps(2700), d: 2000, w: 900, n: 15, rise: 180 }),
        ],
      },
      {
        ...newFloor("2층"),
        rooms: [room("안방", "wood", 0, 0, 4500, 4200), room("방", "wood", 6900, 2100, 3300, 4500), room("욕실", "tile", 4500, 0, 2400, 2100), room("계단", "wood", 6900, 0, 3300, 2100, { open: true }), room("복도", "wood", 4500, 2100, 2400, 4500), room("드레스룸", "wood", 0, 4200, 4500, 2400)],
        openings: [o("win", 2200, 0, 1800), o("win", 0, 2100, 1500), o("door", 4500, 3300, 850), o("door", 6900, 3000, 850, { flip: 2 }), o("win", 8600, 6600, 2000), o("win", 5700, 0, 600, { sill: 1400 }), o("door", 5300, 2100, 750), o("gap", 6900, 1050, 1900), o("door", 2200, 4200, 850), o("win", 5700, 6600, 1500)],
        items: [it("bed", 2200, e + 1025), it("bed", 9300, 5300, 90, { w: 1100 }), it("cab", 2200, 6600 - e - 300, 180, { w: 3800, n: 4 }), it("toilet", 6400, e + 350), it("tub", 4500 + n + 375, 1000, 90)],
      },
    ],
  };
}

export const totalArea = (f: Floor) => f.rooms.filter((r) => !r.out).reduce((s, r) => s + areaOf(r.poly), 0);
