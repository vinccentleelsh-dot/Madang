// 식물 기록장의 나무와 꽃을 우리 집 그림의 땅에 놓는 셈 (React·DB 없음)
//
// 기록장에 적은 '위치'(앞마당, 도로변, 옥상…)마다 그림에 자리를 하나 잡고, 그 안에 식물을 심어요.
// 손대기 전에는 자리도 식물도 여기서 알아서 놓고, 사람이 옮긴 것만 그림의 garden에 적어요.
import { SPECIES } from "@/content/plants";
import { bounds, dist, inside, stack, toSegment, type GardenPlan, type HousePlan, type Floor, type Pt, type Room } from "./housePlan";

export type GardenPlant = { id: string; name: string; speciesKey: string | null; location: string | null; quantity: string | null };

// ── 식물의 생김새 ───────────────────────────────────────

/** r: 퍼진 반지름, h: 높이 (mm). bunch: 한 점이 몇 포기인지 */
export type Look = { form: "tree" | "conifer" | "shrub" | "stems" | "flowers" | "crop"; r: number; h: number; leaf: string; bloom?: string; bunch?: number };
const LOOKS: Record<string, Look> = {
  pine: { form: "conifer", r: 1300, h: 4500, leaf: "#5f8a5a" },
  "crape-myrtle": { form: "tree", r: 1100, h: 3200, leaf: "#8db870", bloom: "#ec7fa9" },
  maple: { form: "tree", r: 1400, h: 3800, leaf: "#d2714c" },
  cherry: { form: "tree", r: 1600, h: 4500, leaf: "#a9c78b", bloom: "#f8cdd8" },
  magnolia: { form: "tree", r: 1300, h: 4000, leaf: "#93b877", bloom: "#fbf3ec" },
  boxwood: { form: "shrub", r: 350, h: 700, leaf: "#6d9a58" },
  privet: { form: "shrub", r: 450, h: 1300, leaf: "#7fa866" },
  azalea: { form: "shrub", r: 400, h: 650, leaf: "#7ba565", bloom: "#e2528d" },
  rose: { form: "stems", r: 420, h: 1300, leaf: "#6f9c5c", bloom: "#e8546b" },
  hydrangea: { form: "shrub", r: 500, h: 900, leaf: "#7dab66", bloom: "#8fa9e8" },
  "panicle-hydrangea": { form: "stems", r: 600, h: 1600, leaf: "#85af6c", bloom: "#fbf6e6" },
  nandina: { form: "stems", r: 330, h: 1200, leaf: "#94b266", bloom: "#cf4632" },
  "dappled-willow": { form: "tree", r: 750, h: 2000, leaf: "#d9e3bd", bloom: "#f4bfb8" },
  lilac: { form: "stems", r: 900, h: 2300, leaf: "#8cb473", bloom: "#b99be0" },
  zelkova: { form: "tree", r: 2000, h: 5500, leaf: "#86b069" },
  persimmon: { form: "tree", r: 1500, h: 4000, leaf: "#86ab5e", bloom: "#f0883a" },
  apple: { form: "tree", r: 1300, h: 3200, leaf: "#8cb56c", bloom: "#d9473f" },
  fig: { form: "tree", r: 1000, h: 2400, leaf: "#79a75c" },
  jujube: { form: "tree", r: 1200, h: 3800, leaf: "#91b86b" },
  blueberry: { form: "stems", r: 420, h: 1200, leaf: "#86ad74", bloom: "#5468b0" },
  grape: { form: "shrub", r: 800, h: 1900, leaf: "#8bb465", bloom: "#6d4a94" },
  hosta: { form: "crop", r: 350, h: 400, leaf: "#8fbf78" },
  tulip: { form: "flowers", r: 450, h: 420, leaf: "#8dbb74", bloom: "mix", bunch: 12 },
  lettuce: { form: "crop", r: 350, h: 220, leaf: "#a9d474", bunch: 4 },
  cabbage: { form: "crop", r: 400, h: 320, leaf: "#b5d58c", bunch: 4 },
  garlic: { form: "crop", r: 350, h: 380, leaf: "#93bd6e", bunch: 12 },
  pepper: { form: "stems", r: 280, h: 900, leaf: "#7fae5d", bloom: "#d63d2f" },
  tomato: { form: "stems", r: 320, h: 1400, leaf: "#80ad5e", bloom: "#e2492f" },
};
const COLORS: [RegExp, string][] = [
  [/핑크|분홍/, "#ec7fa9"], [/빨강|빨간|붉은|적색|레드/, "#d8343f"], [/노랑|노란|황색|옐로/, "#f3c63c"], [/주황|오렌지/, "#f0883a"], [/보라|퍼플|자주/, "#9d7bd0"], [/파랑|파란|블루(?!베리)/, "#7d9fe6"], [/흰|하양|하얀|백색|화이트/, "#fdfaf4"],
];

