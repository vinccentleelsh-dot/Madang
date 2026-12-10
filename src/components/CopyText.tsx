"use client";

import { useState } from "react";

/** 계좌번호처럼 짧은 글자를 바로 복사합니다 (공유 창 없이). */
export function CopyText({ text, label = "복사" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-soft !px-3 !py-1.5 text-[13px]"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "복사됨 ✓" : label}
    </button>
  );
}
