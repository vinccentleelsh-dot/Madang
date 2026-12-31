"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Maximize, Minimize, X } from "lucide-react";
import { lotsOf, placeOf, sunAt, wrongModelFile, type ComplexModel } from "@/lib/complexModel";
import type { ComplexMap } from "@/lib/parcels";
import { cn } from "@/lib/util";
import { readModelFile, saveModel } from "@/app/(app)/complex/model/actions";
import type { View } from "./scene";
import { Stage } from "./Stage";

export type ModelUnit = { id: string; lotNo: string; occupied: boolean; road: string };
const SEASONS = [
  { month: 6, label: "여름" },
  { month: 3, label: "봄·가을" },
  { month: 12, label: "겨울" },
];
const PANEL = 332; // PC에서 모형 위에 뜨는 단추판이 가리는 너비
const clock = (h: number) => `${h < 12 ? "오전" : h < 13 ? "낮" : "오후"} ${h >= 13 ? Math.floor(h) - 12 : Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/** 단지 3D 모형 보기. officer는 모형 파일을 올려 바로 바꿔 볼 수 있어요 */
export function ModelView({ map, units, mine, model: stored, saved, officer }: { map: ComplexMap; units: ModelUnit[]; mine: string | null; model: ComplexModel; saved: boolean; officer: boolean }) {
  const [draft, setDraft] = useState<{ model: ComplexModel; matched: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const model = draft?.model ?? stored;
  const data = useMemo(() => ({ map, units, mine, model }), [map, units, mine, model]);
  const lots = useMemo(() => lotsOf(map, units, model), [map, units, model]);
  const [selected, setSelected] = useState<number | null>(null);
  const [look, setLook] = useState<{ to: View; n: number }>();
  const [labels, setLabels] = useState(true);
  const [month, setMonth] = useState(3);
  const [hour, setHour] = useState(11);
  const [full, setFull] = useState(false);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const q = matchMedia("(min-width: 56rem)");
    const set = () => setWide(q.matches);
    set();
    q.addEventListener("change", set);
    return () => q.removeEventListener("change", set);
  }, []);
  // 크게 보기: 뒤 화면이 같이 움직이지 않게 하고, Esc로 닫아요
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", key);
    };
  }, [full]);

  const go = (to: View) => {
    setLook((l) => ({ to, n: (l?.n ?? 0) + 1 }));
    setSelected(to === "home" ? lots.findIndex((l) => l.unitId === mine) : null);
  };
  const open = (file: File | undefined) =>
    file &&
    start(async () => {
      setError(null);
      const wrong = wrongModelFile(file);
      if (wrong) return setError(wrong);
      const res = await readModelFile(await file.text());
      if (!res.ok) return setError(res.message);
      setDraft(res);
      go("all");
    });
  const save = () =>
    draft &&
    start(async () => {
      const res = await saveModel(draft.model);
      if (res?.error) return setError(res.error);
      setDraft(null);
    });

  const lot = selected === null ? undefined : lots[selected];
  const unit = lot?.unitId ? units.find((u) => u.id === lot.unitId) : undefined;
  const dark = sunAt(month, 21, hour, placeOf(map)).up <= 0;
  const hasHome = mine !== null && lots.some((l) => l.unitId === mine);
  const hilly = lots.some((l) => l.h !== lots[0].h);

  return (
    <div className="space-y-4">
      {draft ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sand p-4" role="status">
          <p className="mr-auto text-[15px]">땅 {draft.matched}곳에 맞춰 넣었어요. <b>아직 저장하지 않았어요.</b></p>
          <button type="button" className="btn-ghost" onClick={() => setDraft(null)} disabled={busy}>취소</button>
          <button type="button" className="btn-primary" onClick={save} disabled={busy}>{busy ? "저장하는 중…" : "이 모형으로 저장"}</button>
        </div>
      ) : (
        officer && !saved && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sand p-4">
            <p className="mr-auto text-[15px] pc:max-w-[720px]"><b>지금 보이는 집은 땅 크기에 맞춰 저절로 세운 집이에요.</b><br />실제 지붕과 땅 높이로 만든 <b>모형 파일(.json)</b>이 있으면 올려 주세요. PDF, 사진, 캐드 도면은 여기에 올릴 수 없어요. 파일이 없으면 위의 &lsquo;집 모양 고치기&rsquo;에서 직접 맞추면 돼요.</p>
            <FileButton className="btn-primary" busy={busy} onFile={open}>모형 파일(.json) 올리기</FileButton>
          </div>
        )
      )}
      {error && <p role="alert" className="rounded-2xl bg-sand px-4 py-3 text-[15px] text-warn">{error}</p>}

      <div className={cn(full ? "fixed inset-0 z-50 flex flex-col bg-white" : "relative space-y-4")}>
        <div className={cn("relative", full && "min-h-0 flex-1")}>
          <Stage data={data} selected={selected} onPick={setSelected} month={month} hour={hour} labels={labels} look={look} cover={wide ? PANEL : 0} className={full ? "h-full rounded-none" : "h-[56vh] min-h-[340px] pc:h-[76vh] pc:min-h-[600px]"} />
          <button type="button" onClick={() => setFull(!full)} className="icon-tile tap absolute left-3 top-3 size-11" aria-label={full ? "작게 보기" : "화면 가득 보기"}>
            {full ? <Minimize size={18} strokeWidth={2} aria-hidden /> : <Maximize size={18} strokeWidth={2} aria-hidden />}
          </button>
        </div>
        <div className={cn("space-y-5 pc:absolute pc:z-10 pc:right-4 pc:top-4 pc:max-h-[calc(100%-2rem)] pc:w-[316px] pc:overflow-y-auto pc:rounded-[var(--radius-card)] pc:bg-white pc:p-5 pc:shadow-[0_8px_30px_rgb(0_0_0/0.12)]", full && "max-pc:max-h-[44dvh] max-pc:overflow-y-auto max-pc:p-4")}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="보는 자리">
            <button type="button" className="chip" onClick={() => go("all")}>전체</button>
            {hasHome && <button type="button" className="chip" onClick={() => go("home")}>우리 집</button>}
            <button type="button" className="chip" onClick={() => go("top")}>위에서</button>
            <button type="button" className={labels ? "chip-on" : "chip"} aria-pressed={labels} onClick={() => setLabels(!labels)}>번지</button>
          </div>
          {lot ? (
            <section className="space-y-3 rounded-2xl bg-sand p-4" aria-live="polite">
              <div className="flex items-start justify-between">
                <p className="font-display text-[20px] font-extrabold">{unit ? `${lot.name || unit.road || "번지 없음"}${lot.name ? "번지" : ""}${unit.id === mine ? " · 우리 집" : ""}` : lot.name || "길·공용 땅"}</p>
                <button type="button" onClick={() => setSelected(null)} className="-mr-2 -mt-2 grid size-10 place-items-center rounded-full hover:bg-white active:bg-white" aria-label="닫기"><X size={20} strokeWidth={2} aria-hidden /></button>
              </div>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[15px]">
                {unit && <Row k="지금" v={unit.occupied ? "입주" : "미입주"} />}
                {unit?.road && <Row k="도로명" v={unit.road} />}
                <Row k="넓이" v={`${lot.m2.toLocaleString()}㎡ (${Math.round(lot.m2 / 3.3058)}평)`} />
                {hilly && !lot.common && <Row k="땅 높이" v={`${lot.h.toFixed(1)}m`} />}
              </dl>
              {lot.auto && <p className="text-[13px] text-mute">집 모양은 땅 크기에 맞춰 넣은 것이라 실제와 달라요.</p>}
              {unit && <Link href={`/complex/units?unit=${unit.id}`} className="btn-ghost w-full">이 집 정보</Link>}
            </section>
          ) : (
            <p className="text-[14px] text-mute">왼쪽 아래 &lsquo;돌리기&rsquo;와 &lsquo;옮기기&rsquo;를 고른 뒤 끌어 보세요. <span className="max-pc:hidden">마우스 오른쪽 단추로 끌어도 옮겨지고, 휠을 굴리면 커져요.</span><span className="pc:hidden">두 손가락으로 벌리면 커져요.</span> 땅을 누르면 번지와 넓이가 나와요.</p>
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
          {officer && saved && !draft && <FileButton className="text-[14px] text-mute underline" busy={busy} onFile={open}>모형 파일(.json) 다시 올리기</FileButton>}
        </div>
      </div>
    </div>
  );
}

function FileButton({ className, busy, onFile, children }: { className: string; busy: boolean; onFile: (f: File | undefined) => void; children: React.ReactNode }) {
  return (
    <label className={cn("cursor-pointer has-[:focus-visible]:outline-2", className)}>
      {busy ? "읽는 중…" : children}
      <input type="file" accept=".json,application/json" className="sr-only" disabled={busy} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <><dt className="text-mute">{k}</dt><dd className="font-semibold">{v}</dd></>;
}
