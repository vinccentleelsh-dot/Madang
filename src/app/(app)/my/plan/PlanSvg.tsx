import { areaOf, bounds, cutWalls, doorSwing, freeEnds, itemRect, labelAt, place, wallQuad, type CutWall, type Floor, type Item, type Opening, type Pt, type Room } from "@/lib/housePlan";

// 평면 그림. 좌표는 mm 그대로 쓰고, 바깥의 <g>가 화면 크기로 옮겨요.

const P = (p: Pt[]) => p.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(" ");
const INK = "#1d1d1f";
const LINE = { stroke: "#55524c", strokeWidth: 24, strokeLinejoin: "round" } as const;

const FILL: Record<Room["floor"], string> = { wood: "url(#p-wood)", tile: "url(#p-tile)", stone: "url(#p-stone)", concrete: "#e6e6e3", deck: "url(#p-deck)", grass: "url(#p-grass)" };

export function PlanDefs() {
  return (
    <defs>
      <pattern id="p-wood" width="1200" height="380" patternUnits="userSpaceOnUse"><rect width="1200" height="380" fill="#f3e3c8" /><path d="M0 0H1200M0 190H1200M300 0V190M900 190V380" stroke="#e2cda9" strokeWidth="16" fill="none" /></pattern>
      <pattern id="p-tile" width="300" height="300" patternUnits="userSpaceOnUse"><rect width="300" height="300" fill="#dcebf1" /><path d="M0 0H300M0 0V300" stroke="#fff" strokeWidth="22" /></pattern>
      <pattern id="p-stone" width="600" height="600" patternUnits="userSpaceOnUse"><rect width="600" height="600" fill="#e7e5e0" /><path d="M0 0H600M0 0V600" stroke="#fff" strokeWidth="22" /></pattern>
      <pattern id="p-deck" width="240" height="240" patternUnits="userSpaceOnUse"><rect width="240" height="240" fill="#e3d3b8" /><path d="M0 0H240" stroke="#cdb994" strokeWidth="18" /></pattern>
      <pattern id="p-grass" width="900" height="900" patternUnits="userSpaceOnUse"><rect width="900" height="900" fill="#d5e8bd" /><path d="M120 240l60-90 50 90M560 660l60-90 50 90M640 180l50-80 50 80M200 740l50-80 50 80" stroke="#b5d294" strokeWidth="22" fill="none" /></pattern>
    </defs>
  );
}

type Props = {
  floor: Floor;
  ground?: Pt[];
  /** 고른 방 */
  selected?: string | null;
  /** 1mm가 화면에서 몇 px인지: 글자를 화면 크기에 맞춰요 */
  k: number;
  /** 밑그림 위에 그릴 때: 바닥을 비쳐 보이게 */
  thin?: boolean;
};

