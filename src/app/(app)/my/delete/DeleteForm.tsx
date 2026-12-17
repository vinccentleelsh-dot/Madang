"use client";

import { useActionState } from "react";
import { deleteMyAccount, type DeleteState } from "./actions";

export function DeleteForm({ needPassword }: { needPassword: boolean }) {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteMyAccount, undefined);
  return (
    <form action={action} className="card space-y-4 p-4">
      {needPassword && (
        <div>
          <label className="label" htmlFor="password">비밀번호</label>
          <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
        </div>
      )}
      <div>
        <label className="label" htmlFor="confirm">확인을 위해 &lsquo;탈퇴&rsquo;라고 적어 주세요</label>
        <input id="confirm" name="confirm" className="input" autoComplete="off" placeholder="탈퇴" required />
      </div>
      {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
      <button className="btn w-full bg-warn text-white" disabled={pending}>
        {pending ? "지우는 중…" : "탈퇴하고 모든 기록 지우기"}
      </button>
    </form>
  );
}
