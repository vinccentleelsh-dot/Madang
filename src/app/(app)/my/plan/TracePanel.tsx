"use client";

import { useEffect, useRef, useState } from "react";
import { unlockInfo } from "@/lib/drawingCrypto";
import { MAX_DRAWING, extOf, typeOf, type LockedDrawing } from "@/lib/drawings";
import { dist, type Floor, type Pt, type Trace } from "@/lib/housePlan";
import { levelDeg, traceMid, turnTrace } from "@/lib/housePlanEdit";
import { download } from "../drawings/download";
import { keepFile, openedFile } from "../drawings/VaultGate";
import { Check } from "./fields";
import { openTrace, type TraceImage, type TraceSource } from "./traceSource";

/** 도면에서 짚은 두 점 */
export type Ruler = { pts: Pt[] };

type Props = {
  floor: Floor;
  center: Pt;
  cryptoKey: CryptoKey;
  drawings: LockedDrawing[];
  missing: boolean;
  ruler: Ruler | null;
  onRuler: (r: Ruler | null) => void;
  slip: boolean;
  onSlip: (v: boolean) => void;
  onAdd: (t: Trace, jpeg: Uint8Array<ArrayBuffer>) => Promise<void>;
  onChange: (t: Trace | undefined) => void;
};

/** 가진 도면을 밑에 깔고, 실제 크기에 맞춰요 */
export function TracePanel({ floor, center, cryptoKey, drawings, missing, ruler, onRuler, slip, onSlip, onAdd, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [source, setSource] = useState<TraceSource | null>(null);
  const [listed, setListed] = useState(false);
  const [sized, setSized] = useState(false);
  const t = floor.trace;

  useEffect(() => () => source?.close(), [source]);

  async function run(text: string, work: () => Promise<void>) {
    setBusy(text);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "이 파일은 열 수 없어요. PDF나 사진으로 다시 해 보세요.");
    } finally {
      setBusy("");
    }
  }
  const lay = async (img: TraceImage) => {
    // 크기를 모르면 긴 쪽을 20m로 두고, 두 점으로 맞추게 해요
    const k = img.mm ?? 20_000 / Math.max(img.w, img.h);
    await onAdd({ x: center[0] - (img.w * k) / 2, y: center[1] - (img.h * k) / 2, k, rot: 0, w: img.w, h: img.h, alpha: img.mm ? 0.85 : 0.6 }, img.jpeg);
    setSource(null);
    setSized(Boolean(img.mm));
    onRuler(img.mm ? null : { pts: [] });
  };
  const open = (get: () => Promise<{ file: Uint8Array<ArrayBuffer>; name: string }>) =>
    run("도면을 여는 중…", async () => {
      const { file, name } = await get(), s = await openTrace(file, name);
      if (s.names.length === 1) await s.draw(1).then(lay).finally(s.close);
      else setSource(s);
    });

  if (busy) return <p role="status" className="py-4 text-center text-[14px] text-mute">{busy}</p>;
  const failed = error && <p role="alert" className="text-[13px] text-warn">{error}</p>;

  if (source) {
    return (
      <div className="space-y-3">
        <p className="text-[14px] font-semibold">어느 장을 깔까요?</p>
        <ul className="max-h-[320px] divide-y divide-line overflow-y-auto rounded-2xl ring-1 ring-line">
          {source.names.map((n, i) => <li key={i}><button type="button" className="w-full px-4 py-3 text-left text-[14px] hover:bg-sand" onClick={() => run("도면을 까는 중…", async () => lay(await source.draw(i + 1)))}>{n}</button></li>)}
        </ul>
        {failed}
        <button type="button" className="btn-soft w-full" onClick={() => setSource(null)}>취소</button>
      </div>
    );
  }

  if (!t) {
    return (
      <div className="space-y-3">
        <p className="text-[13px] text-mute">{floor.name} 평면도를 흐리게 깔아 두고 그 위에 방을 따라 그려요. 도면 파일은 이 기기 안에서만 열고, 밑에 깐 그림은 내 암호로 잠가 저장해요.</p>
        <input
          ref={input}
          type="file"
          accept=".pdf,.dwg,.jpg,.jpeg,.png,.webp"
          hidden
          data-testid="trace-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > MAX_DRAWING) return setError("파일이 너무 커요. 30MB까지 열 수 있어요.");
            void open(async () => ({ file: new Uint8Array(await f.arrayBuffer()), name: f.name }));
          }}
        />
        <button type="button" className="btn-primary w-full" onClick={() => input.current?.click()}>파일이나 사진 고르기</button>
        {drawings.length > 0 && (listed
          ? <VaultList cryptoKey={cryptoKey} drawings={drawings} onPick={(d, name) => open(async () => {
              const had = openedFile(d.id), file = had ?? (await download(cryptoKey, d));
              if (!had) keepFile(cryptoKey, d.id, file);
              return { file: file.slice(), name };
            })} />
          : <button type="button" className="btn-ghost w-full" onClick={() => setListed(true)}>도면 보관함에서 고르기</button>)}
        {failed}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {missing && <p className="text-[13px] text-warn">밑에 깔았던 도면을 찾지 못했어요. 치우고 다시 깔아 주세요.</p>}
      {ruler ? (
        <RulerPanel key={ruler.pts.length} ruler={ruler} onCancel={() => onRuler(null)} onLength={(mm) => { onChange(turnTrace(t, ruler.pts[0], 0, mm / dist(ruler.pts[0], ruler.pts[1]))); onRuler(null); }} onLevel={() => { onChange(turnTrace(t, ruler.pts[0], levelDeg(ruler.pts[0], ruler.pts[1]))); onRuler(null); }} />
      ) : (
        <>
          {sized && <p className="text-[14px]">CAD 도면이라 실제 크기로 깔았어요. 집이 비스듬하게 그려져 있으면 방향만 맞춰 주세요.</p>}
          <button type="button" className="btn-primary w-full" onClick={() => { onSlip(false); onRuler({ pts: [] }); }}>길이와 방향 맞추기</button>
          <Check checked={slip} onChange={onSlip}>도면만 끌어서 옮기기</Check>
          <label className="block">
            <span className="mb-1 block text-[13px] font-semibold text-mute">도면 진하기</span>
            <input key={t.alpha} type="range" min={0.1} max={1} step={0.05} defaultValue={t.alpha} className="w-full accent-ink" onPointerUp={(e) => onChange({ ...t, alpha: Number(e.currentTarget.value) })} onKeyUp={(e) => onChange({ ...t, alpha: Number(e.currentTarget.value) })} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className="chip" onClick={() => onChange(turnTrace(t, traceMid(t), 90))}>도면 90도 돌리기</button>
            <button type="button" className="chip text-warn" onClick={() => { onSlip(false); onChange(undefined); }}>도면 치우기</button>
          </div>
          <p className="text-[13px] text-mute">다 맞췄으면 위에서 &lsquo;방&rsquo;을 눌러 따라 그려 주세요.</p>
        </>
      )}
      {failed}
    </div>
  );
}