/** 기록장에서 종류를 안 고른 식물은 이름으로 알아봐요. 땅을 덮는 잔디는 세우지 않아서 null */
export function lookOf(p: Pick<GardenPlant, "name" | "speciesKey">): Look | null {
  const name = p.name.replace(/\s/g, "");
  const words = SPECIES.flatMap((s) => [s.name, ...(s.aliases ?? [])].map((w) => ({ key: s.key, w }))).sort((a, b) => b.w.length - a.w.length);
  const key = p.speciesKey ?? words.find((x) => name.includes(x.w))?.key;
  if (key === "lawn" || (!key && /잔디/.test(name))) return null;
  const base: Look = (key && LOOKS[key]) || (/소나무|향나무|측백|전나무|주목|에메랄드|엘브|블루엔젤|스카이로켓/.test(name) ? { form: "conifer", r: 500, h: 2600, leaf: "#64905f" } : /나무|목$/.test(name) ? { form: "tree", r: 1100, h: 3000, leaf: "#8bb26d" } : { form: "flowers", r: 400, h: 450, leaf: "#8dbb74", bloom: "mix" });
  const color = base.bloom && COLORS.find(([re]) => re.test(name))?.[1];
  return color ? { ...base, bloom: color } : base;
}

export const MAX_SPOTS = 40;
/** '10주', '3~4그루'에서 그림에 놓을 점의 수 */
export function spotsOf(quantity: string | null, look: Look): number {
  const m = quantity?.replace(/,/g, "").match(/\d+/);
  if (!m || /㎡|m2|평|제곱/i.test(quantity!)) return look.bunch ? 3 : 1;
  return Math.max(1, Math.min(MAX_SPOTS, Math.ceil(Number(m[0]) / (look.bunch ?? 1))));
}

// ── 땅 ─────────────────────────────────────────────────

const firstOf = (plan: HousePlan) => {
  const levels = stack(plan);
  return levels.find((l) => !l.floor.under) ?? levels[0];
};
const poly4 = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** 그 자리의 땅 높이와, 흙이 있는 땅인지. 도면을 보고 만든 집은 그려 둔 땅 모양을 따라요 */
function groundOf(plan: HousePlan) {
  const first = firstOf(plan), outs = first.floor.rooms.filter((r) => r.out);
  const solids = (plan.solids ?? []).filter((s) => s.on.includes("all") && s.z1 <= first.z + 200 && s.m !== "white").map((s) => ({ s, b: bounds(s.poly) }));
  const soils = plan.solids?.some((s) => s.m === "grass");
  return (p: Pt): { z: number; soil: boolean } => {
    let z = -Infinity, soil = false;
    for (const { s, b } of solids) {
      if (s.z1 <= z || p[0] < b.x0 || p[0] > b.x1 || p[1] < b.y0 || p[1] > b.y1 || !inside(p, s.poly) || s.holes?.some((h) => inside(p, h))) continue;
      [z, soil] = [s.z1, s.m === "grass" || !soils];
    }
    if (z > -Infinity) return { z, soil };
    if (plan.solids) return { z: first.bottom, soil: false };
    const r = [...outs].reverse().find((o) => inside(p, o.poly));
    if (!r) return { z: first.bottom, soil: true };
    return { z: r.floor === "grass" ? first.bottom + 30 : first.bottom + Math.max(60, first.z - first.bottom - 60), soil: r.floor === "grass" };
  };
}

