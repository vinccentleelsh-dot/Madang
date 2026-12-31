"use client";

import { useEffect, useRef, useState } from "react";
import type { GardenPlant } from "@/lib/gardenPlan";
import { isEmpty, type HousePlan } from "@/lib/housePlan";
import { Notice } from "@/components/ui";
import { cn } from "@/lib/util";
import { createScene, type HouseScene } from "./scene";

/** 입체 그림이 들어갈 칸. 모양과 크기는 className으로 */
export function HouseCanvas({ plan, plants, view = "all", inPage = false, className }: { plan: HousePlan; plants: GardenPlant[]; view?: string; inPage?: boolean; className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null), scene = useRef<HouseScene | null>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    try {
      scene.current = createScene(canvas.current!, labels.current!, { inPage });
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 이 기기가 입체를 못 그리는지는 만들어 봐야 알아요
      setBroken(true);
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [inPage]);
  useEffect(() => scene.current?.show(plan, view, plants), [plan, plants, view, inPage]);

  if (broken) return <Notice>이 기기나 브라우저에서는 입체 그림을 그릴 수 없어요. 다른 브라우저로 열어 보세요.</Notice>;
  return (
    <div className={cn("card relative overflow-hidden", className)}>
      <canvas ref={canvas} className={cn("size-full", !inPage && "touch-none")} role="img" aria-label="우리 집 입체 그림" data-testid="house-3d" />
      <div ref={labels} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden text-[12px] font-bold [&>span]:absolute [&>span]:left-0 [&>span]:top-0 [&>span]:whitespace-nowrap [&>span]:rounded-md [&>span]:bg-white/85 [&>span]:px-1.5 [&>span]:py-0.5" />
    </div>
  );
}

export function House3D({ plan, plants }: { plan: HousePlan; plants: GardenPlant[] }) {
  const [view, setView] = useState("all");
  if (isEmpty(plan)) return <Notice>아직 그린 방이 없어요. &lsquo;고치기&rsquo;에서 방을 넣으면 여기에 입체로 세워져요.</Notice>;
  return (
    <div className="space-y-3">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 pc:mx-0 pc:px-0">
        {[{ id: "all", name: "집 전체" }, ...[...plan.floors].reverse()].map((f) => <button key={f.id} type="button" aria-pressed={view === f.id} className={view === f.id ? "chip-on" : "chip"} onClick={() => setView(f.id)}>{f.name}</button>)}
      </div>
      <HouseCanvas plan={plan} plants={plants} view={view} className="h-[min(64dvh,560px)] pc:h-[clamp(420px,calc(100dvh-270px),760px)]" />
      <p className="text-[13px] text-mute">한 손가락으로 돌리고, 두 손가락으로 벌리거나 밀어요. PC에서는 끌어서 돌리고 휠로 크게 봐요.</p>
    </div>
  );
}
