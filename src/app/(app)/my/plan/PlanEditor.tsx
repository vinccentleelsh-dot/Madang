"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import { MATERIALS, OPENINGS, areaOf, areaText, bounds, cutWalls, dist, place, planToFile, stack, toSegment, wallNear, type Floor, type HousePlan, type Item, type ItemKind, type Opening, type Pt, type Room } from "@/lib/housePlan";
import { ITEM_PRESETS, ROOM_PRESETS, addFloor, addItem, addOpening, addRoom, bendEdge, copyRooms, drawnRect, dropLoose, freeSpot, itemLabel, moveCorner, moveEdge, moveItem, moveRoom, moveWall, rect, rectSize, resizeRoom, slideOpening, snapEdge, snapItem, snapRoom, stairSteps, turnRoom } from "@/lib/housePlanEdit";
import type { LockedDrawing } from "@/lib/drawings";
import { cn } from "@/lib/util";
import { Canvas, type Grab } from "./Canvas";
import { Check, Num, Pick } from "./fields";
import type { Traces } from "./PlanApp";
import { PlanSvg } from "./PlanSvg";
import { usePlanFile } from "./PlanStart";
import { FitButton, FloorTabs, pointsOf } from "./PlanViewer";
import { TracePanel, type Ruler } from "./TracePanel";

type Sel =
  | { t: "room"; id: string; edge?: number; corners?: boolean }
  | { t: "open"; id: string }
  | { t: "item"; id: string }
  | { t: "wall"; a: Pt; b: Pt; at: Pt };
type Tool = { t: "room"; i: number } | { t: "open"; kind: Opening["kind"] } | { t: "item"; kind: ItemKind };
type Tab = "room" | "open" | "item" | "trace" | "floor";

const TABS: { value: Tab; label: string }[] = [
  { value: "room", label: "방" },
  { value: "open", label: "문·창" },
  { value: "item", label: "가구" },
  { value: "trace", label: "도면 깔기" },
  { value: "floor", label: "층·지붕" },
];

type Props = {
  plan: HousePlan;
  floor: Floor;
  traces: Traces;
  cryptoKey: CryptoKey;
  drawings: LockedDrawing[];
  onFloor: (id: string) => void;
  onChange: (p: HousePlan) => void;
  onRemoveAll: () => void;
};