function RulerPanel({ ruler, onCancel, onLength, onLevel }: { ruler: Ruler; onCancel: () => void; onLength: (mm: number) => void; onLevel: () => void }) {
  const [text, setText] = useState("");
  const two = ruler.pts.length === 2 && dist(ruler.pts[0], ruler.pts[1]) > 1, mm = Number(text.replace(/[,\s]/g, ""));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (mm >= 100 && mm <= 200_000) onLength(mm);
      }}
    >
      <p className="text-[14px]">{two ? "두 점 사이의 실제 길이를 적어 주세요. 다시 누르면 새로 짚어요." : ruler.pts.length ? "이제 반대쪽 끝을 눌러 주세요." : "그림에서 길이를 아는 벽의 한쪽 끝을 눌러 주세요. 두 손가락으로 벌리면 크게 볼 수 있어요."}</p>
      {two && (
        <>
          <label className="block"><span className="mb-1 block text-[13px] font-semibold text-mute">도면에 적힌 길이 (mm)</span><input className="input py-2.5" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} placeholder="3,600이라고 적혀 있으면 3600" /></label>
          <button className="btn-primary w-full" disabled={!(mm >= 100 && mm <= 200_000)}>이 길이로 맞추기</button>
          <button type="button" className="btn-soft w-full" onClick={onLevel}>이 선이 똑바르게 도면 돌리기</button>
        </>
      )}
      <button type="button" className="block w-full text-center text-[13px] text-mute underline" onClick={onCancel}>그만두기</button>
    </form>
  );
}

function VaultList({ cryptoKey, drawings, onPick }: { cryptoKey: CryptoKey; drawings: LockedDrawing[]; onPick: (d: LockedDrawing, fileName: string) => void }) {
  const [rows, setRows] = useState<{ d: LockedDrawing; title: string; file: string }[] | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all(drawings.map((d) => unlockInfo(cryptoKey, d.id, d.info).then((i) => ({ d, title: i.title, file: i.fileName }), () => null))).then((all) => {
      if (live) setRows(all.flatMap((r) => (r && typeOf(r.file)?.view ? [r] : [])).sort((a, b) => a.title.localeCompare(b.title, "ko", { numeric: true })));
    });
    return () => {
      live = false;
    };
  }, [cryptoKey, drawings]);
  if (!rows) return <p className="text-[13px] text-mute">도면 이름을 불러오는 중…</p>;
  if (!rows.length) return <p className="text-[13px] text-mute">밑에 깔 수 있는 도면이 보관함에 없어요.</p>;
  return (
    <ul className="max-h-[280px] divide-y divide-line overflow-y-auto rounded-2xl ring-1 ring-line">
      {rows.map((r) => <li key={r.d.id}><button type="button" className="flex w-full gap-2 px-4 py-3 text-left text-[14px] hover:bg-sand" onClick={() => onPick(r.d, r.file)}><span className="flex-1 font-semibold">{r.title}</span><span className="text-mute">{extOf(r.file).toUpperCase()}</span></button></li>)}
    </ul>
  );
}
