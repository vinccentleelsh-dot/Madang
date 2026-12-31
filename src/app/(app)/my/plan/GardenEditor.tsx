"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Box, X } from "lucide-react";
import { bareZone, layoutGarden, linePlant, lookOf, movePlant, moveZone, moveZoneCorner, resetPlant, sizePlant, type GardenPlant, type Layout, type Placed } from "@/lib/gardenPlan";
import type { HousePlan, Pt } from "@/lib/housePlan";
import { cn } from "@/lib/util";
import { Canvas, type Grab } from "./Canvas";
import { Pick } from "./fields";
import { PlantMarks, ZoneCorners, ZoneName, ZoneShape, groundFloor, onFloorOf, zoneName } from "./GardenSvg";
import { PlanSvg } from "./PlanSvg";
import { FitButton, FloorTabs, pointsOf } from "./PlanViewer";

type Sel = { t: "plant"; id: string } | { t: "zone"; name: string };
const SIZES = [{ value: 0.7, label: "작게" }, { value: 1, label: "보통" }, { value: 1.4, label: "크게" }, { value: 1.9, label: "아주 크게" }];
const Dot = ({ x }: { x: Placed }) => <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full" style={{ background: x.look.leaf }}><span className="size-2.5 rounded-full" style={{ background: x.look.bloom === "mix" ? "#ef6f86" : (x.look.bloom ?? "#7a5f45") }} /></span>;

type Props = { plan: HousePlan; plants: GardenPlant[]; onChange: (p: HousePlan) => void; on3D: () => void };

