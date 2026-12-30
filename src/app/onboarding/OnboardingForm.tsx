"use client";

import Script from "next/script";
import { useActionState, useRef, useState } from "react";
import { HOUSE_TYPES, STRUCTURES } from "@/lib/constants";
import { cn } from "@/lib/util";
import { saveHome } from "./actions";
import { fillRegion } from "@/lib/address";
import { Search } from "lucide-react";

type Addr = { address: string; sido: string; sigungu: string; village: string };

declare global {
  interface Window {
    daum?: {
      Postcode: new (o: { oncomplete: (d: Record<string, string>) => void; width?: string; height?: string }) => {
        embed: (el: HTMLElement, o?: { q?: string }) => void;
      };
    };
  }
}

export function OnboardingForm({
  defaults,
  submitLabel = "준비 완료",
  next,
}: {
  defaults?: Partial<Addr> & { houseType?: string; structure?: string; name?: string };
  submitLabel?: string;
  next?: string | null;
}) {
  const [state, action, pending] = useActionState(saveHome, undefined);
  const [step, setStep] = useState(defaults?.address ? 2 : 1);
  const [addr, setAddr] = useState<Addr>({
    address: defaults?.address ?? "",
    sido: defaults?.sido ?? "",
    sigungu: defaults?.sigungu ?? "",
    village: defaults?.village ?? "",
  });
  const [houseType, setHouseType] = useState(defaults?.houseType ?? "");
  const [structure, setStructure] = useState(defaults?.structure ?? "unknown");
  const [manual, setManual] = useState(false);
  const [pcOpen, setPcOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  function openPostcode() {
    if (!window.daum?.Postcode || !box.current) {
      setManual(true);
      return;
    }
    setPcOpen(true);
    new window.daum.Postcode({
      width: "100%",
      height: "100%",
      oncomplete: (d) => {
        const village = d.bname2 || d.bname || d.bname1 || "";
        setAddr({
          address: d.roadAddress || d.jibunAddress || d.address,
          sido: d.sido,
          sigungu: d.sigungu,
          village: d.bname1 && d.bname2 ? `${d.bname1} ${d.bname2}`.trim() : village,
        });
        setPcOpen(false);
      },
    }).embed(box.current);
  }

  return (
    <form action={action} className="flex min-h-[calc(100dvh-3.5rem)] flex-col p-5">
      <Script src="https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js" strategy="afterInteractive" />
      <p className="eyebrow">{step} / 2</p>

      {/* 1단계: 주소 */}
      <div className={cn(step !== 1 && "hidden")}>
        <h2 className="mt-2 text-[24px] font-display font-extrabold leading-snug">우리 집 주소만<br />알려 주세요</h2>
        <p className="mt-2 text-[15px] text-mute">주소 하나로 지역 날씨, 계절 할 일, 2km 안 이웃을 바로 맞춰 드려요.</p>
        <div className="mt-6 space-y-3">
          {addr.address ? (
            <div className="card p-4">
              <p className="font-semibold">{addr.address}</p>
              <p className="mt-1 text-[13px] text-mute">{addr.sido} {addr.sigungu} · {addr.village}</p>
            </div>
          ) : null}
          {!manual && (
            <button type="button" className="btn-ghost w-full" onClick={openPostcode}>
              <Search size={18} strokeWidth={1.9} aria-hidden />{addr.address ? "주소 다시 찾기" : "주소 찾기"}
            </button>
          )}
          <div ref={box} className={cn("h-[420px] overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_var(--color-line)]", !pcOpen && "hidden")} />
          {manual && (
            <div className="space-y-2">
              <input className="input" placeholder="도로명 주소 (예: 경기 양평군 양서면 ○○길 12)" value={addr.address} onChange={(e) => setAddr({ ...addr, address: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <input className="input" placeholder="시·도" value={addr.sido} onChange={(e) => setAddr({ ...addr, sido: e.target.value })} />
                <input className="input" placeholder="시·군·구" value={addr.sigungu} onChange={(e) => setAddr({ ...addr, sigungu: e.target.value })} />
                <input className="input" placeholder="읍면동·마을" value={addr.village} onChange={(e) => setAddr({ ...addr, village: e.target.value })} />
              </div>
            </div>
          )}
          {!manual && (
            <button type="button" className="text-[13px] text-mute underline" onClick={() => setManual(true)}>
              직접 입력할게요
            </button>
          )}
          <p className="rounded-xl bg-sand px-3.5 py-3 text-[13px] leading-relaxed text-ink">
            정확한 주소는 이웃에게 보이지 않아요. &ldquo;약 800m · {addr.village || "솔내마을"}&rdquo;처럼 거리와 마을 이름만 보여요.
          </p>
        </div>
        <div className="mt-8">
          <button
            type="button"
            className="btn-primary w-full"
            disabled={addr.address.trim().length < 4}
            onClick={() => {
              setAddr(fillRegion(addr));
              setStep(2);
            }}
          >
            다음
          </button>
          {addr.address.trim().length < 4 && (
            <p className="mt-2 text-center text-[13px] text-mute">주소를 찾거나 적으면 다음으로 넘어갈 수 있어요</p>
          )}
        </div>
      </div>

      {/* 2단계: 집 형태 */}
      <div className={cn(step !== 2 && "hidden", "flex flex-1 flex-col")}>
        <h2 className="mt-2 text-[24px] font-display font-extrabold">어떤 집에 사세요?</h2>
        <p className="mt-2 text-[15px] text-mute">집 형태에 맞는 점검표와 계절 할 일을 골라 드려요.</p>
        <p className="label mt-6">집 형태</p>
        <div className="grid grid-cols-2 gap-2">
          {HOUSE_TYPES.map((h) => (
            <button
              type="button"
              key={h.value}
              onClick={() => setHouseType(h.value)}
              className={cn("card tap px-4 py-3.5 text-left", houseType === h.value && "bg-sand ring-2 ring-ink")}
            >
              <p className="font-semibold">{h.label}</p>
              <p className="text-[12px] text-mute">{h.hint}</p>
            </button>
          ))}
        </div>
        <p className="label mt-5">구조 (몰라도 괜찮아요)</p>
        <div className="flex flex-wrap gap-2">
          {STRUCTURES.map((s) => (
            <button type="button" key={s.value} onClick={() => setStructure(s.value)} className={structure === s.value ? "chip-on" : "chip"}>
              {s.label}
            </button>
          ))}
        </div>
        <label className="label mt-5" htmlFor="name">집 이름 (선택)</label>
        <input id="name" name="name" className="input" placeholder="예: 흰둥이네 집" defaultValue={defaults?.name} maxLength={30} />

        {next && <input type="hidden" name="next" value={next} />}
        <input type="hidden" name="address" value={addr.address} />
        <input type="hidden" name="sido" value={addr.sido} />
        <input type="hidden" name="sigungu" value={addr.sigungu} />
        <input type="hidden" name="village" value={addr.village} />
        <input type="hidden" name="houseType" value={houseType} />
        <input type="hidden" name="structure" value={structure} />

        {state?.error && <p className="mt-4 text-[14px] text-warn">{state.error}</p>}
        <div className="mt-auto flex gap-2 pt-8">
          <button type="button" className="btn-ghost" onClick={() => setStep(1)}>이전</button>
          <button className="btn-primary flex-1" disabled={!houseType || pending}>
            {pending ? "준비하는 중…" : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