export function PlanSvg({ floor, ground, selected, k, thin }: Props) {
  const { walls, joints, free } = cutWalls(floor);
  const solid = walls.filter((w) => !w.gone && !w.glass);
  return (
    <>
      {ground && !thin && <polygon points={P(ground)} fill={floor.under ? "#f3f2ef" : FILL.grass} stroke={floor.under ? "#d9d7d0" : "#a9c686"} strokeWidth={60} strokeLinejoin="round" />}
      <g opacity={thin ? 0.55 : 1}>
        {[...floor.rooms].sort((a, b) => Number(Boolean(b.out)) - Number(Boolean(a.out))).map((r) => (
          <g key={r.id} data-hit={`room:${r.id}`} className="cursor-pointer">
            <polygon points={P(r.poly)} fill={FILL[r.floor]} stroke={r.out ? "#b9c7a4" : "none"} strokeWidth={r.out ? 40 : 0} />
            {selected === r.id && <polygon points={P(r.poly)} fill="#ff5b2e" fillOpacity={0.24} />}
          </g>
        ))}
      </g>
      {floor.items.map((x) => <g key={x.id} data-hit={`item:${x.id}`}><ItemShape x={x} /></g>)}
      <g data-hit="wall" fill={INK} fillOpacity={thin ? 0.8 : 1}>
        {solid.map((w, i) => <WallShape key={i} w={w} />)}
        {joints.map((j, i) => <circle key={i} cx={j.at[0]} cy={j.at[1]} r={j.r} />)}
      </g>
      {walls.filter((w) => w.glass).map((w, i) => <line key={i} x1={w.a[0]} y1={w.a[1]} x2={w.b[0]} y2={w.b[1]} stroke="#5fb0cf" strokeWidth={56} />)}
      {walls.flatMap((w) => w.holes.filter((h) => !(w.gone && h.o.kind === "gap")).map((h) => (
        <OpeningShape key={h.o.id} o={h.o} quad={(i0, i1) => wallQuad(w, h.s0, h.s1, i0, i1)} ends={[along(w, h.s0), along(w, h.s1)]} />
      )))}
      {free.map((o) => <OpeningShape key={o.id} o={o} ends={freeEnds(o)} />)}
      {labels(floor.rooms, k, selected).map((l) => <Label key={l.r.id} {...l} />)}
    </>
  );
}

const along = (w: CutWall, s: number): Pt => [w.a[0] + w.u[0] * s, w.a[1] + w.u[1] * s];

/** 벽은 구멍 사이의 토막들로 그려요. 창은 그 위에 따로 */
function WallShape({ w }: { w: CutWall }) {
  const bits: [number, number][] = [];
  let from = -w.pa;
  for (const h of w.holes) {
    if (h.s0 > from) bits.push([from, h.s0]);
    from = h.s1;
  }
  if (w.len + w.pb > from) bits.push([from, w.len + w.pb]);
  return <>{bits.map(([a, b], i) => <polygon key={i} points={P(wallQuad(w, a, b))} />)}</>;
}

function OpeningShape({ o, quad, ends }: { o: Opening; quad?: (i0?: number, i1?: number) => Pt[]; ends: [Pt, Pt] }) {
  const [a, b] = ends, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const p = (s: number, d: number): Pt => [a[0] + u[0] * s - u[1] * d, a[1] + u[1] * s + u[0] * d];
  const line = (from: Pt, to: Pt, stroke: string, w: number) => <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={stroke} strokeWidth={w} />;
  return (
    <g data-hit={`open:${o.id}`} className="cursor-pointer">
      {quad && <polygon points={P(quad(-0.52, 0.52))} fill={o.kind === "win" ? "#fff" : "#efe0c4"} />}
      {o.kind === "win" && quad && (
        <>
          <polygon points={P(quad(-0.22, 0.22))} fill="#8fd0ec" />
          <polygon points={P(quad(-0.04, 0.04))} fill="#3f9cc4" />
        </>
      )}
      {o.kind === "slide" && (
        <>
          {line(p(0, -35), p(l / 2 + 60, -35), INK, 44)}
          {line(p(l / 2 - 60, 35), p(l, 35), INK, 44)}
        </>
      )}
      {o.kind === "door" && <Swing a={a} b={b} o={o} />}
    </g>
  );
}

