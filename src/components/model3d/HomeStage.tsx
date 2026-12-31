"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { lotsOf, type ComplexModel } from "@/lib/complexModel";
import type { ComplexMap } from "@/lib/parcels";
import type { ModelUnit } from "./ModelView";
import type { View } from "./scene";
import { MODEL_BOX } from "./size";
import { Stage } from "./Stage";

/** 단지 첫 화면에 바로 보이는 3D 모형. 햇빛과 화면 가득 보기는 '크게 보기'에 있어요 */
export function HomeStage({ map, units, mine, model }: { map: ComplexMap; units: ModelUnit[]; mine: string | null; model: ComplexModel }) {
  const data = useMemo(() => ({ map, units, mine, model }), [map, units, mine, model]);
  const lots = useMemo(() => lotsOf(map, units, model), [map, units, model]);
  const [selected, setSelected] = useState<number | null>(null);
  const [look, setLook] = useState<{ to: View; n: number }>();
  const lot = selected === null ? undefined : lots[selected];
  const unit = lot?.unitId ? units.find((u) => u.id === lot.unitId) : undefined;
  const go = (to: View) => {
    setLook((l) => ({ to, n: (l?.n ?? 0) + 1 }));
    setSelected(to === "home" ? lots.findIndex((l) => l.unitId === mine) : null);
  };
  return (
    <div>
      <div className="relative">
        <Stage data={data} selected={selected} onPick={setSelected} month={3} hour={11} labels look={look} inPage className={MODEL_BOX} />
        <div className="absolute right-3 top-3 flex gap-1 rounded-full bg-white p-1 shadow-[0_2px_12px_rgb(0_0_0/0.14)]" role="group" aria-label="보는 자리">
          <button type="button" className="chip" onClick={() => go("all")}>전체</button>
          {mine !== null && lots.some((l) => l.unitId === mine) && <button type="button" className="chip" onClick={() => go("home")}>우리 집</button>}
        </div>
      </div>
      <div className="flex min-h-[52px] items-center gap-3 pt-2 text-[14px]" aria-live="polite">
        {lot ? (
          <>
            <p className="min-w-0 flex-1 text-[15px]">
              <b>{unit ? `${lot.name || unit.road || "번지 없음"}${lot.name ? "번지" : ""}${unit.id === mine ? " · 우리 집" : ""}` : lot.name || "길·공용 땅"}</b>
              <span className="text-mute"> {unit && `${unit.occupied ? "입주" : "미입주"} · `}{lot.m2.toLocaleString()}㎡ ({Math.round(lot.m2 / 3.3058)}평)</span>
            </p>
            {unit && <Link href={`/complex/units?unit=${unit.id}`} className="chip shrink-0">이 집 정보</Link>}
          </>
        ) : (
          <p className="text-mute">옆으로 끌면 돌아가고, 땅을 누르면 번지와 넓이가 나와요.</p>
        )}
      </div>
    </div>
  );
}