/** 식물 기록장의 나무와 꽃을 그림의 땅에 놓고 자리를 맞추는 화면 */
export function GardenEditor({ plan: saved, plants, onChange, on3D }: Props) {
  const [floorId, setFloorId] = useState(() => groundFloor(saved).id);
  const [sel, setSel] = useState<Sel | null>(null);
  const [group, setGroup] = useState(false);
  const [lining, setLining] = useState(false);
  const [line, setLine] = useState<[Pt, Pt] | null>(null);
  const [draft, setDraft] = useState<HousePlan | null>(null);
  const plan = draft ?? saved;
  const garden = useMemo(() => layoutGarden(plan, plants), [plan, plants]);
  // 끌 때는 늘 끌기 시작한 때의 그림에서 다시 셈해요
  const base = useMemo(() => layoutGarden(saved, plants), [saved, plants]);

  if (!base.placed.length) {
    return (
      <div className="card space-y-3 p-5">
        <h2 className="font-display text-[18px] font-extrabold">{plants.length ? "모형에 세울 식물이 없어요" : "식물 기록장이 비어 있어요"}</h2>
        <p className="text-[14px] text-mute">{plants.length ? "잔디처럼 땅을 덮는 식물은 세우지 않아요. 나무나 꽃을 기록장에 적으면 여기에 나와요." : "나무와 꽃을 위치, 수량과 함께 적으면 우리 집 모형에 저절로 세워져요."}</p>
        <Link href="/my/garden/plants" className="btn-primary">식물 적으러 가기</Link>
      </div>
    );
  }

  const floors = saved.floors.filter((f) => f === groundFloor(saved) || base.zones.some((z) => z.floor === f.id));
  const floor = floors.find((f) => f.id === floorId) ?? floors[0];
  const here = (l: Layout) => ({ zones: l.zones.filter((z) => onFloorOf(saved, z) === floor.id), placed: l.placed.filter((x) => onFloorOf(saved, x.zone) === floor.id) });
  const now = here(garden);
  const plant = sel?.t === "plant" ? garden.placed.find((x) => x.plant.id === sel.id) : undefined;
  const zone = sel?.t === "zone" ? now.zones.find((z) => z.name === sel.name) : undefined;
  const hidden = plants.filter((p) => !lookOf(p));

  const pick = (s: Sel | null) => {
    setSel(s);
    setLining(false);
    if (s?.t === "plant" && !(sel?.t === "plant" && sel.id === s.id)) setGroup(false);
  };
  const choose = (x: Placed) => {
    setFloorId(onFloorOf(saved, x.zone));
    pick({ t: "plant", id: x.plant.id });
  };
  const drag = (next: (dx: number, dy: number, at: Pt) => HousePlan): Grab => {
    let last = saved;
    return {
      move: (dx, dy, at) => setDraft((last = next(dx, dy, at))),
      end: (done) => {
        setDraft(null);
        if (done) onChange(last);
      },
    };
  };
  function grab(hit: string, start: Pt): Grab | null {
    const old = sel?.t === "plant" ? base.placed.find((x) => x.plant.id === sel.id) : undefined;
    if (lining && old) {
      let to: Pt | null = null;
      return {
        move: (_x, _y, at) => setLine([start, (to = at)]),
        end: (done) => {
          setLine(null);
          if (!done || !to) return;
          onChange(linePlant(saved, base, old, start, to));
          setLining(false);
        },
      };
    }
    const [t, id, i] = hit.split(":");
    if (t === "plant") {
      const x = base.placed.find((p) => p.plant.id === id);
      if (!x) return null;
      const all = group && sel?.t === "plant" && sel.id === id, g = drag((dx, dy) => movePlant(saved, base, x, all ? "all" : Number(i), dx, dy));
      return { ...g, move: (dx, dy, at) => { if (!(sel?.t === "plant" && sel.id === id)) pick({ t: "plant", id }); g.move(dx, dy, at); } };
    }
    const z = sel?.t === "zone" ? base.zones.find((q) => q.name === sel.name) : undefined;
    if (!z || z.room) return null;
    if (t === "corner") return drag((dx, dy) => moveZoneCorner(saved, base, z, Number(id), [z.poly[Number(id)][0] + dx, z.poly[Number(id)][1] + dy]));
    if (t === "zone" && now.zones[Number(id)]?.name === z.name) return drag((dx, dy) => moveZone(saved, base, z, dx, dy));
    return null;
  }
  function tap(hit: string) {
    if (lining) return;
    const [t, id] = hit.split(":");
    if (t === "plant") pick({ t: "plant", id });
    else if (t === "zone") pick({ t: "zone", name: now.zones[Number(id)].name });
    else if (t !== "corner") pick(null);
  }

  const hint = lining ? `그림에서 '${plant?.plant.name}'을 심은 줄을 따라 쭉 그어 주세요.` : "";
  const start = here(base);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {floors.length > 1 ? <FloorTabs plan={{ ...saved, floors }} floor={floor} onFloor={(id) => { setFloorId(id); pick(null); }} /> : <span />}
        <button type="button" className="chip" onClick={on3D}><Box size={15} aria-hidden />입체로 보기</button>
      </div>
      <div className="space-y-3 pc:grid pc:grid-cols-[minmax(0,1fr)_340px] pc:items-start pc:gap-6 pc:space-y-0">
        <div className="max-pc:sticky max-pc:top-14 max-pc:z-10">
          <Canvas
            points={[...pointsOf(saved, floor), ...start.zones.flatMap((z) => z.poly), ...start.placed.flatMap((x) => x.spots.map((s) => s.at))]}
            fitKey={`garden:${floor.id}`}
            label={`${floor.name} 정원 그림`}
            steady
            className={cn("card relative h-[min(50dvh,480px)] overflow-hidden pc:h-[clamp(420px,calc(100dvh-270px),680px)]", lining && "cursor-crosshair")}
            onTap={tap}
            onGrab={grab}
            overlay={(fit) => <FitButton onClick={fit} />}
          >
            {(v) => (
              <>
                <PlanSvg floor={floor} ground={saved.ground} k={v.k} />
                {now.zones.map((z, i) => <ZoneShape key={z.name} zone={z} i={i} on={zone === z} lawn={bareZone(saved, z)} k={v.k} />)}
                <PlantMarks placed={now.placed} picked={plant?.plant.id} k={v.k} />
                {now.zones.map((z) => <ZoneName key={z.name} zone={z} k={v.k} />)}
                {zone && !zone.room && <ZoneCorners zone={zone} k={v.k} />}
                {line && <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} stroke="#ff5b2e" strokeWidth={4 / v.k} strokeLinecap="round" pointerEvents="none" />}
              </>
            )}
          </Canvas>
          {hint && (
            <div className="solid-card absolute inset-x-3 bottom-3 flex items-center gap-2 py-2.5 pl-4 pr-2 text-[13px] pc:static pc:mt-3 pc:text-[14px]">
              <span role="status" className="flex-1 leading-snug">{hint}</span>
              <button type="button" aria-label="줄 긋기 그만하기" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-white/15" onClick={() => setLining(false)}><X size={18} aria-hidden /></button>
            </div>
          )}
        </div>
        {plant ? (
          <section className="card space-y-4 p-4" data-testid="plant-panel" aria-label={`고른 식물 ${plant.plant.name}`}>
            <div className="flex items-center gap-2">
              <h2 className="font-display min-w-0 flex-1 truncate text-[18px] font-extrabold">{plant.plant.name}</h2>
              <button type="button" className="chip" onClick={() => pick(null)}>다 했어요</button>
            </div>
            <p className="text-[13px] text-mute">{[zoneName(plant.zone), plant.plant.quantity].filter(Boolean).join(" · ")}. 그림에서 끌면 옮겨져요.</p>
            {plant.spots.length > 1 && (
              <>
                <Pick label="끌 때" value={group ? 1 : 0} options={[{ value: 0, label: "하나씩 옮기기" }, { value: 1, label: "모두 함께 옮기기" }]} onPick={(v) => { setGroup(v === 1); setLining(false); }} />
                <button type="button" aria-pressed={lining} className="btn-soft w-full" onClick={() => setLining(!lining)}>줄을 그어 나란히 심기</button>
              </>
            )}
            <Pick label="크기" value={SIZES.find((s) => s.value === plant.s)?.value} options={SIZES} onPick={(s) => s && onChange(sizePlant(saved, base, plant, s))} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
              {plant.moved && <button type="button" className="chip" onClick={() => onChange(resetPlant(saved, base, plant))}>처음 자리로</button>}
              <Link href={`/my/garden/plants/${plant.plant.id}`} className="font-semibold">기록장 보기 ›</Link>
            </div>
          </section>
        ) : zone ? (
          <section className="card space-y-3 p-4" data-testid="zone-panel" aria-label={`고른 자리 ${zoneName(zone)}`}>
            <div className="flex items-center gap-2">
              <h2 className="font-display min-w-0 flex-1 truncate text-[18px] font-extrabold">{zoneName(zone)}</h2>
              <button type="button" className="chip" onClick={() => pick(null)}>다 했어요</button>
            </div>
            <p className="text-[13px] text-mute">{zone.room ? "그림에 그려 둔 자리를 그대로 써요. 모양은 ‘고치기’에서 바꿀 수 있어요." : "안쪽을 끌면 자리가 옮겨지고, 동그란 점을 끌면 모양이 바뀌어요. 아직 손대지 않은 식물은 자리에 맞춰 다시 놓여요."}</p>
            <PlantList list={now.placed.filter((x) => x.zone.name === zone.name)} onPick={choose} />
          </section>
        ) : (
          <section className="card space-y-4 p-4" data-testid="garden-list">
            <div>
              <h2 className="font-display text-[18px] font-extrabold">우리 집 나무와 꽃</h2>
              <p className="mt-1 text-[13px] text-mute">기록장에 적은 위치를 보고 대략 놓았어요. 실제와 다르면 점선으로 그린 자리를 먼저 옮기고, 나무와 꽃을 끌어서 맞춰 주세요.</p>
            </div>
            {garden.zones.map((z) => (
              <div key={z.name}>
                <button type="button" className="mb-1 text-[13px] font-semibold text-mute underline decoration-line underline-offset-2" onClick={() => { setFloorId(onFloorOf(saved, z)); pick({ t: "zone", name: z.name }); }}>{zoneName(z)}</button>
                <PlantList list={garden.placed.filter((x) => x.zone === z)} onPick={choose} />
              </div>
            ))}
            {hidden.length > 0 && <p className="text-[13px] text-mute">{hidden.map((p) => p.name).join(", ")}: 땅을 덮는 식물이라 세우지 않아요.</p>}
            <Link href="/my/garden/plants" className="inline-block text-[13px] font-semibold">기록장에 식물 더하기 ›</Link>
          </section>
        )}
      </div>
    </div>
  );
}

function PlantList({ list, onPick }: { list: Placed[]; onPick: (x: Placed) => void }) {
  return (
    <ul className="divide-y divide-line">
      {list.map((x) => (
        <li key={x.plant.id}>
          <button type="button" className="flex w-full items-center gap-2.5 py-2 text-left" onClick={() => onPick(x)}>
            <Dot x={x} />
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{x.plant.name}</span>
            {x.plant.quantity && <span className="shrink-0 text-[13px] text-mute">{x.plant.quantity}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