function Swing({ a, b, o }: { a: Pt; b: Pt; o: Opening }) {
  const d = doorSwing(a, b, o.flip), [hx, hy] = d.hinge, r = Math.hypot(d.closed[0] - hx, d.closed[1] - hy);
  const a0 = Math.atan2(d.open[1] - hy, d.open[0] - hx);
  let a1 = Math.atan2(d.closed[1] - hy, d.closed[0] - hx);
  if (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
  if (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
  const arc = Array.from({ length: 13 }, (_, i): Pt => [hx + Math.cos(a0 + ((a1 - a0) * i) / 12) * r, hy + Math.sin(a0 + ((a1 - a0) * i) / 12) * r]);
  return (
    <>
      <polyline points={P(arc)} fill="none" stroke="#8c8a85" strokeWidth={18} strokeDasharray="70 45" />
      <line x1={hx} y1={hy} x2={arc[0][0]} y2={arc[0][1]} stroke={o.glass ? "#5fb0cf" : INK} strokeWidth={52} />
    </>
  );
}

function ItemShape({ x }: { x: Item }) {
  const at = (px: number, py: number) => place([(px - 0.5) * x.w, (py - 0.5) * x.d], x.at, x.rot);
  const box = (x0: number, x1: number, y0: number, y1: number) => P([at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)]);
  const oval = (cx: number, cy: number, rx: number, ry: number, props: React.SVGProps<SVGPolygonElement>) => (
    <polygon points={P(Array.from({ length: 24 }, (_, i) => place([(cx - 0.5) * x.w + Math.cos(i * 0.2618) * rx, (cy - 0.5) * x.d + Math.sin(i * 0.2618) * ry], x.at, x.rot)))} {...props} />
  );
  const whole = P(itemRect(x)), white = { fill: "#fff", ...LINE };
  const dot = (cx: number, cy: number) => oval(cx, cy, 38, 38, { fill: "#55524c" });
  switch (x.kind) {
    case "cab": {
      const n = x.n ?? 1;
      return (
        <>
          <polygon points={whole} {...white} />
          {Array.from({ length: n - 1 }, (_, i) => <polyline key={i} points={P([at((i + 1) / n, 0), at((i + 1) / n, 1)])} {...LINE} />)}
        </>
      );
    }
    case "cook":
      return <><polygon points={whole} fill="#2b2b2d" />{[[0.28, 0.5, 95], [0.7, 0.3, 75], [0.7, 0.72, 75]].map(([a, b, r]) => <g key={`${a}${b}`}>{oval(a, b, r, r, { fill: "none", stroke: "#ff7a3d", strokeWidth: 24 })}</g>)}</>;
    case "dish":
      return <polygon points={whole} fill="#eef1f2" stroke="#b9bdbf" strokeWidth={18} strokeDasharray="60 40" />;
    case "sink":
      return <><polygon points={whole} fill="#cfe3ec" {...LINE} />{dot(0.5, 0.5)}</>;
    case "basin":
      return <><polygon points={whole} {...white} /><polygon points={box(0.14, 0.86, 0.2, 0.84)} fill="#bfe0ee" />{dot(0.5, 0.5)}</>;
    case "toilet":
      return <><polygon points={box(0, 1, 0, 0.3)} {...white} />{oval(0.5, 0.64, x.w * 0.46, x.d * 0.35, white)}{oval(0.5, 0.64, x.w * 0.27, x.d * 0.21, { fill: "#bfe0ee" })}</>;
    case "tub":
      return <><polygon points={whole} {...white} />{oval(0.5, 0.5, x.w * 0.43, x.d * 0.36, { fill: "#a9d6ea" })}{dot(0.16, 0.5)}</>;
    case "wash": {
      const r = Math.min(x.w, x.d) * 0.36;
      return <><polygon points={whole} {...white} />{oval(0.5, 0.52, r, r, { fill: "#dfe7ea", ...LINE })}{oval(0.5, 0.52, r * 0.62, r * 0.62, { fill: "#9fb6c0" })}</>;
    }
    case "fridge":
      return <><polygon points={whole} {...white} /><polygon points={box(0, 1, 0.84, 1)} fill="#cfd6d8" {...LINE} /></>;
    case "bed":
      return <><polygon points={whole} {...white} /><polygon points={box(0, 1, 0.34, 1)} fill="#dfe6f2" {...LINE} />{(x.w > 1300 ? [[0.07, 0.46], [0.54, 0.93]] : [[0.14, 0.86]]).map(([a, b]) => <polygon key={a} points={box(a, b, 0.06, 0.26)} {...white} />)}</>;
    case "sofa":
      return <><polygon points={whole} fill="#c9d3e6" {...LINE} /><polygon points={box(0.09, 0.91, 0.3, 1)} fill="#dfe6f2" {...LINE} /></>;
    case "table":
      return <polygon points={whole} fill="#e6cfa6" {...LINE} />;
    case "car":
      return <g opacity={0.95}><polygon points={box(0.05, 0.95, 0, 1)} fill={x.color ?? "#8fa3b0"} stroke="#6d757a" strokeWidth={28} strokeLinejoin="round" /><polygon points={box(0.13, 0.87, 0.26, 0.37)} fill="#4a5860" /><polygon points={box(0.15, 0.85, 0.76, 0.84)} fill="#4a5860" /></g>;
    case "stairs": {
      const n = x.n ?? 10, tip = at(0.5, 0.03), wing = 0.03 + 260 / x.d;
      return (
        <>
          <polygon points={whole} fill="#fff" fillOpacity={0.35} />
          {Array.from({ length: n + 1 }, (_, i) => <polyline key={i} points={P([at(0, i / n), at(1, i / n)])} stroke="#a08c69" strokeWidth={22} />)}
          <polyline points={P([at(0.5, 1), tip])} stroke="#6b5a3b" strokeWidth={30} />
          <polyline points={P([at(0.5 - 140 / x.w, wing), tip, at(0.5 + 140 / x.w, wing)])} fill="none" stroke="#6b5a3b" strokeWidth={30} />
        </>
      );
    }
    default:
      return <polygon points={whole} {...white} />;
  }
}

type Name = { r: Room; x: number; y: number; size: number; area: boolean };

/** 이름이 서로 겹치지 않게. 고른 방, 넓은 방부터 자리를 잡고, 좁아서 못 적은 이름은 크게 보면 나와요 */
function labels(rooms: Room[], k: number, selected?: string | null): Name[] {
  const taken: { x0: number; y0: number; x1: number; y1: number }[] = [], out: Name[] = [];
  const free = (x: number, y0: number, y1: number, half: number) => {
    const b = { x0: x - half, x1: x + half, y0, y1 };
    if (taken.some((t) => t.x0 < b.x1 && b.x0 < t.x1 && t.y0 < b.y1 && b.y0 < t.y1)) return false;
    taken.push(b);
    return true;
  };
  const rank = (r: Room) => (r.id === selected ? 1e9 : areaOf(r.poly) - (r.out ? 1e6 : 0));
  for (const r of rooms.filter((r) => r.name).sort((a, b) => rank(b) - rank(a))) {
    const [x, y] = r.at ?? labelAt(r.poly), b = bounds(r.poly);
    // 화면에서 15px, 방이 좁으면 방에 맞게 줄여요
    const wide = [...r.name].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 0.95 : 0.6), 0);
    const size = Math.min(15 / k, ((b.x1 - b.x0) * 0.92) / wide, (b.y1 - b.y0) * 0.6);
    if (size * k < 6 || !free(x, y - size * 0.6, y + size * 0.5, (size * wide) / 2)) continue;
    const sub = size * 0.78, area = !r.out && !r.open && (b.x1 - b.x0) * 0.9 > sub * 4 && b.y1 - b.y0 > size * 3.4 && size * k > 10 && free(x, y + size * 0.55, y + size * 1.2, sub * 1.7);
    out.push({ r, x, y, size, area });
  }
  return out;
}

function Label({ r, x, y, size, area }: Name) {
  return (
    <g textAnchor="middle" paintOrder="stroke" stroke="#fff" strokeLinejoin="round" pointerEvents="none">
      <text x={x} y={y + (area ? 0 : size * 0.35)} fontSize={size} fontWeight={800} fill="#15171c" strokeWidth={size * 0.26}>{r.name}</text>
      {area && <text x={x} y={y + size} fontSize={size * 0.78} fontWeight={600} fill="#55524c" strokeWidth={size * 0.2}>{areaOf(r.poly).toFixed(1)}㎡</text>}
    </g>
  );
}