export type Zone = {
  /** 기록장에 적은 위치 그대로. 안 적은 식물은 빈 글자 */
  name: string;
  poly: Pt[];
  /** 위층에 있는 자리면 그 층 */
  floor?: string;
  /** 그림의 방(옥상, 데크)을 그대로 쓰는 자리: 모양을 여기서 바꾸지 않아요 */
  room?: boolean;
};
const plain = (s: string) => s.normalize("NFC").replace(/[\s·,/()\-_]/g, "").toLowerCase();

const ROOF = /옥상|루프|테라스|베란다|발코니|[2-9]층/, ROAD = /도로|길가|길옆|담|울타리|대문|주차|입구|경계/;
const SIDES = [{ re: /뒤|뒷/, side: "back" }, { re: /옆|측/, side: "side" }, { re: /앞|현관|거실/, side: "front" }] as const;

/** 위치마다 자리 하나. 옮겨 둔 자리, 이름이 같은 바깥 방, 그것도 없으면 집 둘레의 빈 땅에서 찾아요 */
export function zonesOf(plan: HousePlan, names: string[]): Zone[] {
  const first = firstOf(plan), ground = groundOf(plan), out: Zone[] = [];
  const kept = plan.garden?.zones ?? [], rest: string[] = [];
  for (const name of names) {
    const k = kept.find((z) => plain(z.name) === plain(name) && (!z.floor || plan.floors.some((f) => f.id === z.floor)));
    if (k) {
      out.push({ ...k, name });
      continue;
    }
    // 그린 방 가운데 이름이 같은 바깥 자리. 1층의 '마당'처럼 집까지 품은 넓은 땅은 나눠 써야 해서 빼요
    const room = name && plan.floors.flatMap((f) => f.rooms.map((r) => ({ f, r }))).find(({ f, r }) => r.out && plain(r.name) === plain(name) && !(f === first.floor && holdsHouse(r, first.floor.rooms)));
    if (room) out.push({ name, poly: room.r.poly, room: true, ...(room.f !== first.floor && { floor: room.f.id }) });
    else rest.push(name);
  }
  if (!rest.length) return out;

  const inner = first.floor.rooms.filter((r) => !r.out), yards = first.floor.rooms.filter((r) => r.out && r.floor === "grass");
  const house = bounds(inner.length ? inner.flatMap((r) => r.poly) : first.floor.rooms.length ? first.floor.rooms.flatMap((r) => r.poly) : poly4(-3000, -3000, 3000, 3000));
  const lots = plan.ground ? [plan.ground] : yards.map((r) => r.poly);
  const all = lots.length ? bounds(lots.flat()) : { x0: house.x0 - 6000, y0: house.y0 - 6000, x1: house.x1 + 6000, y1: house.y1 + 6000 };
  const lotOf = (p: Pt) => !lots.length || lots.some((l) => inside(p, l));
  const free = blocker(first.floor, 350);
  const taken = (p: Pt) => out.some((z) => !z.floor && inside(p, z.poly));

  // 500mm 칸으로 나눠 빈 땅만 남겨요
  const C = 500, nx = Math.min(200, Math.floor((all.x1 - all.x0) / C)), ny = Math.min(200, Math.floor((all.y1 - all.y0) / C));
  const cell = (i: number, j: number): Pt => [all.x0 + (i + 0.5) * C, all.y0 + (j + 0.5) * C];
  const ok = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => {
    const p = cell(i, j);
    return lotOf(p) && free(p) && ground(p).soil;
  }));
  type Side = "up" | "down" | "left" | "right" | "any";
  const mid: Pt = [(house.x0 + house.x1) / 2, (house.y0 + house.y1) / 2], hw = (house.x1 - house.x0) / 2 || 1, hh = (house.y1 - house.y0) / 2 || 1;
  /** 집 가운데에서 보아 어느 쪽인지. 집 모양에 맞춰 비스듬히 넷으로 나눠요 */
  const at = (s: Side, p: Pt) => {
    const x = (p[0] - mid[0]) / hw, y = (p[1] - mid[1]) / hh;
    return s === "any" || s === (Math.abs(x) > Math.abs(y) ? (x < 0 ? "left" : "right") : y < 0 ? "up" : "down");
  };
  const largest = (s: Side) => {
    let best = { a: 0, r: [0, 0, 0, 0] };
    const col = Array(ny).fill(0) as number[];
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) col[j] = ok[i][j] && at(s, cell(i, j)) && !taken(cell(i, j)) ? col[j] + 1 : 0;
      for (let j = 0; j < ny; j++) for (let k = j, w = col[j]; k < ny && w; k++) {
        w = Math.min(w, col[k]);
        if (w * (k - j + 1) > best.a) best = { a: w * (k - j + 1), r: [i - w + 1, j, i + 1, k + 1] };
      }
    }
    return best;
  };
  const sides = (["down", "up", "left", "right"] as const).map((s) => ({ s, a: ok.reduce((n, c, i) => n + c.filter((v, j) => v && at(s, cell(i, j))).length, 0) * (s === "down" ? 1.15 : 1) })).sort((a, b) => b.a - a.a);
  const front = sides[0].s, back = ({ up: "down", down: "up", left: "right", right: "left" } as const)[front];
  const side = sides.find((x) => x.s !== front && x.s !== back)!.s;

  const street = streetDir(plan, mid), used = new Set<string>();
  // 정해진 쪽이 있는 자리부터 잡아야 '화단'처럼 아무 데나 되는 자리에 밀리지 않아요
  const rank = (n: string) => (ROOF.test(n) ? 0 : ROAD.test(n) ? 1 : SIDES.some((x) => x.re.test(n)) ? 2 : 3);
  for (const name of [...rest].sort((a, b) => rank(a) - rank(b))) {
    if (ROOF.test(name)) {
      const top = [...stack(plan)].reverse().find((l) => l.floor !== first.floor && !l.floor.under && l.floor.rooms.length);
      const deck = top?.floor.rooms.find((r) => r.out) ?? first.floor.rooms.find((r) => r.out && r.floor === "deck");
      if (deck) {
        const b = bounds(deck.poly);
        out.push({ name, poly: poly4(b.x0, b.y0, b.x1, b.y1), ...(top?.floor.rooms.includes(deck) && { floor: top.floor.id }) });
        continue;
      }
    }
    if (ROAD.test(name)) {
      const strip = edgeStrip(lots[0] ?? poly4(all.x0, all.y0, all.x1, all.y1), street, mid, used, (p) => free(p) && ground(p).soil);
      if (strip) {
        out.push({ name, poly: strip });
        continue;
      }
    }
    const want = SIDES.find((x) => x.re.test(name))?.side;
    let r = want ? largest({ front, side, back }[want]) : largest("any");
    if (r.a < 4) r = largest("any");
    if (!r.a) {
      // 빈 땅이 없는 그림: 집 아래쪽 바깥에 나란히
      const n = out.length, x = house.x0 + (n % 3) * 4500, y = house.y1 + 1000 + Math.floor(n / 3) * 3500;
      out.push({ name, poly: poly4(x, y, x + 4000, y + 3000) });
      continue;
    }
    // 너무 넓으면 가운데만. 나머지는 다른 자리가 써요
    const trim = (a: number, b: number, max: number) => (b - a > max ? [Math.round((a + b - max) / 2), Math.round((a + b - max) / 2) + max] : [a, b]);
    const [i0, i1] = trim(r.r[0], r.r[2], r.r[2] - r.r[0] >= r.r[3] - r.r[1] ? 18 : 8), [j0, j1] = trim(r.r[1], r.r[3], r.r[2] - r.r[0] >= r.r[3] - r.r[1] ? 8 : 18);
    out.push({ name, poly: poly4(all.x0 + i0 * C, all.y0 + j0 * C, all.x0 + i1 * C, all.y0 + j1 * C) });
  }
  return names.map((n) => out.find((z) => z.name === n)!);
}

