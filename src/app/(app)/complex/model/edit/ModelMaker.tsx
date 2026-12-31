"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Minus, Plus, Undo2 } from "lucide-react";
import { BasePicker, BaseTiles, useBase } from "@/components/BaseTiles";
import { ParcelMap } from "@/components/ParcelMap";
import { Stage } from "@/components/model3d/Stage";
import type { View } from "@/components/model3d/scene";
import { boxOf, labelAt, pad, pathOf, type Anchor, type ComplexMap } from "@/lib/parcels";
import { COLORS, MAX_PARTS, ROOFS, SHAPES, centerOf, editLot, fitHouse, isWing, largest, lotsOf, outline, ownerOf, transform, wrongModelFile, type ComplexModel, type House, type ModelLot, type Part, type Point, type Shape } from "@/lib/complexModel";
import { cn } from "@/lib/util";
import { readModelFile, saveModel } from "../actions";

type Unit = { id: string; lotNo: string; occupied: boolean };
const FLOORS = [1, 1.5, 2, 2.5, 3];
const round = (n: number, step: number) => Math.round(n / step) * step;

/** 단지 3D 모형 만들기: 땅을 고르고, 위성사진 위에서 집을 맞춥니다. 저장할 때까지는 나만 봐요 */
export function ModelMaker({ map, units, mine, first, mapKey }: { map: ComplexMap; units: Unit[]; mine: string | null; first: ComplexModel; mapKey: string | null }) {
  const [model, setModel] = useState(first);
  const [past, setPast] = useState<ComplexModel[]>([]);
  const [lotNo, setLotNo] = useState<number | null>(null);
  const [part, setPart] = useState<number | null>(null); // null이면 집 전체
  const [tab, setTab] = useState<"plan" | "3d">("plan");
  const [look, setLook] = useState<{ to: View | { lot: number }; n: number }>();
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const at: Anchor | null = mapKey && map.at ? { ...map.at, perMeter: 1 } : null;
  const base = useBase(at ? "photo" : "none");
  const lots = useMemo(() => lotsOf(map, units, model), [map, units, model]);
  const lot = lotNo === null ? undefined : lots[lotNo];
  const dirty = model !== first;

  // 3D는 손을 잠깐 멈출 때 다시 세워요
  const [shown, setShown] = useState(first);
  useEffect(() => {
    const t = setTimeout(() => setShown(model), 180);
    return () => clearTimeout(t);
  }, [model]);
  const data = useMemo(() => ({ map, units, mine, model: shown }), [map, units, mine, shown]);

  // 저장하지 않고 나가려 할 때 한 번 물어요
  const saving = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => !saving.current && e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]");
      if (!a || saving.current || window.confirm("저장하지 않은 모형이 있어요. 그냥 나갈까요?")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  // 슬라이더를 한 번 끄는 동안의 변화는 되돌리기 한 번으로 묶어요
  const last = useRef("");
  useEffect(() => {
    const end = () => { last.current = ""; };
    window.addEventListener("pointerup", end);
    window.addEventListener("keyup", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("keyup", end);
    };
  }, []);
  function commit(next: ComplexModel, tag: string) {
    if (last.current !== tag) setPast((p) => [...p.slice(-49), model]);
    last.current = tag;
    setMessage(null);
    setModel(next);
  }
  function undo() {
    const prev = past[past.length - 1];
    if (!prev) return;
    last.current = "";
    setPast(past.slice(0, -1));
    setPart(null);
    setModel(prev);
  }

  function setHouse(house: House | null | "auto", tag: string) {
    if (lotNo === null) return;
    // 집이 옆 땅으로 넘어가면 옆집이 되어 버리니 막아요
    if (Array.isArray(house) && ownerOf(lots, house)?.i !== lotNo) return;
    commit(editLot(model, lots, lotNo, { house }), `${lotNo}:${tag}`);
  }
  const change = (tag: string, f: (p: Part) => Part) => lot?.house && setHouse(lot.house.map((p, i) => (part === null || part === i ? f(p) : p)), `${tag}:${part}`);

  function pick(i: number | null) {
    if (i !== null && lots[i].common && !lots[i].house && !lots[i].name) return;
    setLotNo(i);
    setPart(null);
    setLook((l) => ({ to: i === null ? "all" : { lot: i }, n: (l?.n ?? 0) + 1 }));
  }
  function choose(shape: Shape) {
    if (!lot) return;
    const house = fitHouse(lot.rings, shape);
    setPart(null);
    if (house) setHouse(house, `shape${shape}`);
    else setMessage({ bad: true, text: "이 모양은 땅에 들어가지 않아요. 다른 모양을 골라 주세요." });
  }
  function addPart() {
    if (!lot || (lot.house?.length ?? 0) >= MAX_PARTS) return;
    const [x, y] = lot.house ? centerOf(lot.house) : lot.mid;
    const a = lot.house?.find(isWing)?.a ?? 0;
    const house: House = [...(lot.house ?? []), { k: "g", x, y, l: 7, w: 5, a, f: 1, c: 0 }];
    setHouse(house, `add${house.length}`);
    setPart(house.length - 1);
  }
  function removePart() {
    if (!lot?.house || part === null) return;
    const rest = lot.house.filter((_, i) => i !== part);
    setPart(null);
    setHouse(rest.length ? rest : null, `remove${rest.length}`);
  }

  const save = () =>
    start(async () => {
      saving.current = true;
      const res = await saveModel(model);
      saving.current = false;
      if (res?.error) setMessage({ bad: true, text: res.error });
    });
  const open = (file: File | undefined) =>
    file &&
    start(async () => {
      const wrong = wrongModelFile(file);
      if (wrong) return setMessage({ bad: true, text: wrong });
      const res = await readModelFile(await file.text());
      if (!res.ok) return setMessage({ bad: true, text: res.message });
      commit(res.model, "file");
      pick(null);
      setTab("3d");
      setMessage({ bad: false, text: `땅 ${res.matched}곳에 맞춰 넣었어요. 모형을 살펴보고 아래 '저장'을 눌러 주세요.` });
    });

  const wings = lot?.house ?? [];
  const one = part === null ? undefined : wings[part];
  const drawn = (one ? [one] : wings).some((p) => p.k === "m");
  const same = <T,>(f: (p: Part) => T) => { const v = (one ? [one] : wings).map(f); return v.every((x) => x === v[0]) ? v[0] : undefined; };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-[15px]" role="status">{lot ? <b>{lot.name ? `${lot.name}${lot.unitId ? "번지" : ""}` : "이름 없는 땅"}</b> : "고칠 땅을 누르세요."}</p>
        <div className="flex gap-2 pc:hidden" role="group" aria-label="보는 방법">
          <button type="button" className={tab === "plan" ? "chip-on" : "chip"} aria-pressed={tab === "plan"} onClick={() => setTab("plan")}>위에서</button>
          <button type="button" className={tab === "3d" ? "chip-on" : "chip"} aria-pressed={tab === "3d"} onClick={() => setTab("3d")}>3D</button>
        </div>
        <button type="button" className="chip disabled:opacity-40" onClick={undo} disabled={!past.length}><Undo2 size={16} strokeWidth={2} aria-hidden /><span className="max-pc:sr-only">되돌리기</span></button>
      </div>

      <div className="space-y-4 pc:grid pc:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_320px] pc:gap-6 pc:space-y-0">
        <div className={cn("space-y-3 pc:sticky pc:top-24 pc:self-start", tab === "3d" && "max-pc:hidden")}>
          {lot ? (
            <Plan key={lot.i} lot={lot} lots={lots} part={part} onPart={setPart} onHouse={setHouse} mapKey={mapKey} at={at} base={base} />
          ) : (
            <ParcelMap
              view={pad({ x: 0, y: 0, w: map.w / 10, h: map.h / 10 }, Math.max(map.w, map.h) * 0.003)}
              mapKey={mapKey ?? ""}
              at={at ?? { lng: 127.5, lat: 36.5, perMeter: 1 }}
              base={base}
              onPick={(id) => pick(Number(id))}
              lots={lots.map((l) => ({
                id: String(l.i),
                d: pathOf(l.rings),
                label: l.name,
                at: labelAt(l.rings, l.name || "0"),
                tone: l.house ? (l.auto ? "fill-[#9aa1ab] stroke-white" : "fill-ink stroke-white") : l.common ? "fill-[#e2e5ea] stroke-white" : "fill-white stroke-faint",
                text: l.house ? "fill-white" : "fill-mute",
                aria: `${l.name || "이름 없는 땅"}, ${l.house ? (l.auto ? "저절로 세운 집" : "직접 맞춘 집") : "집 없음"}`,
              }))}
            />
          )}
          {at && <BasePicker state={base} />}
          {!lot && <p className="text-[13px] text-mute">검은 땅은 모양을 맞춘 집, 회색은 땅 크기에 맞춰 저절로 세운 집, 흰색은 빈 땅이에요.</p>}
        </div>

        <div className={cn("pc:sticky pc:top-24 pc:self-start", tab === "plan" && "max-pc:hidden")}>
          <Stage data={data} selected={lotNo} onPick={(i) => i !== null && pick(i)} month={3} hour={11} labels look={look} className="h-[52vh] min-h-[320px] pc:h-[58vh]" />
        </div>

        <div className="space-y-6">
        {lot ? (
          <div className="space-y-6">
            <button type="button" className="btn-soft w-full" onClick={() => pick(null)}>다른 땅 고르기</button>
            <Field title="집 모양">
              {SHAPES.map((s) => <button key={s.value} type="button" className="chip" onClick={() => choose(s.value)}>{s.label}</button>)}
              <button type="button" className={lot.house ? "chip" : "chip-on"} aria-pressed={!lot.house} onClick={() => { setPart(null); setHouse(null, "none"); }}>집 없음</button>
            </Field>
            {wings.length > 0 && (
              <>
                <Field title="고칠 곳">
                  <button type="button" className={part === null ? "chip-on" : "chip"} aria-pressed={part === null} onClick={() => setPart(null)}>집 전체</button>
                  {wings.length > 1 && wings.map((_, i) => <button key={i} type="button" className={part === i ? "chip-on" : "chip"} aria-pressed={part === i} onClick={() => setPart(i)}>{i + 1}동</button>)}
                  <button type="button" className="chip disabled:opacity-40" onClick={addPart} disabled={wings.length >= MAX_PARTS}><Plus size={16} strokeWidth={2} aria-hidden />동 더하기</button>
                </Field>
                {one && isWing(one) ? (
                  <div className="space-y-2">
                    <Slide label="길이" unit="m" min={2} max={30} step={0.5} value={one.l} onChange={(l) => change("l", (p) => ({ ...p, l }) as Part)} />
                    <Slide label="폭" unit="m" min={2} max={20} step={0.5} value={one.w} onChange={(w) => change("w", (p) => ({ ...p, w }) as Part)} />
                    <Slide label="방향" unit="도" min={0} max={359} step={1} value={Math.round(one.a) % 360} onChange={(a) => change("a", (p) => ({ ...p, a }) as Part)} />
                  </div>
                ) : !one ? (
                  <div className="space-y-2">
                    <Step label="방향" down="왼쪽으로 돌리기" up="오른쪽으로 돌리기" onStep={(d) => setHouse(transform(wings, { turn: d * 3 }), "turn")} />
                    <Step label="크기" down="작게" up="크게" onStep={(d) => setHouse(transform(wings, { scale: d > 0 ? 1.05 : 1 / 1.05 }), "scale")} />
                  </div>
                ) : null}
                {drawn && <p className="text-[14px] text-mute">도면으로 만든 집이라 옮기고 돌리는 것만 할 수 있어요. 위에서 다른 모양을 고르면 새로 만들어요.</p>}
                {!drawn && <Field title="층수">
                  {FLOORS.map((f) => <button key={f} type="button" className={same((p) => p.f) === f ? "chip-on" : "chip"} aria-pressed={same((p) => p.f) === f} onClick={() => change("f", (p) => (p.k === "m" ? p : { ...p, f }))}>{f === 1.5 ? "1층+다락" : f === 2.5 ? "2층+다락" : `${f}층`}</button>)}
                </Field>}
                {(one ? isWing(one) : wings.some(isWing)) && (
                  <Field title="지붕">
                    {ROOFS.map((r) => <button key={r.value} type="button" className={same((p) => p.k) === r.value ? "chip-on" : "chip"} aria-pressed={same((p) => p.k) === r.value} onClick={() => change("k", (p) => (isWing(p) ? { ...p, k: r.value, s: undefined } : p))}>{r.label}</button>)}
                  </Field>
                )}
                {one?.k === "g" || one?.k === "f" ? (
                  <Field title="태양광">
                    {(one.k === "g" ? ([[undefined, "없음"], ["R", "한쪽"], ["L", "반대쪽"]] as const) : ([[undefined, "없음"], ["S", "있음"]] as const)).map(([s, label]) => <button key={label} type="button" className={one.s === s ? "chip-on" : "chip"} aria-pressed={one.s === s} onClick={() => change("s", (p) => (isWing(p) ? { ...p, s } : p))}>{label}</button>)}
                  </Field>
                ) : null}
                {!drawn && <Field title="지붕 색">
                  {COLORS.map((c, i) => <button key={c.hex} type="button" className={cn("size-10 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)]", same((p) => p.c) === i && "outline-3 outline-offset-2 outline-ink")} style={{ background: c.hex }} aria-label={c.label} aria-pressed={same((p) => p.c) === i} onClick={() => change("c", (p) => (p.k === "m" ? p : { ...p, c: i }))} />)}
                </Field>}
                {one && <button type="button" className="btn-ghost w-full" onClick={removePart}>이 동 지우기</button>}
              </>
            )}
            <div className="space-y-1">
              <Step label="땅 높이" value={`${lot.h.toFixed(1)}m`} down="0.5m 낮게" up="0.5m 높게" onStep={(d) => commit(editLot(model, lots, lot.i, { h: Math.max(-90, Math.min(1900, round(lot.h + d * 0.5, 0.5))) }), `${lot.i}:h`)} />
              <p className="text-[13px] text-mute">단지에서 가장 낮은 땅을 0m로 두고 얼마나 높은지 어림해서 맞춰요.</p>
            </div>
            {!lot.auto && lot.unitId && units.find((u) => u.id === lot.unitId)?.occupied && <button type="button" className="text-[14px] text-mute underline" onClick={() => { setPart(null); setHouse("auto", "auto"); }}>저절로 세운 집으로 돌리기</button>}
          </div>
        ) : (
          <div className="space-y-4 text-[15px]">
            <ol className="list-decimal space-y-2 pl-5">
              <li>지도에서 땅을 눌러요.</li>
              <li>집 모양을 고르고, 위성사진의 지붕에 맞게 끌어 옮겨요.</li>
              <li>층수와 지붕, 땅 높이를 맞춘 뒤 다른 땅으로 넘어가요.</li>
            </ol>
            <p className="text-mute">다 맞추지 않아도 저장할 수 있어요. 나중에 이어서 고치면 돼요.</p>
            <details className="card p-4">
              <summary className="cursor-pointer font-bold">모형 파일(.json)이 있어요</summary>
              <p className="mt-2 text-[14px] text-mute">이름이 .json으로 끝나는 마당 모형 파일만 올릴 수 있어요. PDF, 사진, 캐드 도면은 안 돼요. 번지를 보고 우리 배치도에 맞춰 넣어요. 지금 화면의 집 모양은 파일의 것으로 바뀌고, 저장하기 전에는 되돌릴 수 있어요.</p>
              <label className="btn-soft mt-3 w-full cursor-pointer">
                {busy ? "읽는 중…" : ".json 파일 고르기"}
                <input type="file" accept=".json,application/json" className="sr-only" disabled={busy} onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </details>
          </div>
        )}
        {message && <p role={message.bad ? "alert" : "status"} className={cn("rounded-2xl bg-sand px-4 py-3 text-[15px]", message.bad && "text-warn")}>{message.text}</p>}
        <button type="button" className="btn-primary w-full" onClick={save} disabled={busy || !dirty}>{busy ? "잠시만요…" : "저장"}</button>
        </div>
      </div>
    </div>
  );
}

