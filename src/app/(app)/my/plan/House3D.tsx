"use client";

import { useEffect, useRef, useState } from "react";
import { isEmpty, type HousePlan } from "@/lib/housePlan";
import { Notice } from "@/components/ui";
import { createScene, type HouseScene } from "./scene";

export function House3D({ plan }: { plan: HousePlan }) {
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null), scene = useRef<HouseScene | null>(null);
  const [view, setView] = useState("all");
  const [broken, setBroken] = useState(false);
  const empty = isEmpty(plan);

  useEffect(() => {
    if (empty) return;
    try {
      scene.current = createScene(canvas.current!, labels.current!);
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 이 기기가 입체를 못 그리는지는 만들어 봐야 알아요
      setBroken(true);
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [empty]);
  useEffect(() => scene.current?.show(plan, view), [plan, view, empty]);

  if (empty) return <Notice>아직 그린 방이 없어요. &lsquo;고치기&rsquo;에서 방을 넣으면 여기에 입체로 세워져요.</Notice>;
  if (broken) return <Notice>이 기기나 브라우저에서는 입체 그림을 그릴 수 없어요. 다른 브라우저로 열어 보세요.</Notice>;
  return (
    <div className="space-y-3">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 pc:mx-0 pc:px-0">
        {[{ id: "all", name: "집 전체" }, ...[...plan.floors].reverse()].map((f) => <button key={f.id} type="button" aria-pressed={view === f.id} className={view === f.id ? "chip-on" : "chip"} onClick={() => setView(f.id)}>{f.name}</button>)}
      </div>
      <div className="card relative h-[min(64dvh,560px)] overflow-hidden pc:h-[clamp(420px,calc(100dvh-270px),760px)]">
        <canvas ref={canvas} className="size-full touch-none" role="img" aria-label="우리 집 입체 그림" data-testid="house-3d" />
        <div ref={labels} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden text-[12px] font-bold [&>span]:absolute [&>span]:left-0 [&>span]:top-0 [&>span]:whitespace-nowrap [&>span]:rounded-md [&>span]:bg-white/85 [&>span]:px-1.5 [&>span]:py-0.5" />
      </div>
      <p className="text-[13px] text-mute">한 손가락으로 돌리고, 두 손가락으로 벌리거나 밀어요. PC에서는 끌어서 돌리고 휠로 크게 봐요.</p>
    </div>
  );
}
