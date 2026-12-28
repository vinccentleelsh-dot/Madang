"use client";

import Link from "next/link";
import { BasePicker, BaseTiles, useBase } from "@/components/BaseTiles";
import { labelAt, pad, pathOf, unpackRings, type ComplexMap as MapData } from "@/lib/parcels";
import { cn } from "@/lib/util";

type Unit = { id: string; lotNo: string; occupied: boolean };

/** 저장한 단지 배치도. 땅을 누르면 그 번지로 찾아 줍니다. home은 단지 첫 화면용: 낮게 그리고, 누르면 세대 화면 맨 위로 갑니다. */
export function ComplexMap({ map, units, mine, found, mapKey, home = false }: { map: MapData; units: Unit[]; mine: string | null; found: string[] | null; mapKey: string | null; home?: boolean }) {
  const at = mapKey && map.at ? { ...map.at, perMeter: 10 } : null;
  const state = useBase(at ? "map" : "none");
  const on = state.base !== "none";
  const byId = new Map(units.map((u) => [u.id, u]));
  const view = pad({ x: 0, y: 0, w: map.w, h: map.h }, Math.max(map.w, map.h) * 0.015);
  const lots = map.lots.map((l) => {
    const rings = unpackRings(l.rings);
    const unit = l.unitId ? byId.get(l.unitId) : undefined;
    return { rings, unit, d: pathOf(rings), name: unit ? unit.lotNo || l.name : l.common ? l.name : "" };
  });
  return (
    <figure className="space-y-2 rounded-[var(--radius-card)] bg-sand p-3 pc:p-4">
      {at && <BasePicker state={state} />}
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className={cn("w-full rounded-xl", home ? "max-h-[52vh]" : "max-h-[70vh]")} role="group" aria-label="단지 배치도">
        {at && <BaseTiles key={state.base} mapKey={mapKey!} base={state.base} box={view} at={at} onFail={state.fail} />}
        {lots.map(({ rings, unit, d, name }, i) => {
          const at = labelAt(rings, name || "0");
          const me = unit && unit.id === mine;
          const dim = found && unit && !found.includes(unit.id);
          const shape = (
            <>
              <path
                d={d}
                fillRule="evenodd"
                className={cn(
                  "[stroke-width:1.2px] [vector-effect:non-scaling-stroke]",
                  !unit ? "fill-[#e2e5ea] stroke-white" : me ? "fill-point stroke-white" : unit.occupied ? "fill-ink stroke-white" : "fill-white stroke-faint",
                  on && !me && "[fill-opacity:0.62]",
                  dim && "opacity-25",
                )}
              />
              {name && <text x={at.x} y={at.y} fontSize={at.size} textAnchor="middle" dominantBaseline="central" className={cn("font-bold", me || unit?.occupied ? "fill-white" : "fill-mute", dim && "opacity-40")}>{name}</text>}
            </>
          );
          return unit ? (
            <Link key={i} href={`/complex/units?unit=${unit.id}`} scroll={home} aria-label={`${name}번지, ${me ? "우리 집" : unit.occupied ? "입주" : "미입주"}`}>{shape}</Link>
          ) : (
            <g key={i} aria-hidden>{shape}</g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[12px] text-mute">
        {mine && <Key tone="fill-point">우리 집</Key>}
        <Key tone="fill-ink">입주</Key>
        <Key tone="fill-white stroke-faint">미입주</Key>
        <Key tone="fill-[#d5d9e0]">길·공용</Key>
        <span className="ml-auto">{on ? "지도와 땅 모양: 국토교통부 브이월드" : "땅 모양: 국토교통부 연속지적도"}</span>
      </figcaption>
    </figure>
  );
}

function Key({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className="flex items-center gap-1.5"><svg viewBox="0 0 10 10" className="size-3" aria-hidden><rect x=".5" y=".5" width="9" height="9" rx="2" className={tone} /></svg>{children}</span>;
}