/** 마당도 땅 모양도 그리지 않은 곳에 잡은 자리인지. 그런 자리에는 잔디를 깔아 보여 줘요 */
export const bareZone = (plan: HousePlan, z: Zone) => !plan.solids && !plan.ground && !z.room && !z.floor && !firstOf(plan).floor.rooms.some((r) => r.out && inside(middle(z.poly), r.poly));

const holdsHouse = (r: Room, rooms: Room[]) => rooms.some((x) => !x.out && x.poly.some((p) => inside(p, r.poly)));
/** 집에서 gap보다 가까우면 false. 벽을 하나하나 적은 층은 방 바깥에 벽이 더 있어요 */
function blocker(floor: Floor, gap: number) {
  const list = floor.rooms.filter((r) => !r.out).map((r) => ({ p: r.poly, b: bounds(r.poly) })), walls = floor.walls ?? [];
  return (p: Pt) => !walls.some((w) => toSegment(p, w.a, w.b).d < w.t / 2 + gap) && !list.some(({ p: q, b }) => p[0] > b.x0 - gap && p[0] < b.x1 + gap && p[1] > b.y0 - gap && p[1] < b.y1 + gap && (inside(p, q) || q.some((a, i) => toSegment(p, a, q[(i + 1) % q.length]).d < gap)));
}
/** 길이 있을 만한 쪽: 차, 주차장, 대문, 현관이 있는 쪽 */
function streetDir(plan: HousePlan, mid: Pt): Pt {
  const spots = [
    ...plan.floors.flatMap((f) => f.items.filter((x) => x.kind === "car").map((x) => x.at)),
    ...plan.floors.flatMap((f) => f.rooms.filter((r) => /주차|차고|대문/.test(r.name)).map((r) => middle(r.poly))),
  ];
  const door = plan.floors.flatMap((f) => f.rooms.filter((r) => /현관/.test(r.name)).map((r) => middle(r.poly)));
  const to = (spots.length ? spots : door)[0];
  const d = to ? dist(mid, to) : 0;
  return to && d > 500 ? [(to[0] - mid[0]) / d, (to[1] - mid[1]) / d] : [0, 1];
}
const middle = (p: Pt[]): Pt => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
/** 땅의 변 가운데 dir 쪽의 긴 변을 따라 폭 1.4m */
function edgeStrip(lot: Pt[], dir: Pt, mid: Pt, used: Set<string>, good: (p: Pt) => boolean): Pt[] | null {
  let best: { score: number; key: string; poly: Pt[] } | null = null;
  lot.forEach((a, i) => {
    const b = lot[(i + 1) % lot.length], { l, u } = toSegment(a, a, b), key = String(i);
    if (l < 2500 || used.has(key)) return;
    let n: Pt = [-u[1], u[0]];
    if ((mid[0] - a[0]) * n[0] + (mid[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]];
    const p = (s: number, d: number): Pt => [Math.round(a[0] + u[0] * s + n[0] * d), Math.round(a[1] + u[1] * s + n[1] * d)];
    const m = Math.min(600, l * 0.1);
    // n은 집 쪽. dir과 반대일수록 길가예요. 집이 바짝 붙어 심을 데가 없는 변은 덜 골라요
    const open = Array.from({ length: 20 }, (_, i) => good(p(m + ((l - 2 * m) * (i + 0.5)) / 20, 900))).filter(Boolean).length / 20;
    const score = (0.3 - (n[0] * dir[0] + n[1] * dir[1])) * l * open * open;
    if (best && score <= best.score) return;
    best = { score, key, poly: [p(m, 250), p(l - m, 250), p(l - m, 1650), p(m, 1650)] };
  });
  const got = best as { key: string; poly: Pt[] } | null;
  if (got) used.add(got.key);
  return got?.poly ?? null;
}

// ── 심기 ────────────────────────────────────────────────

export type Placed = { plant: GardenPlant; look: Look; zone: Zone; /** 크기를 바꿔 둔 배수 */ s: number; spots: { at: Pt; z: number; /** 흙이 아니면 화분에 */ pot: boolean }[]; /** 사람이 옮긴 것 */ moved: boolean };
export type Layout = { zones: Zone[]; placed: Placed[] };

export function layoutGarden(plan: HousePlan, plants: GardenPlant[]): Layout {
  const list = plants.flatMap((plant) => {
    const look = lookOf(plant);
    return look ? [{ plant, look, loc: (plant.location ?? "").trim() }] : [];
  });
  const names = [...new Map(list.map((x) => [plain(x.loc), x.loc])).values()], zones = zonesOf(plan, names);
  const first = firstOf(plan), levels = stack(plan), ground = groundOf(plan), free = blocker(first.floor, 250);
  const placed: Placed[] = [];
  for (const zone of zones) {
    const up = zone.floor ? levels.find((l) => l.floor.id === zone.floor) : undefined;
    const deck = up?.floor.rooms.find((r) => r.out && inside(middle(zone.poly), r.poly));
    const spot = (at: Pt) => (up ? { at, z: up.z, pot: deck?.floor !== "grass" } : { at, z: ground(at).z, pot: !ground(at).soil });
    const good = (p: Pt) => (up ? true : free(p) && (zone.room || ground(p).soil));
    const here: { at: Pt; r: number }[] = [], mine = list.filter((x) => plain(x.loc) === plain(zone.name));
    const todo: { x: (typeof mine)[number]; have: Pt[]; n: number; s: number; r: number }[] = [];
    for (const x of mine) {
      const saved = plan.garden?.plants.find((p) => p.id === x.plant.id), n = spotsOf(x.plant.quantity, x.look), s = saved?.s ?? 1;
      const have = saved && plain(saved.loc) === plain(x.loc) ? saved.at.slice(0, n) : [], r = x.look.r * s;
      have.forEach((at) => here.push({ at, r }));
      todo.push({ x, have, n, s, r });
    }
    for (const t of [...todo].sort((a, b) => b.x.look.h * b.s - a.x.look.h * a.s)) {
      const auto = plantIn(zone.poly, middle(houseOf(first.floor.rooms)), t.n - t.have.length, t.r, here, good);
      auto.forEach((at) => here.push({ at, r: t.r }));
      placed.push({ plant: t.x.plant, look: t.x.look, zone, s: t.s, spots: [...t.have, ...auto].map(spot), moved: t.have.length > 0 });
    }
  }
  return { zones, placed };
}
const houseOf = (rooms: Room[]): Pt[] => {
  const p = rooms.filter((r) => !r.out).flatMap((r) => r.poly);
  return p.length ? p : [[0, 0]];
};

/** 자리의 긴 변을 따라, 집에서 먼 쪽부터 줄지어 심어요. 자리가 좁으면 조금씩 겹쳐서라도 다 심어요 */
function plantIn(poly: Pt[], house: Pt, n: number, r: number, here: { at: Pt; r: number }[], good: (p: Pt) => boolean): Pt[] {
  if (n < 1) return [];
  let a = poly[0], b = poly[1];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (dist(p, q) > dist(a, b) + 1) [a, b] = [p, q];
  });
  const { u } = toSegment(a, a, b), v: Pt = [-u[1], u[0]], dot = (p: Pt, d: Pt) => p[0] * d[0] + p[1] * d[1];
  const ss = poly.map((p) => dot(p, u)), vs = poly.map((p) => dot(p, v)), s0 = Math.min(...ss), s1 = Math.max(...ss), v0 = Math.min(...vs), v1 = Math.max(...vs);
  const at = (s: number, t: number): Pt => [Math.round(u[0] * s + v[0] * t), Math.round(u[1] * s + v[1] * t)];
  const far = Math.abs(dot(house, v) - v0) > Math.abs(dot(house, v) - v1) ? 1 : -1; // 1이면 v0 쪽이 집에서 멀어요
  const out: Pt[] = [], rim = Math.min(r * 0.8, (v1 - v0) / 2, (s1 - s0) / 2);
  const long = s1 - s0 - rim * 2, pitch = n > 1 ? Math.max(r * 1.8, Math.min(r * 3.2, long / Math.max(1, n - 1))) : 0;
  for (const tight of [1, 0.6, 0.35]) {
    for (let k = 0; rim + k <= v1 - v0 - rim + 1; k += 200) {
      const t = far > 0 ? v0 + rim + k : v1 - rim - k;
      // 한 그루는 자리마다 조금씩 다른 곳에서 찾기 시작해요
      const list: number[] = [];
      if (n > 1) for (let s = s0 + rim; s <= s1 - rim + 1; s += 100) list.push(s);
      else {
        const c = s0 + rim + long * ((here.length * 0.618 + 0.3) % 1);
        for (let d = 0; d <= long; d += 200) for (const s of d ? [c - d, c + d] : [c]) if (s >= s0 + rim && s <= s1 - rim) list.push(s);
      }
      let last = -Infinity;
      for (const s of list) {
        if (s - last < pitch * tight && s > last) continue;
        const p = at(s, t);
        if (!inside(p, poly) || !good(p) || here.some((h) => dist(h.at, p) < (h.r + r) * 0.85 * tight) || out.some((q) => dist(q, p) < r * 1.7 * tight)) continue;
        out.push(p);
        last = s;
        if (out.length === n) return out;
      }
    }
  }
  // 집이나 길 위에 잡힌 자리: 그래도 보이게 가운데에 모아 둬요
  const c = middle(poly);
  while (out.length < n) {
    const i = out.length;
    out.push([Math.round(c[0] + Math.cos(i * 2.4) * 180 * Math.sqrt(i)), Math.round(c[1] + Math.sin(i * 2.4) * 180 * Math.sqrt(i))]);
  }
  return out;
}

