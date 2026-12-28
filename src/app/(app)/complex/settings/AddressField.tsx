"use client";

import { useState } from "react";
import { AddressPicker, PlaceFields } from "@/components/AddressPicker";
import type { Place } from "@/lib/complexFind";

export function AddressField({ address, homeAddress }: { address: string; homeAddress: string }) {
  const [place, setPlace] = useState<Place | null>(null);
  const shown = place?.address || address;
  return (
    <div>
      <p className="label">단지 주소</p>
      {shown && <p className="mb-2 text-[15px]">{shown}</p>}
      <AddressPicker onPick={setPlace} q={address || homeAddress} label={shown ? "주소 바꾸기" : "주소 찾기"} className="btn-soft w-full" />
      {place && <PlaceFields place={place} />}
      <p className="mt-1 text-[12px] text-mute">단지 안의 아무 집 주소나 괜찮아요. 새로 온 이웃이 주소로 우리 단지를 찾을 때 써요.</p>
    </div>
  );
}
