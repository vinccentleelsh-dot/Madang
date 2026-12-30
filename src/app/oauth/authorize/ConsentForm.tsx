"use client";

import { useActionState } from "react";
import { GRANTS } from "@/lib/aiGrants";
import { decide } from "./actions";

export function ConsentForm({ params, clientName }: { params: Record<string, string>; clientName: string }) {
  const [state, action, pending] = useActionState(decide, undefined);
  const picked = state?.grants;
  return (
    <form action={action} className="space-y-4">
      {["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "resource", "state"].map(
        (k) => params[k] != null && <input key={k} type="hidden" name={k} value={params[k]} />,
      )}
      <ul className="card divide-y divide-line">
        {GRANTS.map((g) => (
          <li key={g.value}>
            <label className="flex cursor-pointer items-start gap-3 px-4 py-3.5">
              <input type="checkbox" name="grant" value={g.value} defaultChecked={picked ? picked.includes(g.value) : g.on} className="mt-0.5 size-5 shrink-0 accent-ink" />
              <span className="flex-1">
                <span className="block font-semibold">{g.label}</span>
                <span className="text-[13px] text-mute">{g.hint}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
      <div className="flex gap-2">
        <button name="answer" value="no" className="btn-ghost" disabled={pending}>취소</button>
        <button name="answer" value="yes" className="btn-primary flex-1" disabled={pending}>{pending ? "연결하는 중…" : `${clientName} 연결하기`}</button>
      </div>
    </form>
  );
}