// ── 고치기 ──────────────────────────────────────────────

/** 하나라도 손대면 다른 자리가 따라 움직이지 않게, 지금 보이는 자리를 모두 적어 둬요 */
function pin(plan: HousePlan, l: Layout): GardenPlan {
  const shown = new Set(l.zones.map((z) => plain(z.name)));
  return {
    zones: [...(plan.garden?.zones.filter((z) => !shown.has(plain(z.name))) ?? []), ...l.zones.filter((z) => !z.room).map(({ name, poly, floor }) => ({ name, poly, ...(floor && { floor }) }))].slice(-60),
    plants: plan.garden?.plants ?? [],
  };
}
const locOf = (p: GardenPlant) => (p.location ?? "").trim();
type Saved = GardenPlan["plants"][number];
function putPlant(plan: HousePlan, l: Layout, x: Placed, next: Partial<Saved>): HousePlan {
  const g = pin(plan, l), old = g.plants.find((p) => p.id === x.plant.id);
  const now: Saved = { id: x.plant.id, loc: locOf(x.plant), at: old?.at ?? [], ...(old?.s && { s: old.s }), ...next };
  return { ...plan, garden: { ...g, plants: [...g.plants.filter((p) => p !== old), now].slice(-300) } };
}
const round = ([x, y]: Pt): Pt => [Math.round(x), Math.round(y)];

