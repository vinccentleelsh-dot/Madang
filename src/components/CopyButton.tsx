"use client";

import { useState } from "react";

export function CopyButton({ text, label = "링크 복사" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-primary w-full"
      onClick={async () => {
        if (navigator.share) {
          try {
            await navigator.share({ url: text, title: "우리 집 정보" });
            return;
          } catch {}
        }
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? "복사했어요 ✓" : label}
    </button>
  );
}
