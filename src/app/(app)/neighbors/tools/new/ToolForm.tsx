"use client";

import { useActionState, useState } from "react";
import { TOOL_KINDS } from "@/lib/constants";
import { PhotoPicker } from "@/components/PhotoPicker";
import { createTool } from "../actions";

export function ToolForm({ hasComplex, complexName }: { hasComplex: boolean; complexName: string | null }) {
  const [state, action, pending] = useActionState(createTool, undefined);
  const [kind, setKind] = useState("garden");
  const [scope, setScope] = useState("neighborhood");
  return (
    <form action={action} className="space-y-4">
      <div>
        <p className="label">사진 찍기 (필수)</p>
        <PhotoPicker name="imageId" max={1} label="장비 사진" capture />
      </div>
      <div>
        <label className="label" htmlFor="name">이름 (필수)</label>
        <input id="name" name="name" className="input" placeholder="예: 카처 고압세척기 K3" required />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {TOOL_KINDS.map((k) => (
          <button type="button" key={k.value} onClick={() => setKind(k.value)} className={kind === k.value ? "chip-on" : "chip"}>{k.label}</button>
        ))}
        <input type="hidden" name="kind" value={kind} />
      </div>
      <div>
        <label className="label" htmlFor="conditions">조건·주의점 (선택)</label>
        <textarea id="conditions" name="conditions" rows={2} className="input" placeholder="예: 세제는 쓴 만큼만 채워 주세요. 호스 연결부 조심" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="deposit">보증금 (선택)</label>
          <input id="deposit" name="deposit" className="input" placeholder="없음" />
        </div>
        <div>
          <label className="label" htmlFor="supply">소모품 (선택)</label>
          <input id="supply" name="supply" className="input" placeholder="예: 예초기 날 개인 지참" />
        </div>
      </div>
      <div>
        <p className="label">누구에게 빌려줄까요?</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setScope("neighborhood")} className={`card p-3 text-left ${scope === "neighborhood" ? "border-moss-600 ring-2 ring-moss-100" : ""}`}>
            <p className="font-semibold">동네 이웃</p>
            <p className="text-[12px] text-mute">약 2km 안</p>
          </button>
          <button type="button" disabled={!hasComplex} onClick={() => setScope("complex")} className={`card p-3 text-left disabled:opacity-50 ${scope === "complex" ? "border-moss-600 ring-2 ring-moss-100" : ""}`}>
            <p className="font-semibold">우리 단지만</p>
            <p className="text-[12px] text-mute">{hasComplex ? complexName : "내 집에서 단지 등록 후"}</p>
          </button>
        </div>
        <input type="hidden" name="scope" value={scope} />
      </div>
      <p className="rounded-xl bg-sand px-3.5 py-3 text-[13px] text-mute">쓰면서 닳는 고장(무뎌진 날, 오래된 배터리)은 변상 대상이 아니라고 빌리는 이웃에게 안내돼요.</p>
      {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "등록 중…" : "등록하기"}</button>
    </form>
  );
}
