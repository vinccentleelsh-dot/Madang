"use client";

import { useState } from "react";
import { MAX_ZOOM, tilesFor, type Anchor, type Box } from "@/lib/parcels";

export type Base = "map" | "photo" | "none";
export const BASES: { value: Base; label: string }[] = [
  { value: "map", label: "지도" },
  { value: "photo", label: "위성사진" },
  { value: "none", label: "땅 모양만" },
];
const LAYERS = { map: ["Base", "png"], photo: ["Satellite", "jpeg"] } as const;

/** 배경 고르기 상태. 타일이 하나도 안 열리면(키에 WMTS가 없거나 해외 접속) 땅 모양만 그리고 알립니다. */
export function useBase(first: Base) {
  const [base, setBase] = useState<Base>(first);
  const [failed, setFailed] = useState(false);
  return {
    base: failed ? ("none" as Base) : base,
    failed,
    pick: (b: Base) => {
      setFailed(false);
      setBase(b);
    },
    fail: () => setFailed(true),
  };
}

export function BasePicker({ state }: { state: ReturnType<typeof useBase> }) {
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="지도 배경">
        {BASES.map((b) => (
          <button key={b.value} type="button" aria-pressed={state.base === b.value} className={state.base === b.value ? "chip-on" : "chip"} onClick={() => state.pick(b.value)}>{b.label}</button>
        ))}
      </div>
      {state.failed && <p className="mt-2 text-[12px] text-mute">배경 지도를 불러오지 못해서 땅 모양만 보여 드려요.</p>}
    </div>
  );
}

/**
 * 브이월드 배경 지도 타일 (svg 안에 넣어 쓰세요). 브라우저가 브이월드에서 바로 받고 서버에는 저장하지 않습니다.
 * 쓰는 화면에는 '배경 지도: 국토교통부 브이월드' 출처를 꼭 적어 주세요.
 */
export function BaseTiles({ mapKey, base, box, at, onFail }: { mapKey: string; base: Base; box: Box; at: Anchor; onFail: () => void }) {
  const [loaded, setLoaded] = useState(false);
  if (base === "none") return null;
  const [layer, ext] = LAYERS[base];
  return (
    <g aria-hidden>
      {tilesFor(box, at, MAX_ZOOM).map((t) => (
        <image
          key={`${layer}/${t.z}/${t.row}/${t.col}`}
          href={`https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(mapKey)}/${layer}/${t.z}/${t.row}/${t.col}.${ext}`}
          x={t.x}
          y={t.y}
          width={t.w}
          height={t.h}
          preserveAspectRatio="none"
          onLoad={() => setLoaded(true)}
          onError={() => !loaded && onFail()}
        />
      ))}
    </g>
  );
}
