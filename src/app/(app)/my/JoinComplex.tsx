"use client";

import { useActionState } from "react";
import { joinComplex } from "./actions";

export function JoinComplex() {
  const [state, action, pending] = useActionState(joinComplex, undefined);
  return (
    <form action={action} className="flex gap-2">
      <input name="code" className="input uppercase" placeholder="초대 코드 8자리" maxLength={8} required />
      <button className="btn-ghost shrink-0" disabled={pending}>참여</button>
      {state?.error && <p className="text-[13px] text-warn">{state.error}</p>}
    </form>
  );
}
