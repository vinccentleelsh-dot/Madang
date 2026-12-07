"use client";

import { useActionState, useMemo, useState } from "react";
import { requestRental } from "../actions";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];

export function RequestForm({ toolId, busy, today }: { toolId: string; busy: { start: string; end: string }[]; today: string }) {
  const [state, action, pending] = useActionState(requestRental.bind(null, toolId), undefined);
  const days = useMemo(() => {
    const out: { iso: string; dow: string; date: number; taken: boolean }[] = [];
    const base = new Date(today + "T00:00:00Z");
    for (let i = 0; i < 14; i++) {
      const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + i));
      const iso = d.toISOString().slice(0, 10);
      out.push({ iso, dow: DOW[d.getUTCDay()], date: d.getUTCDate(), taken: busy.some((b) => iso >= b.start && iso <= b.end) });
    }
    return out;
  }, [busy, today]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  function pick(iso: string) {
    if (!start || (start && end) || iso < start) {
      setStart(iso);
      setEnd("");
    } else {
      // 기본 2박 3일까지
      const max = new Date(Date.parse(start) + 2 * 864e5).toISOString().slice(0, 10);
      setEnd(iso > max ? max : iso);
    }
  }
  const label = start ? `${start.slice(5).replace("-", "/")}${end && end !== start ? ` ~ ${end.slice(5).replace("-", "/")}` : ""}` : "빌릴 날을 눌러 주세요";

  return (
    <form action={action} className="space-y-3">
      <p className="font-bold">언제 빌릴까요?</p>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {days.map((d) => {
          const inRange = start && d.iso >= start && d.iso <= (end || start);
          return (
            <button
              type="button"
              key={d.iso}
              disabled={d.taken}
              onClick={() => pick(d.iso)}
              className={`flex w-12 shrink-0 flex-col items-center rounded-xl border py-2 text-[13px] disabled:opacity-30 ${inRange ? "border-moss-600 bg-moss-600 text-white" : "border-line bg-white"}`}
            >
              <span className={d.dow === "일" || d.dow === "토" ? "font-semibold" : ""}>{d.dow}</span>
              <span className="text-[16px] font-bold">{d.date}</span>
            </button>
          );
        })}
      </div>
      <p className="text-[14px] text-moss-700">{label} · 기본 2박 3일, 1회 연장</p>
      <input type="hidden" name="start" value={start} />
      <input type="hidden" name="end" value={end || start} />
      <input name="message" className="input" placeholder="한 줄 메시지 (예: 데크 청소에 반나절 쓸게요)" />
      {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
      <button className="btn-primary w-full" disabled={!start || pending}>{pending ? "보내는 중…" : "대여 요청 보내기"}</button>
    </form>
  );
}
