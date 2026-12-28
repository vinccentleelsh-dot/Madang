"use client";

import Script from "next/script";
import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { placeFromPostcode, placeFromText, type Place } from "@/lib/complexFind";
import { cn } from "@/lib/util";

/** 주소 찾기 버튼. 우편번호 서비스가 열리지 않으면 직접 적게 합니다. */
export function AddressPicker({ onPick, q, label, className = "btn-primary w-full", disabled }: { onPick: (p: Place) => void; q?: string; label: string; className?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  function search() {
    if (!window.daum?.Postcode || !box.current) return setManual(true);
    setOpen(true);
    new window.daum.Postcode({
      width: "100%",
      height: "100%",
      oncomplete: (d) => {
        setOpen(false);
        onPick(placeFromPostcode(d));
      },
    }).embed(box.current, { q });
  }

  function typed() {
    const p = placeFromText(text);
    if (!p.address || !p.sigungu || !/\d/.test(p.address)) return setError("시·군·구부터 번호까지 적어 주세요");
    setError(null);
    onPick(p);
  }

  return (
    <div className="space-y-3">
      <Script src="https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js" strategy="afterInteractive" />
      {manual ? (
        <div className="space-y-2">
          <label className="label !mb-0">주소<input className="input mt-1" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), typed())} placeholder="예: 경기 양평군 양서면 솔내길 6" maxLength={80} /></label>
          {error && <p className="text-[13px] text-warn">{error}</p>}
          <button type="button" className={className} onClick={typed} disabled={disabled}><Search size={18} strokeWidth={1.9} aria-hidden />이 주소로 찾기</button>
        </div>
      ) : (
        <button type="button" className={className} onClick={search} disabled={disabled}><Search size={18} strokeWidth={1.9} aria-hidden />{label}</button>
      )}
      <div ref={box} className={cn("h-[420px] overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_var(--color-line)]", !open && "hidden")} />
    </div>
  );
}

/** 고른 주소를 폼에 함께 보냅니다 */
export function PlaceFields({ place }: { place: Place }) {
  return Object.entries(place).map(([k, v]) => <input key={k} type="hidden" name={`place.${k}`} value={v} />);
}