function Field({ title, children }: { title: string; children: React.ReactNode }) {
  return <div role="group" aria-label={title}><p className="label">{title}</p><div className="flex flex-wrap gap-2">{children}</div></div>;
}
function Slide({ label, unit, value, onChange, ...range }: { label: string; unit: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3 text-[15px]">
      <span className="w-9 shrink-0 font-semibold">{label}</span>
      <input type="range" {...range} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-ink" />
      <output className="w-14 shrink-0 text-right tabular-nums">{unit === "m" ? value.toFixed(1) : value}{unit}</output>
    </label>
  );
}
function Step({ label, value, down, up, onStep }: { label: string; value?: string; down: string; up: string; onStep: (d: 1 | -1) => void }) {
  return (
    <div className="flex items-center gap-2 text-[15px]" role="group" aria-label={label}>
      <span className="mr-auto font-semibold">{label}</span>
      {value && <output className="tabular-nums">{value}</output>}
      <button type="button" className="icon-tile tap size-11" aria-label={down} onClick={() => onStep(-1)}><Minus size={18} strokeWidth={2} aria-hidden /></button>
      <button type="button" className="icon-tile tap size-11" aria-label={up} onClick={() => onStep(1)}><Plus size={18} strokeWidth={2} aria-hidden /></button>
    </div>
  );
}

