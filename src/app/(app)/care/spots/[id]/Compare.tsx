"use client";

import { useEffect, useState } from "react";
import { onePerYear, type SpotPhoto } from "@/lib/gardenPhoto";
import { cn } from "@/lib/util";

const src = (p: SpotPhoto) => `/api/images/${p.imageId}`;
const label = (d: string) => `${d.slice(0, 4)}.${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;

function Tag({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("pointer-events-none absolute rounded-lg bg-black/55 px-2 py-1 text-[12px] font-semibold text-white", className)}>{children}</span>;
}

export function Compare({ photos, initial }: { photos: SpotPhoto[]; initial: [string, string] }) {
  const [mode, setMode] = useState<"slide" | "side" | "flip">("slide");
  const [aId, setA] = useState(initial[0]);
  const [bId, setB] = useState(initial[1]);
  const [pos, setPos] = useState(50);
  const [aspect, setAspect] = useState(4 / 3);
  const a = photos.find((p) => p.id === aId) ?? photos[0];
  const b = photos.find((p) => p.id === bId) ?? photos[photos.length - 1];
  const reel = onePerYear(photos, b.takenOn);
  const [i, setI] = useState(reel.length - 1);
  const [playing, setPlaying] = useState(false);
  const cur = reel[Math.min(i, reel.length - 1)];

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setI((x) => (x + 1) % reel.length), 1200);
    return () => clearInterval(t);
  }, [playing, reel.length]);

  const frame = { aspectRatio: String(aspect) };
  const onLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
    if (w && h) setAspect(w / h);
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {([["slide", "밀어서 비교"], ["side", "나란히"], ["flip", "해마다 넘겨 보기"]] as const).map(([k, t]) => (
          <button key={k} type="button" onClick={() => { setMode(k); setPlaying(false); }} className={cn(mode === k ? "chip-on" : "chip", "flex-1 justify-center")}>
            {t}
          </button>
        ))}
      </div>

      {mode !== "flip" && (
        <div className="grid grid-cols-2 gap-2">
          {([["이전", aId, setA], ["이후", bId, setB]] as const).map(([t, v, set]) => (
            <label key={t} className="block">
              <span className="label !mb-1">{t}</span>
              <select value={v} onChange={(e) => set(e.target.value)} className="input !py-2">
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>{label(p.takenOn)}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}

      {mode === "slide" && (
        <div className="relative select-none overflow-hidden rounded-2xl bg-sand" style={frame}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src(a)} alt={`${label(a.takenOn)} 사진`} className="absolute inset-0 size-full object-cover" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src(b)} alt={`${label(b.takenOn)} 사진`} onLoad={onLoad} className="absolute inset-0 size-full object-cover" style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }}>
            <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-1.5 py-1 text-[12px] shadow">◀▶</span>
          </div>
          <Tag className="bottom-2 left-2">{label(a.takenOn)}</Tag>
          <Tag className="bottom-2 right-2">{label(b.takenOn)}</Tag>
          <input
            type="range"
            min={0}
            max={100}
            value={pos}
            onChange={(e) => setPos(Number(e.target.value))}
            aria-label="비교 위치"
            className="absolute inset-0 size-full cursor-ew-resize opacity-0"
          />
        </div>
      )}

      {mode === "side" && (
        <div className="grid grid-cols-2 gap-2">
          {[a, b].map((p, k) => (
            <div key={k} className="relative overflow-hidden rounded-xl bg-sand" style={frame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src(p)} alt={`${label(p.takenOn)} 사진`} onLoad={k === 1 ? onLoad : undefined} className="size-full object-cover" />
              <Tag className="bottom-1.5 left-1.5">{label(p.takenOn)}</Tag>
            </div>
          ))}
        </div>
      )}

      {mode === "flip" && cur && (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-2xl bg-sand" style={frame}>
            {reel.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={p.id}
                src={src(p)}
                alt={`${p.takenOn.slice(0, 4)}년 사진`}
                onLoad={p.id === reel[reel.length - 1].id ? onLoad : undefined}
                className={cn("absolute inset-0 size-full object-cover transition-opacity duration-500", p.id === cur.id ? "opacity-100" : "opacity-0")}
              />
            ))}
            <Tag className="left-2 top-2 !text-[18px]">{cur.takenOn.slice(0, 4)}년</Tag>
            {cur.memo && <Tag className="bottom-2 left-2 max-w-[85%] truncate !font-normal">{cur.memo}</Tag>}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-ghost !px-3 !py-2" onClick={() => { setPlaying(false); setI((x) => Math.max(0, x - 1)); }} aria-label="이전 해">‹</button>
            <input type="range" min={0} max={reel.length - 1} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} className="flex-1 accent-moss-600" aria-label="연도" />
            <button type="button" className="btn-ghost !px-3 !py-2" onClick={() => { setPlaying(false); setI((x) => Math.min(reel.length - 1, x + 1)); }} aria-label="다음 해">›</button>
            <button type="button" className="btn-soft !px-3 !py-2" onClick={() => { if (!playing && i === reel.length - 1) setI(0); setPlaying(!playing); }}>
              {playing ? "멈춤" : "▶ 재생"}
            </button>
          </div>
          <p className="text-center text-[12px] text-mute">
            {reel.length < 2 ? "해가 바뀌어 사진이 쌓이면 해마다 넘겨 볼 수 있어요." : `${reel[0].takenOn.slice(0, 4)}년부터 ${reel.length}년 · 해마다 ${Number(b.takenOn.slice(5, 7))}월 무렵 사진으로 골랐어요`}
          </p>
        </div>
      )}
    </div>
  );
}
