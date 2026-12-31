"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Maximize, Plus } from "lucide-react";
import { areaOf, areaText, placesOf, type Floor, type HousePlan, type Pt, type Room } from "@/lib/housePlan";
import { layoutGarden, type GardenPlant } from "@/lib/gardenPlan";
import { totalArea } from "@/lib/housePlanEdit";
import { cn } from "@/lib/util";
import { Canvas } from "./Canvas";
import { PlantMarks, onFloorOf } from "./GardenSvg";
import type { PlanProduct } from "./PlanApp";
import { PlanSvg } from "./PlanSvg";

export const pointsOf = (plan: HousePlan, floor: Floor): Pt[] => {
  const inn = floor.rooms.filter((r) => !r.out).flatMap((r) => r.poly);
  // 마당이 아주 넓으면 집이 작아 보여서, 마당은 집 둘레만큼만 셈에 넣어요
  return [...(inn.length ? inn : floor.rooms.flatMap((r) => r.poly)), ...(floor.walls?.flatMap((w) => [w.a, w.b]) ?? []), ...(!inn.length && !floor.rooms.length ? (plan.ground ?? []) : [])];
};

export function FloorTabs({ plan, floor, onFloor, children }: { plan: HousePlan; floor: Floor; onFloor: (id: string) => void; children?: React.ReactNode }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 pc:mx-0 pc:flex-wrap pc:px-0">
      {plan.floors.map((f) => <button key={f.id} type="button" aria-pressed={f.id === floor.id} className={f.id === floor.id ? "chip-on" : "chip"} onClick={() => onFloor(f.id)}>{f.name}</button>)}
      {children}
    </div>
  );
}
export const FitButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label="그림을 화면에 맞추기" className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-white shadow-[var(--shadow-raised)] ring-1 ring-line"><Maximize size={17} strokeWidth={2} aria-hidden /></button>
);

type Props = { plan: HousePlan; plants: GardenPlant[]; floor: Floor; products: PlanProduct[]; onFloor: (id: string) => void; onChange: (p: HousePlan) => void; onEdit: () => void };

export function PlanViewer({ plan, plants, floor, products, onFloor, onChange, onEdit }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const room = floor.rooms.find((r) => r.id === sel);
  const total = totalArea(floor);
  const garden = useMemo(() => layoutGarden(plan, plants), [plan, plants]);
  return (
    <div className="space-y-3">
      <FloorTabs plan={plan} floor={floor} onFloor={onFloor} />
      <div className="space-y-4 pc:grid pc:grid-cols-[minmax(0,1fr)_340px] pc:items-start pc:gap-6 pc:space-y-0">
        <Canvas
          points={pointsOf(plan, floor)}
          fitKey={floor.id}
          label={`${floor.name} 평면 그림`}
          scrollPage
          className="card relative h-[min(58dvh,460px)] overflow-hidden pc:h-[clamp(420px,calc(100dvh-270px),680px)]"
          onTap={(hit) => setSel(hit.startsWith("room:") && hit.slice(5) !== sel ? hit.slice(5) : null)}
          overlay={(fit) => <FitButton onClick={fit} />}
        >
          {(v) => (
            <>
              <PlanSvg floor={floor} ground={plan.ground} selected={room?.id} k={v.k} />
              <g pointerEvents="none"><PlantMarks placed={garden.placed.filter((x) => onFloorOf(plan, x.zone) === floor.id)} /></g>
            </>
          )}
        </Canvas>
        {room ? (
          <RoomPanel key={room.id} room={room} floor={floor} products={products} onPlaces={(places) => onChange({ ...plan, floors: plan.floors.map((f) => (f.id === floor.id ? { ...f, rooms: f.rooms.map((r) => (r.id === room.id ? { ...r, places } : r)) } : f)) })} />
        ) : (
          <div className="card space-y-2 p-5">
            <h2 className="font-display text-[18px] font-extrabold">{floor.rooms.length ? "방을 눌러 보세요" : `${floor.name}은 아직 비어 있어요`}</h2>
            <p className="text-[14px] text-mute">{floor.rooms.length ? "그 방에 있는 제품과 자재가 여기에 나와요." : "고치기에서 방을 넣어 주세요."}</p>
            {total > 0 && !floor.walls && <p className="text-[14px]">{floor.name} 면적 <b>{areaText(total)}</b> <span className="text-[13px] text-mute">(벽 가운데 기준)</span></p>}
            {!floor.rooms.length && <button type="button" className="btn-primary" onClick={onEdit}>방 넣기</button>}
          </div>
        )}
      </div>
    </div>
  );
}

function RoomPanel({ room, floor, products, onPlaces }: { room: Room; floor: Floor; products: PlanProduct[]; onPlaces: (p: string[]) => void }) {
  const all = [...new Set(products.flatMap((p) => p.place?.trim() || []))].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
  const places = placesOf(room, floor.name, all);
  const groups = places.map((p) => ({ place: p, items: products.filter((x) => x.place?.trim() === p) })).filter((g) => g.items.length);
  return (
    <section className="card space-y-4 p-5" data-testid="room-panel" aria-label={room.name || "이름 없는 방"}>
      <div>
        <h2 className="font-display text-[20px] font-extrabold">{room.name || "이름 없는 방"}</h2>
        {!room.out && <p className="text-[13px] text-mute">{areaText(areaOf(room.poly))}</p>}
      </div>
      {groups.map((g) => (
        <div key={g.place}>
          <h3 className="mb-1 text-[13px] font-semibold text-mute">&lsquo;{g.place}&rsquo;에 기록한 제품 {g.items.length}개</h3>
          <ul className="divide-y divide-line">
            {g.items.map((p) => (
              <li key={p.id}>
                <Link href={`/products/${p.id}`} className="flex items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                    {(p.brand || p.model) && <span className="block truncate text-[13px] text-mute">{[p.brand, p.model].filter(Boolean).join(" · ")}</span>}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {!groups.length && <p className="text-[14px] text-mute">이 방으로 기록한 제품이 아직 없어요.</p>}
      <Link href={`/products/new?mode=quick&place=${encodeURIComponent(places[0] ?? room.name)}`} className="btn-soft w-full"><Plus size={16} strokeWidth={2} aria-hidden />이 방에 제품 기록하기</Link>
      {all.length > 0 && (
        <details className="border-t border-line pt-3" open={!groups.length}>
          <summary className="text-[13px] font-semibold text-mute">다른 이름으로 적은 제품 불러오기</summary>
          <p className="mb-2 mt-1.5 text-[13px] text-mute">제품 기록에 적은 공간 가운데 이 방에 해당하는 것을 골라 주세요.</p>
          <div className="flex flex-wrap gap-1.5">
            {all.map((p) => {
              const on = places.includes(p);
              return <button key={p} type="button" aria-pressed={on} className={cn(on ? "chip-on" : "chip")} onClick={() => onPlaces(on ? places.filter((x) => x !== p) : [...places, p])}>{p}</button>;
            })}
          </div>
        </details>
      )}
    </section>
  );
}
