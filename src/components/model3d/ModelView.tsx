"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { lotsOf, placeOf, sunAt, type ComplexModel } from "@/lib/complexModel";
import type { ComplexMap } from "@/lib/parcels";
import type { View } from "./scene";
import { Stage } from "./Stage";

export type ModelUnit = { id: string; lotNo: string; occupied: boolean; road: string };
const SEASONS = [
  { month: 6, label: "여름" },
  { month: 3, label: "봄·가을" },
  { month: 12, label: "겨울" },
];
const clock = (h: number) => `${h < 12 ? "오전" : h < 13 ? "낮" : "오후"} ${h >= 13 ? Math.floor(h) - 12 : Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/** 단지 3D 모형 보기 */
export function ModelView({ map, units, mine, model }: { map: ComplexMap; units: ModelUnit[]; mine: string | null; model: ComplexModel }) {
  const data = useMemo(() => ({ map, units, mine, model }), [map, units, mine, model]);
  const lots = useMemo(() => lotsOf(map, units, model), [map, units, model]);
  const [selected, setSelected] = useState<number | null>(null);
  const [look, setLook] = useState<{ to: View; n: number }>();
  const [labels, setLabels] = useState(true);
  const [month, setMonth] = useState(3);
  const [hour, setHour] = useState(11);
  const go = (to: View) => {
    setLook((l) => ({ to, n: (l?.n ?? 0) + 1 }));
    setSelected(to === "home" ? lots.findIndex((l) => l.unitId === mine) : null);
  };
  const lot = selected === null ? undefined : lots[selected];
  const unit = lot?.unitId ? units.find((u) => u.id === lot.unitId) : undefined;
  const dark = sunAt(month, 21, hour, placeOf(map)).up <= 0;
  const hasHome = mine !== null && lots.some((l) => l.unitId === mine);
  const hilly = lots.some((l) => l.h !== lots[0].h);

  return (
    <div className="space-y-4 pc:grid pc:grid-cols-[minmax(0,1fr)_320px] pc:gap-x-8 pc:space-y-0">
      <Stage data={data} selected={selected} onPick={setSelected} month={month} hour={hour} labels={labels} look={look} className="h-[56vh] min-h-[340px] pc:h-[68vh]" />
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="보는 자리">
          <button type="button" className="chip" onClick={() => go("all")}>전체</button>
          {hasHome && <button type="button" className="chip" onClick={() => go("home")}>우리 집</button>}
          <button type="button" className="chip" onClick={() => go("top")}>위에서</button>
          <button type="button" className={labels ? "chip-on" : "chip"} aria-pressed={labels} onClick={() => setLabels(!labels)}>번지</button>
        </div>
        {lot ? (
          <section className="card space-y-3 p-4" aria-live="polite">
            <div className="flex items-start justify-between">
              <p className="font-display text-[20px] font-extrabold">{unit ? `${lot.name || unit.road || "번지 없음"}${lot.name ? "번지" : ""}${unit.id === mine ? " · 우리 집" : ""}` : lot.name || "길·공용 땅"}</p>
              <button type="button" onClick={() => setSelected(null)} className="-mr-2 -mt-2 grid size-10 place-items-center rounded-full hover:bg-sand active:bg-sand" aria-label="닫기"><X size={20} strokeWidth={2} aria-hidden /></button>
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[15px]">
              {unit && <Row k="지금" v={unit.occupied ? "입주" : "미입주"} />}
              {unit?.road && <Row k="도로명" v={unit.road} />}
              <Row k="넓이" v={`${lot.m2.toLocaleString()}㎡ (${Math.round(lot.m2 / 3.3058)}평)`} />
              {hilly && !lot.common && <Row k="땅 높이" v={`${lot.h.toFixed(1)}m`} />}
            </dl>
            {lot.auto && <p className="text-[13px] text-mute">집 모양은 땅 크기에 맞춰 넣은 것이라 실제와 달라요.</p>}
            {unit && <Link href={`/complex/units?unit=${unit.id}`} className="btn-soft w-full">이 집 정보</Link>}
          </section>
        ) : (
          <p className="text-[14px] text-mute">끌면 돌아가고, 두 손가락이나 휠로 키워요. 땅을 누르면 번지와 넓이가 나와요.</p>
        )}
        <section className="space-y-2">
          <p className="font-bold">햇빛</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="계절">
            {SEASONS.map((s) => <button key={s.month} type="button" className={month === s.month ? "chip-on" : "chip"} aria-pressed={month === s.month} onClick={() => setMonth(s.month)}>{s.label}</button>)}
          </div>
          <label className="flex items-center gap-3 text-[15px]">
            <output className="w-[76px] shrink-0 font-bold tabular-nums">{dark ? "해 진 때" : clock(hour)}</output>
            <input type="range" min={6} max={20} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-ink" aria-label="시각" />
          </label>
          <p className="text-[13px] text-mute">집 높이와 창은 어림이라 그림자는 참고로만 봐 주세요.</p>
        </section>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <><dt className="text-mute">{k}</dt><dd className="font-semibold">{v}</dd></>;
}
