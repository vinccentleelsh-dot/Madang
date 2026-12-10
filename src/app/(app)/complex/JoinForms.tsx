"use client";

import { useActionState } from "react";
import { createComplex, joinComplex } from "./actions";

export function JoinForm() {
  const [state, action, pending] = useActionState(joinComplex, undefined);
  return (
    <form action={action} className="card space-y-3 p-4">
      <h3 className="font-bold">초대 코드로 들어가기</h3>
      <input name="code" className="input uppercase" placeholder="초대 코드 8자리" maxLength={8} required />
      <input name="note" className="input" placeholder="몇 번지 누구네인지 (예: 33번지 초록이네)" maxLength={80} />
      <div className="flex gap-2 text-[14px]">
        <label className="chip has-[:checked]:border-moss-600 has-[:checked]:bg-moss-600 has-[:checked]:text-white"><input type="radio" name="resident" value="yes" defaultChecked className="sr-only" />살고 있어요</label>
        <label className="chip has-[:checked]:border-moss-600 has-[:checked]:bg-moss-600 has-[:checked]:text-white"><input type="radio" name="resident" value="no" className="sr-only" />아직 입주 전 (필지 소유)</label>
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "보내는 중…" : "가입 요청"}</button>
      {state?.error && <p className="text-[13px] text-warn">{state.error}</p>}
      <p className="text-[12px] text-mute">회장·총무님이 승인하면 공지, 안건, 관리비 장부를 볼 수 있어요.</p>
    </form>
  );
}

export function CreateForm() {
  const [state, action, pending] = useActionState(createComplex, undefined);
  return (
    <form action={action} className="card space-y-3 p-4">
      <h3 className="font-bold">우리 단지 만들기 (운영진)</h3>
      <input name="name" className="input" placeholder="단지 이름 (예: 솔내마을)" required maxLength={40} />
      <input name="title" className="input" placeholder="내 역할 (예: 회장, 총무)" maxLength={20} />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[13px] text-mute">입주 세대 수<input name="households" inputMode="numeric" className="input mt-1" placeholder="20" /></label>
        <label className="text-[13px] text-mute">전체 필지 수<input name="lots" inputMode="numeric" className="input mt-1" placeholder="40" /></label>
      </div>
      <button className="btn-soft w-full" disabled={pending}>{pending ? "만드는 중…" : "만들고 초대 코드 받기"}</button>
      {state?.error && <p className="text-[13px] text-warn">{state.error}</p>}
    </form>
  );
}
