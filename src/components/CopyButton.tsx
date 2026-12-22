"use client";

import { useState } from "react";
import { cn } from "@/lib/util";

/** 누르면 클립보드에 복사만 합니다. */
export function CopyButton({ text, label = "링크 복사", className }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      type="button"
      className={cn(className ?? "btn-primary w-full")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("done");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 2000);
      }}
    >
      {state === "done" ? "복사했어요" : state === "failed" ? "복사하지 못했어요" : label}
    </button>
  );
}