const ARROWS: Record<string, Point> = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] };

/** 땅 하나를 크게. 집을 끌어 옮겨요 */
function Plan({ lot, lots, part, onPart, onHouse, mapKey, at, base }: { lot: ModelLot; lots: ModelLot[]; part: number | null; onPart: (i: number | null) => void; onHouse: (h: House, tag: string) => void; mapKey: string | null; at: Anchor | null; base: ReturnType<typeof useBase> }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ from: Point; house: House; part: number | null; id: number } | null>(null);
  const room = boxOf([largest(lot.rings)]);
  const box = pad(room, Math.max(room.w, room.h) * 0.16);
  const near = lots.filter((l) => { const b = boxOf(l.rings); return b.x < box.x + box.w && b.x + b.w > box.x && b.y < box.y + box.h && b.y + b.h > box.y; });
  const on = at && base.base !== "none";
  const point = (e: React.PointerEvent): Point => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const shift = (house: House, i: number | null, dx: number, dy: number) => {
    const moved = transform(house, { dx, dy });
    return i === null ? moved : house.map((p, k) => (k === i ? moved[k] : p));
  };

  return (
    <div className="relative h-[52vh] min-h-[320px] overflow-hidden rounded-[var(--radius-card)] bg-sand pc:h-[58vh]">
      <svg
        ref={svg}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        className="size-full touch-none select-none"
        role="group"
        aria-label="위에서 본 땅. 집을 끌어 옮겨요."
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const [x, y] = point(e);
          const [dx, dy] = [x - d.from[0], y - d.from[1]];
          if (Math.hypot(dx, dy) > 0.15) onHouse(shift(d.house, d.part, dx, dy), "move");
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
      >
        {at && on && <BaseTiles key={base.base} mapKey={mapKey!} base={base.base} box={box} at={at} onFail={base.fail} />}
        {near.map((l) => (
          <path key={l.i} d={pathOf(l.rings)} fillRule="evenodd" className={cn("[vector-effect:non-scaling-stroke]", l.i === lot.i ? "stroke-point [stroke-width:2.5px]" : "stroke-white [stroke-width:1px]", on ? "fill-none" : l.i === lot.i ? "fill-white" : "fill-[#e2e5ea]")} />
        ))}
        {near.filter((l) => l.i !== lot.i).flatMap((l) => (l.house ?? []).map((p, k) => <path key={`${l.i}-${k}`} d={pathOf([outline(p)])} className="fill-ink/25" />))}
        {(lot.house ?? []).map((p, i) => {
          const o = outline(p);
          const live = part === null || part === i;
          const [mx, my] = [o.reduce((s, q) => s + q[0], 0) / o.length, o.reduce((s, q) => s + q[1], 0) / o.length];
          return (
            <g
              key={i}
              role="button"
              tabIndex={0}
              aria-label={`${i + 1}동. 화살표 키로 옮겨요`}
              className="cursor-move outline-none [&:focus-visible>path]:[stroke-width:5px]"
              onPointerDown={(e) => {
                if (!e.isPrimary) return;
                // 한 동을 고른 채 다른 동을 누르면 그 동으로 바꿔 잡아요
                const target = part === null ? null : i;
                if (target !== part) onPart(target);
                drag.current = { from: point(e), house: lot.house!, part: target, id: e.pointerId };
                svg.current!.setPointerCapture(e.pointerId);
              }}
              onKeyDown={(e) => {
                const step = ARROWS[e.key];
                if (!step) return;
                e.preventDefault();
                onHouse(shift(lot.house!, part === null ? null : i, ...step), "move");
              }}
            >
              <path d={pathOf([o])} className={cn("[stroke-width:2.5px] [vector-effect:non-scaling-stroke]", live ? "fill-ink/45 stroke-white" : "fill-ink/25 stroke-white/60")} />
              {p.k === "g" && <line x1={(o[0][0] + o[3][0]) / 2} y1={(o[0][1] + o[3][1]) / 2} x2={(o[1][0] + o[2][0]) / 2} y2={(o[1][1] + o[2][1]) / 2} className="stroke-white [stroke-dasharray:4_3] [stroke-width:1.5px] [vector-effect:non-scaling-stroke]" />}
              {(lot.house?.length ?? 0) > 1 && <text x={mx} y={my} fontSize={1.7} textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-white font-bold" aria-hidden>{i + 1}</text>}
            </g>
          );
        })}
      </svg>
      {on && <p className="pointer-events-none absolute bottom-0 right-0 rounded-tl-lg bg-white/80 px-2 py-0.5 text-[11px] text-mute">배경 지도: 국토교통부 브이월드</p>}
    </div>
  );
}
