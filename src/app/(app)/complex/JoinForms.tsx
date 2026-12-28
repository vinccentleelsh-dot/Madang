"use client";

import { useActionState } from "react";
import { PlaceFields } from "@/components/AddressPicker";
import type { Place } from "@/lib/complexFind";
import { createComplex, joinComplex } from "./actions";

export function JoinForm() {
  const [state, action, pending] = useActionState(joinComplex, undefined);
  return (
    <form action={action} className="card space-y-3 p-4">
      <h3 className="font-bold">초대 코드로 들어가기</h3>
      <p className="text-[13px] text-mute">운영진에게 받은 코드를 넣으면 가입 요청이 가요.</p>
      <div>
        <label className="label" htmlFor="join-code">초대 코드</label>
        <input id="join-code" name="code" className="input uppercase tracking-widest" placeholder="8자리" maxLength={8} autoCapitalize="characters" autoComplete="off" required />
      </div>
      <div>
        <label className="label" htmlFor="join-note">운영진에게 남길 말 (선택)</label>
        <input id="join-note" name="note" className="input" placeholder="예: 33번지 초록이네예요" maxLength={80} />
      </div>
      <ResidentChoice />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "보내는 중…" : "가입 요청 보내기"}</button>
      {state?.error && <p className="text-[13px] text-warn">{state.error}</p>}
      <p className="text-[12px] text-mute">회장·총무님이 승인하면 공지, 안건, 관리비 장부를 볼 수 있어요.</p>
    </form>
  );
}

export function ResidentChoice() {
  return (
    <>
      <p className="label !mb-0">지금 단지에</p>
      <div className="flex gap-2 text-[14px]">
        <label className="chip cursor-pointer has-[:checked]:lacquer has-[:checked]:text-white"><input type="radio" name="resident" value="yes" defaultChecked className="sr-only" />살고 있어요</label>
        <label className="chip cursor-pointer has-[:checked]:lacquer has-[:checked]:text-white"><input type="radio" name="resident" value="no" className="sr-only" />아직 입주 전 (필지 소유)</label>
      </div>
    </>
  );
}

/** 새 단지 등록. 주소로 찾아 정확히 맞는 단지가 없으면 바로 나옵니다 (FindComplex) */
export function CreateForm({ place, approval }: { place: Place; approval: boolean }) {
  const [state, action, pending] = useActionState(createComplex, undefined);
  return (
    <form action={action} className="card space-y-3 p-4">
      <PlaceFields place={place} />
      <h3 className="font-bold">{approval ? "새 단지 신청하기" : "이 주소로 새 단지 등록하기"}</h3>
      <p className="text-[13px] text-mute">
        {approval
          ? "회장·총무처럼 단지를 맡은 분이 신청해요. 마당 운영자가 확인하면 단지가 열리고, 이웃에게 보낼 초대 코드가 나와요."
          : "단지 이름만 적으면 바로 열려요. 등록한 분이 대표가 되고, 이웃에게 보낼 초대 코드가 나와요."}
      </p>
      <div>
        <label className="label" htmlFor="c-name">단지 이름</label>
        <input id="c-name" name="name" className="input" placeholder="예: 솔내마을" required maxLength={40} />
      </div>
      <div>
        <label className="label" htmlFor="c-title">내 역할 (선택)</label>
        <input id="c-title" name="title" className="input" placeholder="예: 회장, 총무" maxLength={20} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="label">입주 세대 수 (선택)<input name="households" inputMode="numeric" className="input mt-1" placeholder="20" /></label>
        <label className="label">전체 필지 수 (선택)<input name="lots" inputMode="numeric" className="input mt-1" placeholder="40" /></label>
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? (approval ? "보내는 중…" : "등록하는 중…") : approval ? "새 단지 신청하기" : "단지 등록하기"}</button>
      {state?.error && <p className="text-[13px] text-warn">{state.error}</p>}
    </form>
  );
}
