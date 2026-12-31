"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Box, Flower2, Pencil, Redo2, Undo2 } from "lucide-react";
import { Notice } from "@/components/ui";
import type { Vault } from "@/lib/drawingCrypto";
import type { LockedDrawing } from "@/lib/drawings";
import type { GardenPlant } from "@/lib/gardenPlan";
import type { Floor, HousePlan } from "@/lib/housePlan";
import { cn } from "@/lib/util";
import { VaultGate } from "../drawings/VaultGate";
import { GardenEditor } from "./GardenEditor";
import { PlanEditor } from "./PlanEditor";
import { PlanStart } from "./PlanStart";
import { PlanViewer } from "./PlanViewer";
import { createSaver, dropPart, loadPart, loadPlan, saveTrace, type SaveState } from "./planSync";

const House3D = dynamic(() => import("./House3D").then((m) => m.House3D), { ssr: false, loading: () => <p className="py-24 text-center text-[14px] text-mute">입체로 세우는 중…</p> });

export type PlanProduct = { id: string; name: string; brand: string | null; model: string | null; place: string | null };
type Props = { homeId: string; vault: Vault | null; drawings: LockedDrawing[]; products: PlanProduct[]; plants: GardenPlant[]; start: Mode };
type Mode = "view" | "3d" | "garden" | "edit";

export function PlanApp(props: Props) {
  return (
    <VaultGate homeId={props.homeId} vault={props.vault}>
      {(key) => <Loader cryptoKey={key} {...props} />}
    </VaultGate>
  );
}

type Loaded = { plan: HousePlan | null; rev: number };
function Loader({ cryptoKey, ...props }: Props & { cryptoKey: CryptoKey }) {
  const [round, setRound] = useState(0);
  const [got, setGot] = useState<(Loaded & { round: number }) | { error: true; round: number } | null>(null);
  useEffect(() => {
    let live = true;
    loadPlan(cryptoKey, props.homeId).then((r) => live && setGot({ ...r, round }), () => live && setGot({ error: true, round }));
    return () => {
      live = false;
    };
  }, [cryptoKey, props.homeId, round]);
  if (!got || got.round !== round) return <p className="py-16 text-center text-[14px] text-mute">그림을 불러오는 중…</p>;
  if ("error" in got) {
    return (
      <div className="card mx-auto max-w-[480px] space-y-3 p-5 text-center">
        <p className="text-[14px]">그림을 열지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.</p>
        <button type="button" className="btn-primary w-full" onClick={() => setRound(round + 1)}>다시 불러오기</button>
      </div>
    );
  }
  return <Workspace key={round} {...props} cryptoKey={cryptoKey} loaded={got} onReload={() => setRound(round + 1)} />;
}

export type Traces = {
  /** 층에 깐 도면의 주소. 받는 중이면 undefined, 없으면 null */
  urls: Record<string, string | null>;
  want: (floorId: string) => void;
  add: (floorId: string, jpeg: Uint8Array<ArrayBuffer>) => Promise<void>;
};

const SAVE_TEXT: Record<SaveState, string> = {
  saved: "저장했어요",
  saving: "저장하는 중…",
  failed: "저장하지 못했어요. 다시 해 볼게요",
  conflict: "",
  "too-big": "그림이 너무 커서 저장하지 못했어요. 방이나 가구를 줄여 주세요",
};
const traced = (p: HousePlan | null) => new Set(p?.floors.filter((f) => f.trace).map((f) => f.id));

