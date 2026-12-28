"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Building2, MapPin } from "lucide-react";
import { AddressPicker } from "@/components/AddressPicker";
import type { Place } from "@/lib/complexFind";
import { findComplexes, joinFound, type Found } from "./actions";
import { CreateForm, ResidentChoice } from "./JoinForms";

/** 단지 만들기의 첫 단계: 주소로 이미 있는 단지를 찾고, 없으면 그 자리에서 새 단지를 등록합니다. */
export function FindComplex({ homeAddress, atHome }: { homeAddress: string; atHome?: Found | null }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [found, setFound] = useState<Found | null>(atHome?.list.length ? atHome : null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const latest = useRef(0);

  function look(p: Place) {
    const turn = ++latest.current;
    setPlace(p);
    setFound(null);
    setCreating(false);
    setError(null);
    start(async () => {
      try {
        const r = await findComplexes(p);
        if (turn === latest.current) setFound(r);
      } catch {
        if (turn === latest.current) setError("찾지 못했어요. 잠시 뒤 다시 해 주세요.");
      }
    });
  }

  const none = place && found && found.list.length === 0;
  const exact = found?.list[0]?.match === "exact";
  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4">
        <h3 className="font-bold">주소로 우리 단지 찾기</h3>
        <p className="text-[13px] text-mute">이웃이 먼저 만든 단지가 있으면 가입을 요청하고, 없으면 바로 새 단지를 등록해요.</p>
        {place && <p className="flex items-start gap-2 text-[15px] font-semibold"><MapPin size={18} strokeWidth={1.8} className="mt-0.5 shrink-0 text-faint" aria-hidden />{place.address}</p>}
        <AddressPicker onPick={look} q={homeAddress} label={place ? "다른 주소로 찾기" : "주소 찾기"} className={place || found ? "btn-soft w-full" : "btn-primary w-full"} disabled={busy} />
        <p role="status" className="text-[13px] text-mute empty:hidden">{busy ? "이 주소에 있는 단지를 찾는 중이에요" : none ? "이 주소로 등록된 단지가 아직 없어요. 아래에서 바로 등록할 수 있어요." : ""}</p>
        {error && <p className="text-[13px] text-warn">{error}</p>}
      </section>

      {found && found.list.length > 0 && (
        <section className="space-y-3">
          <h3 className="section-title">{place ? "찾은 단지" : "우리 집 주소로 찾은 단지"}</h3>
          {found.list.map((c) => <FoundCard key={c.id} c={c} />)}
          {place && exact && !creating && <button type="button" className="btn-ghost w-full" onClick={() => setCreating(true)}>우리 단지가 아니에요. 새로 등록할게요</button>}
        </section>
      )}
      {found?.waiting && <p className="px-1 text-[13px] text-mute">이 주소로 들어온 새 단지 신청을 운영자가 확인하고 있어요. 열리면 여기에서 찾아 가입할 수 있어요.</p>}
      {place && found && found.list.length > 0 && !exact && <h3 className="section-title">여기에 우리 단지가 없으면</h3>}
      {place && found && (!exact || creating) && <CreateForm key={place.address} place={place} approval={found.approval} />}
    </div>
  );
}

function FoundCard({ c }: { c: Found["list"][number] }) {
  const [state, action, pending] = useActionState(joinFound.bind(null, c.id), undefined);
  return (
    <form action={action} className="card space-y-3 p-4">
      <div className="flex items-center gap-3">
        <span className="icon-tile size-11"><Building2 size={21} strokeWidth={1.8} aria-hidden /></span>
        <div>
          <p className="font-display text-[18px] font-extrabold">{c.name}</p>
          <p className="text-[13px] text-mute">{c.match === "exact" ? "이 주소가 있는 단지예요" : "가까이 있는 단지예요. 우리 단지가 맞는지 이름을 확인해 주세요"}</p>
        </div>
      </div>
      {c.joined ? (
        <p className="text-[14px] text-mute">이미 들어가 있거나 승인을 기다리는 단지예요.</p>
      ) : (
        <>
          <label className="label !mb-0">운영진에게 남길 말 (선택)<input name="note" className="input mt-1" placeholder="예: 33번지 초록이네예요" maxLength={80} /></label>
          <ResidentChoice />
          <button className="btn-primary w-full" disabled={pending}>{pending ? "보내는 중…" : "가입 요청 보내기"}</button>
          {state?.error && <p className="text-[13px] text-warn">{state.error}</p>}
          <p className="text-[12px] text-mute">그 단지의 회장·총무님이 승인하면 들어갈 수 있어요.</p>
        </>
      )}
    </form>
  );
}
