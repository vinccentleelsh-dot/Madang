import type { Placed, Zone } from "@/lib/gardenPlan";
import type { HousePlan, Pt } from "@/lib/housePlan";

// 위에서 본 나무와 꽃. 좌표는 mm 그대로예요 (PlanSvg와 같은 그림 위에 그려요)

const POINT = "#ff5b2e";
export const groundFloor = (plan: HousePlan) => plan.floors.find((f) => !f.under) ?? plan.floors[0];
export const onFloorOf = (plan: HousePlan, z: Zone) => z.floor ?? groundFloor(plan).id;
const pts = (p: Pt[]) => p.map((c) => c.join(",")).join(" ");
const MIX = ["#ef6f86", "#f3c63c", "#b48ad8"];

export function PlantMarks({ placed, picked, k }: { placed: Placed[]; /** 고른 식물 */ picked?: string | null; /** 있으면 손으로 잡을 수 있게 넉넉한 자리를 둬요 */ k?: number }) {
  // 큰 나무가 작은 꽃을 덮지 않게 넓은 것부터
  const list = [...placed].sort((a, b) => b.look.r * b.s - a.look.r * a.s);
  return list.map((x) => {
    const r = x.look.r * x.s, on = picked === x.plant.id, soft = x.look.form === "tree" || x.look.form === "conifer";
    const colors = x.look.bloom === "mix" ? MIX : x.look.bloom ? [x.look.bloom] : [];
    return (
      <g key={x.plant.id}>
        {x.spots.map(({ at: [cx, cy], pot }, i) => (
          <g key={i} data-hit={k ? `plant:${x.plant.id}:${i}` : undefined} className={k ? "cursor-move" : undefined}>
            {k && <circle cx={cx} cy={cy} r={Math.max(r, 15 / k)} fill="transparent" />}
            {pot && <circle cx={cx} cy={cy} r={270} fill="#c58a68" />}
            <circle cx={cx} cy={cy} r={r} fill={x.look.leaf} fillOpacity={soft ? 0.72 : 0.9} stroke={on ? POINT : "#4f6b45"} strokeWidth={on && k ? 3 / k : r * 0.06} strokeOpacity={on ? 1 : 0.6} />
            {colors.length ? Array.from({ length: 7 }, (_, j) => {
              const t = j * 0.8976 + cx, d = j ? r * 0.6 : 0;
              return <circle key={j} cx={cx + Math.cos(t) * d} cy={cy + Math.sin(t) * d} r={r * 0.17} fill={colors[j % colors.length]} />;
            }) : <circle cx={cx} cy={cy} r={Math.min(r * 0.14, 130)} fill="#7a5f45" />}
          </g>
        ))}
      </g>
    );
  });
}

export function ZoneShape({ zone, i, on, lawn, k }: { zone: Zone; i: number; on: boolean; /** 땅을 그리지 않은 집: 자리에 잔디를 깔아 보여요 */ lawn: boolean; k: number }) {
  return (
    <g>
      <polygon data-hit={`zone:${i}`} className={on && !zone.room ? "cursor-move" : "cursor-pointer"} points={pts(zone.poly)} fill={on ? POINT : lawn ? "#d5e8bd" : "#fff"} fillOpacity={on ? 0.16 : lawn ? 0.7 : 0.3} stroke={on ? POINT : "#5d7a4e"} strokeWidth={(on ? 2.5 : 1.5) / k} strokeDasharray={on ? undefined : `${6 / k} ${4 / k}`} strokeLinejoin="round" />
    </g>
  );
}
export function ZoneName({ zone, k }: { zone: Zone; k: number }) {
  // 맨 위 모서리(평평하면 윗변의 가운데)에 적어요
  const y = Math.min(...zone.poly.map((p) => p[1])), top = zone.poly.filter((p) => p[1] <= y + Math.max(0, 20 / k)), x = top.reduce((s, p) => s + p[0], 0) / top.length, s = 13 / k;
  return <text x={x} y={y - s * 0.45} fontSize={s} fontWeight={800} textAnchor="middle" fill="#15171c" stroke="#fff" strokeWidth={s * 0.28} strokeLinejoin="round" paintOrder="stroke" pointerEvents="none">{zoneName(zone)}</text>;
}
export const zoneName = (z: Zone) => z.name || "위치 안 적음";
export const ZoneCorners = ({ zone, k }: { zone: Zone; k: number }) =>
  zone.poly.map((p, i) => (
    <g key={i} data-hit={`corner:${i}`} className="cursor-move">
      <circle cx={p[0]} cy={p[1]} r={20 / k} fill="transparent" />
      <circle cx={p[0]} cy={p[1]} r={7.5 / k} fill="#fff" stroke={POINT} strokeWidth={3 / k} />
    </g>
  ));