export function PlanEditor({ plan, floor: saved, traces, cryptoKey, drawings, onFloor, onChange, onRemoveAll }: Props) {
  const [picked, setSel] = useState<{ floor: string; sel: Sel } | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [tab, setTab] = useState<Tab>("room");
  const [draft, setDraft] = useState<Floor | null>(null);
  const [drawing, setDrawing] = useState<Pt[] | null>(null);
  const [ruler, setRuler] = useState<Ruler | null>(null);
  const [slip, setSlip] = useState(false);
  const [say, setSay] = useState("");
  const [fit, setFit] = useState(0);

  const floor = draft ?? saved;
  const { trace } = saved, url = trace && traces.urls[saved.id];
  const want = traces.want;
  useEffect(() => {
    if (trace) want(saved.id);
  });

  const sel = resolve(picked?.floor === saved.id ? picked.sel : null, floor);
  const pick = (s: Sel | null) => {
    setSel(s && { floor: saved.id, sel: s });
    setSay("");
  };
  const put = (f: Floor) => {
    setDraft(null);
    if (f !== saved) onChange({ ...plan, floors: plan.floors.map((x) => (x.id === saved.id ? f : x)) });
  };
  const rise = (() => {
    const all = stack(plan), i = all.findIndex((l) => l.floor.id === saved.id);
    return all[i + 1] ? all[i + 1].z - all[i].z : saved.h + saved.slab;
  })();
  const below = plan.floors[plan.floors.findIndex((f) => f.id === saved.id) - 1] ?? plan.floors[plan.floors.findIndex((f) => f.id === saved.id) + 1];
  /** 도면을 보고 벽을 하나하나 적은 층은 방과 벽의 모양을 바꾸지 않아요 */
  const fixed = Boolean(saved.walls);

  // ── 누르기와 끌기 ──
  function tap(hit: string, at: Pt, k: number) {
    if (tab === "trace" && !tool) {
      if (ruler) setRuler({ ...ruler, pts: ruler.pts.length === 1 ? [ruler.pts[0], at] : [at] });
      return;
    }
    if (tool?.t === "room") {
      const p = ROOM_PRESETS[tool.i];
      return made(addRoom(saved, p, rect(at[0] - p.w / 2, at[1] - p.d / 2, p.w, p.d).map((c): Pt => [Math.round(c[0] / 100) * 100, Math.round(c[1] / 100) * 100])), "room");
    }
    if (tool?.t === "open") {
      const wall = wallNear(cutWalls(saved).walls, at, 22 / k);
      return wall ? made(addOpening(saved, tool.kind, wall, at), "open") : setSay("벽 위를 눌러 주세요. 방의 테두리가 벽이에요.");
    }
    if (tool?.t === "item") return made(addItem(saved, tool.kind, at, rise), "item");
    const [t, id] = hit.split(":");
    if (t === "edge" && sel?.t === "room") return pick({ ...sel, edge: Number(id) });
    if (t === "corner" || t === "wallsel") return;
    if (t === "open" || t === "item") return pick({ t, id });
    // 손가락으로는 얇은 벽을 딱 맞추기 어려워 조금 넉넉하게 봐요. 고른 방 안을 다시 누르면 그대로 둬요
    const wall = wallNear(cutWalls(saved).walls, at, t === "wall" ? 40 / k : 7 / k);
    if (wall) return pick({ t: "wall", a: wall.a, b: wall.b, at });
    if (t === "room") return pick({ t: "room", id });
    pick(null);
  }
  function made(r: { floor: Floor; id: string }, t: "room" | "open" | "item") {
    put(r.floor);
    pick({ t, id: r.id });
    setTool(null);
  }
  /** 끌 때마다 처음 층에서 다시 셈하고, 놓으면 그때 저장해요 */
  function drag(next: (dx: number, dy: number, at: Pt) => Floor): Grab {
    let last = saved;
    return {
      move: (dx, dy, at) => setDraft((last = next(dx, dy, at))),
      end: (done) => (done ? put(dropLoose(last)) : setDraft(null)),
    };
  }
  function grab(hit: string, start: Pt, k: number): Grab | null {
    const tol = 12 / k;
    if (tab === "trace" && !tool) {
      if (!slip || !trace) return null;
      return drag((dx, dy) => ({ ...saved, trace: { ...trace, x: trace.x + dx, y: trace.y + dy } }));
    }
    if (tool?.t === "room") {
      let poly: Pt[] | null = null;
      return {
        move: (_x, _y, at) => setDrawing((poly = drawnRect(saved, start, at, tol))),
        end: (done) => {
          setDrawing(null);
          const s = poly && rectSize(poly);
          if (done && poly && s && s.w >= 400 && s.d >= 400) made(addRoom(saved, ROOM_PRESETS[tool.i], poly), "room");
        },
      };
    }
    if (tool || !sel) return null;
    const [t, id] = hit.split(":");
    if (sel.t === "room" && !fixed) {
      const room = saved.rooms.find((r) => r.id === sel.id)!, i = Number(id);
      if (t === "edge") return drag((dx, dy) => moveEdge(saved, sel.id, i, snapEdge(saved, sel.id, room.poly[i], room.poly[(i + 1) % room.poly.length], dx, dy, tol)));
      if (t === "corner") return drag((dx, dy) => moveCorner(saved, sel.id, i, snapPoint(saved, sel.id, [room.poly[i][0] + dx, room.poly[i][1] + dy], tol)));
      if (t === "room" && id === sel.id) return drag((dx, dy) => moveRoom(saved, sel.id, ...snapRoom(saved, sel.id, dx, dy, tol)));
    }
    if (sel.t === "open" && t === "open" && id === sel.id) return drag((_x, _y, at) => slideOpening(saved, sel.id, at, 30 / k));
    if (sel.t === "item" && t === "item" && id === sel.id) return drag((dx, dy) => moveItem(saved, sel.id, snapItem(saved, sel.id, dx, dy, tol)));
    if (sel.t === "wall" && t === "wallsel" && !fixed) {
      let by: Pt = [0, 0];
      const g = drag((dx, dy) => moveWall(saved, sel, (by = snapEdge({ ...saved, rooms: saved.rooms.filter((r) => !touches(r, sel)) }, null, sel.a, sel.b, dx, dy, tol))));
      return {
        move: g.move,
        end: (done) => {
          g.end(done);
          const to = (p: Pt): Pt => [p[0] + by[0], p[1] + by[1]];
          if (done) pick({ ...sel, a: to(sel.a), b: to(sel.b), at: to(sel.at) });
        },
      };
    }
    return null;
  }

  const hint = tool ? { room: `그림에서 '${tool.t === "room" ? ROOM_PRESETS[tool.i].name : ""}' 자리를 대각선으로 끌어 주세요. 한 번 누르면 보통 크기로 들어가요.`, open: "문이나 창이 들어갈 벽을 눌러 주세요.", item: "놓을 자리를 눌러 주세요. 벽 가까이에 놓으면 벽에 붙어요." }[tool.t] : "";
  const patch = (p: Partial<Floor>) => put({ ...saved, ...p });
  const patchRoom = (id: string, p: Partial<Room>) => patch({ rooms: saved.rooms.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const patchOpen = (id: string, p: Partial<Opening>) => patch({ openings: saved.openings.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const patchItem = (id: string, p: Partial<Item>) => patch({ items: saved.items.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const chooseTool = (t: Tool) => {
    pick(null);
    setTool(t);
  };

  return (
    <div className="space-y-3">
      <FloorTabs plan={plan} floor={saved} onFloor={(id) => { onFloor(id); setTool(null); setRuler(null); setSlip(false); }} />
      <div className="space-y-3 pc:grid pc:grid-cols-[minmax(0,1fr)_340px] pc:items-start pc:gap-6 pc:space-y-0">
        <div className="max-pc:sticky max-pc:top-14 max-pc:z-10">
          <Canvas
            points={points(plan, saved, below)}
            fitKey={`${saved.id}:${fit}`}
            label={`${saved.name} 고치는 그림`}
            className={cn("card relative h-[min(46dvh,460px)] overflow-hidden pc:h-[clamp(420px,calc(100dvh-270px),680px)]", tool && "cursor-crosshair")}
            steady
            onTap={tap}
            onGrab={grab}
            overlay={(refit) => <FitButton onClick={refit} />}
          >
            {(v) => (
              <>
                {floor.trace && url && (
                  <image href={url} width={floor.trace.w} height={floor.trace.h} opacity={floor.trace.alpha} transform={`translate(${floor.trace.x} ${floor.trace.y}) rotate(${floor.trace.rot}) scale(${floor.trace.k})`} preserveAspectRatio="none" />
                )}
                {below && !floor.trace && <Ghost floor={below} k={v.k} />}
                <PlanSvg floor={floor} ground={plan.ground} selected={sel?.t === "room" ? sel.id : null} k={v.k} thin={Boolean(floor.trace)} />
                {sel && <Handles sel={sel} floor={floor} k={v.k} fixed={fixed} />}
                {drawing && <Drawn poly={drawing} k={v.k} />}
                {ruler && <RulerLine pts={ruler.pts} k={v.k} />}
              </>
            )}
          </Canvas>
          {(tool || say) && (
            <div className="solid-card absolute inset-x-3 bottom-3 flex items-center gap-2 py-2.5 pl-4 pr-2 text-[13px] pc:hidden">{bar()}</div>
          )}
        </div>
        <div className="space-y-3">
          {(tool || say) && <div className="solid-card hidden items-center gap-2 py-2.5 pl-4 pr-2 text-[14px] pc:flex">{bar()}</div>}
          {sel ? selPanel() : (
            <div className="card space-y-4 p-4">
              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pc:flex-wrap">
                {TABS.map((t) => <button key={t.value} type="button" aria-pressed={tab === t.value} className={tab === t.value ? "chip-on" : "chip"} onClick={() => { setTab(t.value); setTool(null); setRuler(null); setSlip(false); setSay(""); }}>{t.label}</button>)}
              </div>
              {tab === "room" && (fixed ? <FixedNote /> : (
                <>
                  <p className="text-[13px] text-mute">넣을 방을 고르고, 그림에서 자리를 끌어 주세요. 이름과 크기는 나중에 바꿀 수 있어요.</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ROOM_PRESETS.map((p, i) => <button key={p.name} type="button" className={tool?.t === "room" && tool.i === i ? "chip-on" : "chip"} onClick={() => chooseTool({ t: "room", i })}>{p.name}</button>)}
                  </div>
                  {tool?.t === "room" && <button type="button" className="btn-soft w-full" onClick={() => { const p = ROOM_PRESETS[tool.i]; made(addRoom(saved, p, freeSpot(saved, p.w, p.d, null)), "room"); setFit(fit + 1); }}>옆에 붙여서 바로 넣기</button>}
                  {!saved.rooms.length && below && below.rooms.length > 0 && !below.walls && <button type="button" className="btn-ghost w-full" onClick={() => put(copyRooms(saved, below))}>{below.name} 방 모양 그대로 가져오기</button>}
                </>
              ))}
              {tab === "open" && (
                <>
                  <p className="text-[13px] text-mute">넣을 것을 고르고 벽을 눌러 주세요. &lsquo;트인 곳&rsquo;은 거실과 주방처럼 벽 없이 이어진 자리예요.</p>
                  <div className="flex flex-wrap gap-1.5">{OPENINGS.map((o) => <button key={o.value} type="button" className={tool?.t === "open" && tool.kind === o.value ? "chip-on" : "chip"} onClick={() => chooseTool({ t: "open", kind: o.value })}>{o.label}</button>)}</div>
                </>
              )}
              {tab === "item" && (
                <>
                  <p className="text-[13px] text-mute">고르고 나서 그림에서 놓을 자리를 눌러 주세요.</p>
                  <div className="flex flex-wrap gap-1.5">{ITEM_PRESETS.map((p) => <button key={p.kind} type="button" className={tool?.t === "item" && tool.kind === p.kind ? "chip-on" : "chip"} onClick={() => chooseTool({ t: "item", kind: p.kind })}>{p.label}</button>)}</div>
                </>
              )}
              {tab === "trace" && (
                <TracePanel
                  key={saved.id}
                  floor={saved}
                  center={middle(points(plan, saved, below))}
                  cryptoKey={cryptoKey}
                  drawings={drawings}
                  missing={Boolean(trace) && url === null}
                  ruler={ruler}
                  onRuler={setRuler}
                  slip={slip}
                  onSlip={setSlip}
                  onAdd={async (t, jpeg) => {
                    await traces.add(saved.id, jpeg);
                    patch({ trace: t });
                    setFit(fit + 1);
                  }}
                  onChange={(t) => {
                    patch({ trace: t });
                    if (t?.k !== trace?.k || t?.rot !== trace?.rot) setFit(fit + 1);
                  }}
                />
              )}
              {tab === "floor" && <FloorPanel plan={plan} floor={saved} onFloor={onFloor} onChange={onChange} onRemoveAll={onRemoveAll} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  function bar() {
    return (
      <>
        <span role="status" className="flex-1 leading-snug">{say || hint}</span>
        <button type="button" aria-label={tool ? "그만 넣기" : "안내 닫기"} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-white/15" onClick={() => { setTool(null); setSay(""); }}><X size={18} aria-hidden /></button>
      </>
    );
  }

  function selPanel() {
    if (!sel) return null;
    if (sel.t === "room") {
      const r = saved.rooms.find((x) => x.id === sel.id)!, size = rectSize(r.poly), n = sel.edge;
      return (
        <Panel key={r.id} title="방" onClose={() => pick(null)} onRemove={fixed ? undefined : () => { put(dropLoose({ ...saved, rooms: saved.rooms.filter((x) => x !== r) })); pick(null); }}>
          <label className="block">
            <span className="mb-1 block text-[13px] font-semibold text-mute">이름</span>
            <input key={r.name} className="input py-2.5" maxLength={20} defaultValue={r.name} onBlur={(e) => e.currentTarget.value.trim() !== r.name && patchRoom(r.id, { name: e.currentTarget.value.trim() })} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()} />
          </label>
          {fixed ? <FixedNote /> : (
            <>
              {size && <div className="flex gap-2"><Num label="가로" mm={size.w} min={30} onSet={(w) => put(dropLoose(resizeRoom(saved, r.id, { w })))} /><Num label="세로" mm={size.d} min={30} onSet={(d) => put(dropLoose(resizeRoom(saved, r.id, { d })))} /></div>}
              <p className="text-[13px] text-mute">{areaText(areaOf(r.poly))}. 방을 끌면 옮겨지고, 테두리의 동그란 점을 끌면 커지고 작아져요.</p>
              {n !== undefined && n < r.poly.length && (
                <div className="space-y-2 rounded-2xl bg-sand p-3">
                  <p className="text-[13px]">고른 벽의 길이는 <b>{(dist(r.poly[n], r.poly[(n + 1) % r.poly.length]) / 10).toFixed(0)}cm</b>예요.</p>
                  <button type="button" className="btn-ghost w-full" onClick={() => put(bendEdge(saved, r.id, n))}>이 벽을 꺾어 ㄱ자로 만들기</button>
                </div>
              )}
            </>
          )}
          <Pick label="바닥" value={r.floor} options={MATERIALS} onPick={(m) => patchRoom(r.id, { floor: m })} />
          {!fixed && (
            <details>
              <summary className="text-[14px] font-semibold">모양 더 바꾸기</summary>
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="chip" onClick={() => put(dropLoose(turnRoom(saved, r.id, 90)))}>90도 돌리기</button>
                  <button type="button" className="chip" onClick={() => put(dropLoose(turnRoom(saved, r.id, -1)))}>왼쪽으로 1도</button>
                  <button type="button" className="chip" onClick={() => put(dropLoose(turnRoom(saved, r.id, 1)))}>오른쪽으로 1도</button>
                </div>
                <Check checked={Boolean(sel.corners)} onChange={(c) => pick({ ...sel, corners: c })}>모서리를 하나씩 옮기기 (비스듬한 벽)</Check>
                <Check checked={Boolean(r.out)} onChange={(c) => patchRoom(r.id, { out: c || undefined })}>벽과 지붕이 없는 바깥 자리예요</Check>
                <Check checked={Boolean(r.open)} onChange={(c) => patchRoom(r.id, { open: c || undefined })}>아래층이 내려다보이게 바닥이 뚫렸어요 (계단 위)</Check>
              </div>
            </details>
          )}
        </Panel>
      );
    }
    if (sel.t === "open") {
      const o = saved.openings.find((x) => x.id === sel.id)!;
      return (
        <Panel key={o.id} title={OPENINGS.find((x) => x.value === o.kind)!.label} onClose={() => pick(null)} onRemove={() => { patch({ openings: saved.openings.filter((x) => x !== o) }); pick(null); }}>
          <Pick label="종류" value={o.kind} options={OPENINGS} onPick={(kind) => patchOpen(o.id, { kind, ...(kind !== "win" && { sill: 0 }) })} />
          <Num label="너비" mm={o.w} min={20} max={2000} onSet={(w) => patchOpen(o.id, { w })} />
          {o.kind === "win" && <div className="flex gap-2"><Num label="바닥에서 창턱까지" mm={o.sill} min={0} max={(o.top - 100) / 10} onSet={(sill) => patchOpen(o.id, { sill })} /><Num label="바닥에서 창 위까지" mm={o.top} min={(o.sill + 100) / 10} max={saved.h / 10} onSet={(top) => patchOpen(o.id, { top })} /></div>}
          {o.kind === "door" && (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="chip" onClick={() => patchOpen(o.id, { flip: (o.flip ?? 0) ^ 2 })}>반대쪽으로 열리게</button>
              <button type="button" className="chip" onClick={() => patchOpen(o.id, { flip: (o.flip ?? 0) ^ 1 })}>경첩 자리 바꾸기</button>
            </div>
          )}
          <p className="text-[13px] text-mute">그림에서 끌면 벽을 따라 옮겨져요.</p>
        </Panel>
      );
    }
    if (sel.t === "item") {
      const x = saved.items.find((i) => i.id === sel.id)!;
      const turn = (d: number) => patchItem(x.id, { rot: (((x.rot + d) % 360) + 360) % 360 });
      return (
        <Panel key={x.id} title={itemLabel(x.kind)} onClose={() => pick(null)} onRemove={() => { patch({ items: saved.items.filter((i) => i !== x) }); pick(null); }}>
          <div className="flex gap-2">
            <Num label="너비" mm={x.w} min={5} onSet={(w) => patchItem(x.id, { w })} />
            <Num label={x.kind === "stairs" ? "길이" : "깊이"} mm={x.d} min={5} onSet={(d) => patchItem(x.id, { d })} />
            {x.kind !== "stairs" && <Num label="높이" mm={x.h} min={1} max={1000} onSet={(h) => patchItem(x.id, { h })} />}
          </div>
          {x.kind === "stairs" && (
            <>
              <Num label="올라가는 높이" mm={(x.n ?? 1) * (x.rise ?? 0) + (x.z ?? 0)} min={-1000} max={1000} onSet={(h) => patchItem(x.id, stairSteps(h))} />
              <p className="text-[13px] text-mute">화살표가 올라가는 쪽이에요. 위층에서 이 자리에 방을 넣고 &lsquo;바닥이 뚫렸어요&rsquo;를 켜면 입체에서 계단이 이어져 보여요.</p>
            </>
          )}
          {x.kind === "cab" && <Pick label="문 수" value={x.n ?? 1} options={[1, 2, 3, 4, 6].map((n) => ({ value: n, label: `${n}짝` }))} onPick={(n) => patchItem(x.id, { n })} />}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className="chip" onClick={() => turn(90)}>90도 돌리기</button>
            <button type="button" className="chip" onClick={() => turn(-5)}>왼쪽으로 5도</button>
            <button type="button" className="chip" onClick={() => turn(5)}>오른쪽으로 5도</button>
          </div>
        </Panel>
      );
    }
    const len = dist(sel.a, sel.b);
    return (
      <Panel title="벽" onClose={() => pick(null)}>
        <p className="text-[13px] text-mute">길이 {(len / 10).toFixed(0)}cm.{!fixed && " 벽을 끌면 양쪽 방이 함께 커지고 작아져요."}</p>
        <div className="flex flex-wrap gap-1.5">
          {OPENINGS.map((o) => (
            <button key={o.value} type="button" className="chip" onClick={() => { const w = wallNear(cutWalls(saved).walls, sel.at, 400); if (w) made(addOpening(saved, o.value, w, sel.at), "open"); }}>
              {o.value === "gap" ? "벽 트기" : `${o.label} 넣기`}
            </button>
          ))}
        </div>
      </Panel>
    );
  }
}

const FixedNote = () => <p className="rounded-2xl bg-sand px-4 py-3 text-[13px] leading-relaxed text-mute">도면에서 벽을 하나하나 옮겨 그린 층이라 방과 벽의 모양은 여기서 바꿀 수 없어요. 방 이름, 바닥, 문과 창, 가구는 고칠 수 있어요.</p>;

function Panel({ title, onClose, onRemove, children }: { title: string; onClose: () => void; onRemove?: () => void; children: React.ReactNode }) {
  return (
    <section className="card space-y-4 p-4" aria-label={`고른 ${title}`} data-testid="sel-panel">
      <div className="flex items-center gap-1">
        <h2 className="font-display flex-1 text-[18px] font-extrabold">{title}</h2>
        {onRemove && <button type="button" className="chip text-warn" onClick={onRemove}><Trash2 size={15} aria-hidden />지우기</button>}
        <button type="button" className="chip" onClick={onClose}>다 했어요</button>
      </div>
      {children}
    </section>
  );
}

/** 되돌리기 등으로 없어진 것을 고르고 있으면 놓아요 */
function resolve(s: Sel | null, f: Floor): Sel | null {
  if (!s || s.t === "wall") return s;
  const list = s.t === "room" ? f.rooms : s.t === "open" ? f.openings : f.items;
  return list.some((x) => x.id === s.id) ? s : null;
}
const touches = (r: Room, w: { a: Pt; b: Pt }) => r.poly.some((p) => toSegment(p, w.a, w.b).d < 20);
const middle = (p: Pt[]): Pt => {
  if (!p.length) return [0, 0];
  const b = bounds(p);
  return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
};
function points(plan: HousePlan, f: Floor, below?: Floor): Pt[] {
  const own = pointsOf(plan, f), t = f.trace;
  const sheet = t ? [[0, 0], [t.w, 0], [t.w, t.h], [0, t.h]].map(([x, y]) => place([x * t.k, y * t.k], [t.x, t.y], t.rot)) : [];
  return own.length || sheet.length ? [...own, ...sheet] : below ? pointsOf(plan, below) : [];
}
/** 모서리를 다른 방의 모서리에, 없으면 앞뒤 모서리와 같은 줄에 */
function snapPoint(f: Floor, id: string, p: Pt, tol: number): Pt {
  const near = f.rooms.filter((r) => r.id !== id && !r.out).flatMap((r) => r.poly).find((q) => dist(p, q) < tol);
  if (near) return near;
  const line = (k: 0 | 1) => f.rooms.flatMap((r) => r.poly.map((q) => q[k])).find((v) => Math.abs(v - p[k]) < tol * 0.6) ?? Math.round(p[k] / 10) * 10;
  return [line(0), line(1)];
}

const pts = (p: Pt[]) => p.map((c) => c.join(",")).join(" ");
const POINT = "#ff5b2e";

function Ghost({ floor, k }: { floor: Floor; k: number }) {
  return <g pointerEvents="none" fill="none" stroke="#a3a8b2" strokeWidth={1.5 / k} strokeDasharray={`${5 / k} ${4 / k}`}>{floor.rooms.filter((r) => !r.out).map((r) => <polygon key={r.id} points={pts(r.poly)} />)}</g>;
}

function Size({ a, b, away, k }: { a: Pt; b: Pt; away: number; k: number }) {
  const l = dist(a, b), u = toSegment(a, a, b).u, s = 12 / k;
  if (l * k < 34) return null;
  const at: Pt = [(a[0] + b[0]) / 2 - u[1] * away, (a[1] + b[1]) / 2 + u[0] * away];
  return <text x={at[0]} y={at[1] + s * 0.35} fontSize={s} fontWeight={700} textAnchor="middle" fill="#15171c" stroke="#fff" strokeWidth={s * 0.3} strokeLinejoin="round" paintOrder="stroke" pointerEvents="none">{(l / 10).toFixed(0)}</text>;
}

function Handles({ sel, floor, k, fixed }: { sel: Sel; floor: Floor; k: number; fixed: boolean }) {
  if (sel.t === "wall") {
    return <><line data-hit="wallsel" x1={sel.a[0]} y1={sel.a[1]} x2={sel.b[0]} y2={sel.b[1]} stroke="transparent" strokeWidth={34 / k} className={fixed ? undefined : "cursor-move"} /><line pointerEvents="none" x1={sel.a[0]} y1={sel.a[1]} x2={sel.b[0]} y2={sel.b[1]} stroke={POINT} strokeWidth={5 / k} strokeLinecap="round" /></>;
  }
  if (sel.t === "open") {
    const o = floor.openings.find((x) => x.id === sel.id)!;
    return <circle data-hit={`open:${o.id}`} cx={o.at[0]} cy={o.at[1]} r={Math.max(o.w / 2, 18 / k)} fill={POINT} fillOpacity={0.14} stroke={POINT} strokeWidth={2 / k} className="cursor-move" />;
  }
  if (sel.t === "item") {
    const x = floor.items.find((i) => i.id === sel.id)!, w = Math.max(x.w, 30 / k), d = Math.max(x.d, 30 / k);
    const c = ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as Pt[]).map((p) => place(p, x.at, x.rot));
    return <polygon data-hit={`item:${x.id}`} points={pts(c)} fill={POINT} fillOpacity={0.14} stroke={POINT} strokeWidth={2 / k} className="cursor-move" />;
  }
  const { poly } = floor.rooms.find((r) => r.id === sel.id)!, turn = poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % poly.length][1] - p[1] * poly[(i + 1) % poly.length][0], 0) > 0 ? -1 : 1;
  if (fixed) return <polygon points={pts(poly)} fill="none" stroke={POINT} strokeWidth={2 / k} pointerEvents="none" />;
  return (
    <>
      <polygon points={pts(poly)} fill="none" stroke={POINT} strokeWidth={2 / k} pointerEvents="none" />
      {poly.map((p, i) => {
        const q = poly[(i + 1) % poly.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], on = sel.edge === i;
        return (
          <g key={i}>
            {on && <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={POINT} strokeWidth={5 / k} pointerEvents="none" />}
            {/* 바깥벽 바깥에 길이 */}
            <Size a={p} b={q} away={turn * (22 / k + 60)} k={k} />
            <g data-hit={`edge:${i}`} className="cursor-move"><circle cx={m[0]} cy={m[1]} r={20 / k} fill="transparent" /><circle cx={m[0]} cy={m[1]} r={7.5 / k} fill="#fff" stroke={POINT} strokeWidth={3 / k} /></g>
          </g>
        );
      })}
      {sel.corners && poly.map((p, i) => <g key={i} data-hit={`corner:${i}`} className="cursor-move"><circle cx={p[0]} cy={p[1]} r={18 / k} fill="transparent" /><rect x={p[0] - 7 / k} y={p[1] - 7 / k} width={14 / k} height={14 / k} fill={POINT} stroke="#fff" strokeWidth={2 / k} /></g>)}
    </>
  );
}

function Drawn({ poly, k }: { poly: Pt[]; k: number }) {
  return <g pointerEvents="none"><polygon points={pts(poly)} fill={POINT} fillOpacity={0.18} stroke={POINT} strokeWidth={2 / k} /><Size a={poly[0]} b={poly[1]} away={-16 / k} k={k} /><Size a={poly[1]} b={poly[2]} away={-20 / k} k={k} /></g>;
}
function RulerLine({ pts: p, k }: { pts: Pt[]; k: number }) {
  return (
    <g pointerEvents="none">
      {p.length === 2 && <line x1={p[0][0]} y1={p[0][1]} x2={p[1][0]} y2={p[1][1]} stroke={POINT} strokeWidth={2.5 / k} />}
      {p.map((c, i) => <g key={i}><circle cx={c[0]} cy={c[1]} r={9 / k} fill="none" stroke={POINT} strokeWidth={2.5 / k} /><circle cx={c[0]} cy={c[1]} r={1.8 / k} fill={POINT} /></g>)}
    </g>
  );
}

function FloorPanel({ plan, floor, onFloor, onChange, onRemoveAll }: { plan: HousePlan; floor: Floor; onFloor: (id: string) => void; onChange: (p: HousePlan) => void; onRemoveAll: () => void }) {
  const file = usePlanFile((p) => window.confirm("지금 그림을 불러온 그림으로 바꿀까요?\n바로 되돌리기를 누르면 돌아올 수 있어요.") && onChange(p));
  const link = useRef<HTMLAnchorElement>(null);
  const add = (under: boolean) => {
    const r = addFloor(plan, under);
    onChange(r.plan);
    onFloor(r.id);
  };
  const patch = (p: Partial<Floor>) => onChange({ ...plan, floors: plan.floors.map((f) => (f === floor ? { ...f, ...p } : f)) });
  const drawn = Boolean(plan.roofs || plan.solids);
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-[13px] font-semibold text-mute">층 이름</span>
        <input key={floor.id + floor.name} className="input py-2.5" maxLength={20} defaultValue={floor.name} onBlur={(e) => { const name = e.currentTarget.value.trim(); if (name && name !== floor.name) patch({ name }); }} />
      </label>
      {!drawn && <div className="flex gap-2"><Num label="천장 높이" mm={floor.h} min={150} max={1500} onSet={(h) => patch({ h })} /><Num label="바닥 두께" mm={floor.slab} min={0} max={200} onSet={(slab) => patch({ slab })} /></div>}
      <div className="flex flex-wrap gap-1.5">
        {plan.floors.length < 8 && !drawn && <><button type="button" className="chip" onClick={() => add(false)}>위층 더하기</button><button type="button" className="chip" onClick={() => add(true)}>지하 더하기</button></>}
        {plan.floors.length > 1 && !drawn && (
          <button type="button" className="chip text-warn" onClick={() => { if (floor.rooms.length && !window.confirm(`${floor.name}을 지울까요?\n바로 되돌리기를 누르면 돌아올 수 있어요.`)) return; onChange({ ...plan, floors: plan.floors.filter((f) => f !== floor) }); }}>{floor.name} 지우기</button>
        )}
      </div>
      {!drawn && <Pick label="지붕" value={plan.roof} options={[{ value: "gable", label: "박공지붕" }, { value: "flat", label: "평지붕" }] as const} onPick={(roof) => onChange({ ...plan, roof })} />}
      <div className="space-y-2 border-t border-line pt-4">
        <a ref={link} hidden />
        <button
          type="button"
          className="btn-soft w-full"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([planToFile(plan)], { type: "application/json" })), a = link.current!;
            a.href = url;
            a.download = "우리 집 그림.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
          }}
        >
          그림 파일(.json)로 저장하기
        </button>
        <button type="button" className="btn-ghost w-full" onClick={file.open}>그림 파일(.json) 불러오기</button>
        {file.node}
        <p className="text-[13px] text-mute">불러오기는 마당에서 저장한 .json 파일만 돼요. PDF, 사진, 캐드 도면은 ‘도면 깔기’에서 올려 주세요. 저장한 파일은 암호로 잠겨 있지 않고, 밑에 깐 도면은 들어가지 않아요.</p>
        <button type="button" className="pt-1 text-[13px] font-semibold text-warn" onClick={() => window.confirm("집 그림을 모두 지울까요?\n밑에 깐 도면도 함께 지워지고 되돌릴 수 없어요.") && onRemoveAll()}>집 그림 모두 지우기</button>
      </div>
    </div>
  );
}
