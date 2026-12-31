"use client";

import { useRef, useState } from "react";
import { ChevronRight, FileUp, Pencil, Sofa, type LucideIcon } from "lucide-react";
import { typeOf } from "@/lib/drawings";
import { planFromFile, type HousePlan } from "@/lib/housePlan";
import { newPlan, samplePlan } from "@/lib/housePlanEdit";

/** 그림 파일 고르기. 잘못된 파일이면 이유를 보여요 */
export function usePlanFile(onPlan: (p: HousePlan) => void) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const node = (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="plan-file"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const p = f.size < 5_000_000 ? planFromFile(await f.text()) : null;
          setError(
            p ? ""
            : typeOf(f.name) ? "도면이나 사진은 여기에 올릴 수 없어요. 고치기의 ‘도면 깔기’에서 밑에 깔고 따라 그려 주세요."
            : "마당에서 저장한 집 그림 파일이 아니에요. 이름이 .json으로 끝나는 파일을 골라 주세요.",
          );
          if (p) onPlan(p);
        }}
      />
      {error && <p role="alert" className="text-[13px] text-warn">{error}</p>}
    </>
  );
  return { node, open: () => input.current?.click() };
}

export function PlanStart({ onStart }: { onStart: (p: HousePlan, edit: boolean) => void }) {
  const file = usePlanFile((p) => onStart(p, false));
  const row = (Icon: LucideIcon, title: string, text: string, go: () => void) => (
    <button type="button" onClick={go} className="card tap flex w-full items-center gap-3.5 p-5 text-left">
      <span className="icon-tile size-11"><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
      <span className="flex-1">
        <span className="block font-bold">{title}</span>
        <span className="text-[13px] text-mute">{text}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
    </button>
  );
  return (
    <div className="mx-auto max-w-[560px] space-y-3">
      <div className="space-y-1.5 pb-2 pt-1">
        <h2 className="font-display text-[22px] font-extrabold">우리 집을 그려 볼까요?</h2>
        <p className="text-[14px] leading-relaxed text-mute">방을 네모로 끌어 놓으면 벽이 저절로 생겨요. 다 그리면 방마다 무슨 제품이 있는지 보고, 입체로도 돌려 볼 수 있어요.</p>
      </div>
      {row(Pencil, "새로 그리기", "가진 도면이나 사진을 밑에 깔고 따라 그릴 수 있어요", () => onStart(newPlan(), true))}
      {row(Sofa, "보기 집으로 연습하기", "다 그려진 집을 이리저리 바꿔 보며 익혀요", () => onStart(samplePlan(), true))}
      {row(FileUp, "그림 파일(.json) 불러오기", "마당에서 저장한 집 그림 파일만 돼요. PDF, 사진, 캐드 도면은 ‘새로 그리기’에서 밑에 깔아 주세요", file.open)}
      {file.node}
    </div>
  );
}
