"use client";

import { useActionState } from "react";
import { PhotoPicker } from "@/components/PhotoPicker";
import { SubmitButton } from "@/components/SubmitButton";
import { RADIO_CHIP } from "@/components/ui";
import { LOG_KINDS } from "@/lib/plantLog";
import { addLog, type LogState } from "../actions";

/** 기록 남기기. 저장하면 부모가 key를 바꿔 빈 폼으로 되돌려요 */
export function LogForm({ plantId, today }: { plantId: string; today: string }) {
  const [state, action, pending] = useActionState<LogState, FormData>(addLog.bind(null, plantId), undefined);
  return (
    <form action={action} className="card space-y-3.5 p-4">
      <h2 className="font-bold">기록 남기기</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="무엇을 했나요">
        {LOG_KINDS.map((k) => (
          <label key={k.key} className={RADIO_CHIP}>
            <input type="radio" name="kind" value={k.key} required className="sr-only" />
            {k.label}
          </label>
        ))}
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] text-mute">언제</span>
        <input type="date" name="date" className="input" defaultValue={today} max={today} required />
      </label>
      <textarea name="memo" className="input min-h-20" maxLength={500} placeholder="메모 (선택, 예: 복합비료 두 줌, 새순이 많이 났어요)" aria-label="메모" />
      <PhotoPicker name="imageIds" max={4} label="사진" />
      {state?.error && <p className="text-[13px] text-warn" role="alert">{state.error}</p>}
      <SubmitButton disabled={pending}>기록하기</SubmitButton>
    </form>
  );
}