function Workspace({ cryptoKey, homeId, drawings, products, plants, start, loaded, onReload }: Props & { cryptoKey: CryptoKey; loaded: Loaded; onReload: () => void }) {
  const [plan, setPlan] = useState(loaded.plan);
  const [past, setPast] = useState<HousePlan[]>([]);
  const [future, setFuture] = useState<HousePlan[]>([]);
  const [mode, setMode] = useState<Mode>(start);
  const [floorId, setFloorId] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState | null>(null);
  const [saver] = useState(() => createSaver(cryptoKey, homeId, loaded.rev, setSave));

  // 떠날 때 아직 안 보낸 것이 있으면 바로 보내요
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && saver.flush();
    const leave = (e: BeforeUnloadEvent) => {
      if (!saver.pending()) return;
      saver.flush();
      e.preventDefault();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", leave);
      saver.flush();
    };
  }, [saver]);

  // 밑에 깐 도면: 받은 것은 이 화면에 있는 동안만 기억해요
  const jpegs = useRef(new Map<string, Uint8Array<ArrayBuffer>>());
  const asked = useRef(new Set<string>());
  const [urls, setUrls] = useState<Traces["urls"]>({});
  const made = useRef<string[]>([]);
  useEffect(() => () => made.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const keep = (id: string, jpeg: Uint8Array<ArrayBuffer> | null) => {
    const url = jpeg && URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" }));
    if (jpeg) jpegs.current.set(id, jpeg);
    if (url) made.current.push(url);
    asked.current.add(id);
    setUrls((u) => ({ ...u, [id]: url }));
  };
  const traces: Traces = {
    urls,
    want: (id) => {
      if (asked.current.has(id)) return;
      asked.current.add(id);
      loadPart(cryptoKey, homeId, `trace-${id}`).then((r) => keep(id, r?.data ?? null), () => asked.current.delete(id));
    },
    add: async (id, jpeg) => {
      await saveTrace(cryptoKey, homeId, id, jpeg);
      keep(id, jpeg);
    },
  };

  /** 새 그림을 화면과 저장할 것에 함께. 층이나 밑그림을 지우고 되돌리는 것에 맞춰 도면 사진도 지우고 다시 올려요 */
  function show(next: HousePlan) {
    const was = traced(plan), now = traced(next);
    for (const id of was) if (!now.has(id)) void dropPart(`trace-${id}`);
    for (const id of now) {
      const jpeg = jpegs.current.get(id);
      if (!was.has(id) && jpeg && past.length + future.length) void saveTrace(cryptoKey, homeId, id, jpeg).catch(() => {});
    }
    setPlan(next);
    saver.save(next);
  }
  function commit(next: HousePlan) {
    if (next === plan) return;
    if (plan) setPast([...past.slice(-59), plan]);
    setFuture([]);
    show(next);
  }
  function step(from: HousePlan[], setFrom: typeof setPast, setTo: typeof setPast) {
    const next = from[from.length - 1];
    if (!next || !plan) return;
    setFrom(from.slice(0, -1));
    setTo((t) => [...t, plan]);
    show(next);
  }
  const undo = () => step(past, setPast, setFuture), redo = () => step(future, setFuture, setPast);
  const keys = useRef({ undo, redo });
  useEffect(() => {
    keys.current = { undo, redo };
  });
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((mode !== "edit" && mode !== "garden") || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || (e.target as Element).closest("input,textarea")) return;
      e.preventDefault();
      if (e.shiftKey) keys.current.redo();
      else keys.current.undo();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [mode]);

  if (!plan) {
    return <PlanStart onStart={(p, edit) => { commit(p); setMode(edit ? "edit" : "view"); }} />;
  }
  const floor: Floor = plan.floors.find((f) => f.id === floorId) ?? plan.floors.find((f) => !f.under) ?? plan.floors[0];
  const pick = (id: string) => setFloorId(id);
  const tab = (m: typeof mode, label: string, Icon?: typeof Box) => (
    <button type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn("flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 max-pc:px-2 text-[14px] font-bold transition-colors max-pc:flex-1", mode === m ? "bg-white shadow-sm" : "text-mute")}>
      {Icon && <Icon size={16} strokeWidth={2} aria-hidden />}{label}
    </button>
  );

  async function removeAll() {
    saver.stop();
    if (await dropPart("plan")) onReload();
    else window.alert("지우지 못했어요. 잠시 뒤 다시 해 주세요.");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex rounded-2xl bg-sand p-1 max-pc:w-full">
          {tab("view", "보기")}
          {tab("3d", "입체", Box)}
          {tab("garden", "정원", Flower2)}
          {tab("edit", "고치기", Pencil)}
        </div>
        {(mode === "edit" || mode === "garden") && (
          <div className="flex gap-1">
            <button type="button" className="chip disabled:pointer-events-none disabled:opacity-40" disabled={!past.length} onClick={undo}><Undo2 size={16} aria-hidden />되돌리기</button>
            <button type="button" className="chip disabled:pointer-events-none disabled:opacity-40" disabled={!future.length} onClick={redo} aria-label="되돌린 것 다시 하기"><Redo2 size={16} aria-hidden /></button>
          </div>
        )}
        <p role="status" className="text-[13px] text-mute" data-testid="save-state">{save && SAVE_TEXT[save]}</p>
      </div>
      {save === "conflict" && (
        <div className="card space-y-3 p-4">
          <p className="text-[14px]">다른 기기나 창에서 이 그림을 먼저 고쳤어요. 어느 그림을 남길까요?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => { saver.stop(); onReload(); }}>먼저 고친 그림 불러오기</button>
            <button type="button" className="btn-ghost" onClick={() => void saver.overwrite()}>지금 이 그림으로 덮어쓰기</button>
          </div>
        </div>
      )}
      {mode === "view" && <PlanViewer plan={plan} plants={plants} floor={floor} products={products} onFloor={pick} onChange={commit} onEdit={() => setMode("edit")} />}
      {mode === "3d" && <House3D plan={plan} plants={plants} />}
      {mode === "garden" && <GardenEditor plan={plan} plants={plants} onChange={commit} on3D={() => setMode("3d")} />}
      {mode === "edit" && <PlanEditor plan={plan} floor={floor} traces={traces} cryptoKey={cryptoKey} drawings={drawings} onFloor={pick} onChange={commit} onRemoveAll={removeAll} />}
      {(mode === "view" || mode === "3d") && <Notice>그림도 도면처럼 내 암호로 잠가서 보관해요. 이웃이나 단지에는 보이지 않아요.</Notice>}
    </div>
  );
}
