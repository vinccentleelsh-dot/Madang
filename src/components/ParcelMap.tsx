"use client";

import { useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { BaseTiles, type useBase } from "@/components/BaseTiles";
import type { Anchor, Box } from "@/lib/parcels";
import { cn } from "@/lib/util";

export type MapLot = { id: string; d: string; label: string; at: { x: number; y: number; size: number }; tone: string; text?: string; pressed?: boolean; aria: string };

/**
 * 필지를 눌러 고르는 지도. 한 손가락으로 옮기고 두 손가락이나 버튼으로 키워요.
 * view는 처음 한 번만 씁니다. 다시 맞추려면 key를 바꾸세요.
 */
export function ParcelMap({ lots, view, onPick, mapKey, at, base }: { lots: MapLot[]; view: Box; onPick: (id: string) => void; mapKey: string; at: Anchor; base: ReturnType<typeof useBase> }) {
  const [first] = useState(view);
  const [box, setBox] = useState(view);
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  /** 화면의 한 점(0~1)을 그대로 둔 채 키우거나 줄입니다 */
  const zoom = (by: number, fx = 0.5, fy = 0.5) =>
    setBox((b) => {
      const k = Math.min(Math.max(by, 20 / b.w), 3000 / b.w);
      return { x: b.x + b.w * fx * (1 - k), y: b.y + b.h * fy * (1 - k), w: b.w * k, h: b.h * k };
    });

  /** 화면 1px이 지도에서 몇 m인지와 그림의 여백 (preserveAspectRatio meet) */
  const scaleOf = () => {
    const r = svg.current!.getBoundingClientRect();
    return { r, k: Math.max(box.w / r.width, box.h / r.height) };
  };

  function move(e: React.PointerEvent) {
    const old = pointers.current.get(e.pointerId);
    if (!old) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    const { r, k } = scaleOf();
    pointers.current.set(e.pointerId, now);
    moved.current += Math.hypot(now.x - old.x, now.y - old.y);
    if (other) {
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 10 && after > 10) zoom(before / after, ((now.x + other.x) / 2 - r.left) / r.width, ((now.y + other.y) / 2 - r.top) / r.height);
    } else if (moved.current > 6) setBox((b) => ({ ...b, x: b.x - (now.x - old.x) * k, y: b.y - (now.y - old.y) * k }));
  }
  const end = (e: React.PointerEvent) => pointers.current.delete(e.pointerId);

  return (
    <div className="relative h-[58vh] min-h-80 overflow-hidden rounded-2xl bg-sand shadow-[inset_0_0_0_1px_rgb(40_36_28/0.08)]">
      <svg
        ref={svg}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        className="size-full touch-none select-none"
        role="group"
        aria-label="땅 지도"
        onPointerDown={(e) => {
          if (!pointers.current.size) moved.current = 0;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={end}
      >
        <BaseTiles key={base.base} mapKey={mapKey} base={base.base} box={box} at={at} onFail={base.fail} />
        {lots.map((l) => (
          <path
            key={l.id}
            d={l.d}
            fillRule="evenodd"
            className={cn("cursor-pointer outline-none [stroke-width:1.2px] [vector-effect:non-scaling-stroke] focus-visible:[stroke-width:3px]", l.tone, base.base !== "none" && "[fill-opacity:0.62]")}
            role="button"
            tabIndex={0}
            aria-label={l.aria}
            aria-pressed={l.pressed}
            onClick={() => moved.current <= 6 && onPick(l.id)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onPick(l.id);
            }}
          />
        ))}
        {lots.map((l) => (
          <text key={l.id} x={l.at.x} y={l.at.y} fontSize={l.at.size} textAnchor="middle" dominantBaseline="central" className={cn("pointer-events-none font-semibold", l.text ?? "fill-ink")} aria-hidden>
            {l.label}
          </text>
        ))}
      </svg>
      {base.base !== "none" && <p className="pointer-events-none absolute bottom-0 right-0 rounded-tl-lg bg-white/80 px-2 py-0.5 text-[11px] text-mute">배경 지도: 국토교통부 브이월드</p>}
      <div className="absolute right-3 top-3 flex flex-col gap-2">
        {[
          { icon: Plus, label: "크게", act: () => zoom(0.7) },
          { icon: Minus, label: "작게", act: () => zoom(1 / 0.7) },
          { icon: Maximize, label: "처음 크기로", act: () => setBox(first) },
        ].map(({ icon: Icon, label, act }) => (
          <button key={label} type="button" onClick={act} className="icon-tile tap size-10" aria-label={label}><Icon size={18} strokeWidth={2} aria-hidden /></button>
        ))}
      </div>
    </div>
  );
}