/** 한 점만 또는 모두 함께 옮기기 */
export const movePlant = (plan: HousePlan, l: Layout, x: Placed, i: number | "all", dx: number, dy: number) => putPlant(plan, l, x, { at: x.spots.map(({ at }, k) => (i === "all" || i === k ? round([at[0] + dx, at[1] + dy]) : at)) });
/** 그은 줄을 따라 같은 간격으로 */
export const linePlant = (plan: HousePlan, l: Layout, x: Placed, a: Pt, b: Pt) => {
  const n = x.spots.length;
  return putPlant(plan, l, x, { at: x.spots.map((_, i) => { const t = n > 1 ? i / (n - 1) : 0.5; return round([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }) });
};
export const sizePlant = (plan: HousePlan, l: Layout, x: Placed, s: number) => putPlant(plan, l, x, { s, at: x.moved ? x.spots.map((p) => p.at) : [] });
/** 알아서 놓은 자리로 되돌리기 */
export const resetPlant = (plan: HousePlan, l: Layout, x: Placed) => putPlant(plan, l, x, { at: [] });

/** 자리를 통째로 옮기면 그 안에 옮겨 둔 식물도 따라가요 */
export function moveZone(plan: HousePlan, l: Layout, zone: Zone, dx: number, dy: number): HousePlan {
  const g = pin(plan, l), mv = (p: Pt) => round([p[0] + dx, p[1] + dy]), mine = new Set(l.placed.filter((x) => x.zone === zone).map((x) => x.plant.id));
  return { ...plan, garden: { zones: g.zones.map((z) => (z.name === zone.name ? { ...z, poly: z.poly.map(mv) } : z)), plants: g.plants.map((p) => (mine.has(p.id) ? { ...p, at: p.at.map(mv) } : p)) } };
}
export function moveZoneCorner(plan: HousePlan, l: Layout, zone: Zone, i: number, to: Pt): HousePlan {
  const g = pin(plan, l);
  return { ...plan, garden: { ...g, zones: g.zones.map((z) => (z.name === zone.name ? { ...z, poly: z.poly.map((p, k) => (k === i ? round(to) : p)) } : z)) } };
}
