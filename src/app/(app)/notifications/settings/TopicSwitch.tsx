"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/util";
import { setPushTopic } from "../actions";

export function TopicSwitch({ topic, label, hint, on: saved }: { topic: string; label: string; hint: string; on: boolean }) {
  const [on, setOn] = useState(saved);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const flip = () => {
    const next = !on;
    setOn(next);
    setFailed(false);
    start(async () => {
      try {
        await setPushTopic(topic, next);
      } catch {
        setOn(!next);
        setFailed(true);
      }
    });
  };
  return (
    <button type="button" role="switch" aria-checked={on} disabled={busy} onClick={flip} className="flex w-full items-center gap-4 px-4 py-3.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        <span className="block text-[13px] leading-snug text-mute">{hint}</span>
        {failed && <span className="block text-[13px] text-warn">저장하지 못했어요. 다시 눌러 주세요.</span>}
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200", on ? "bg-ink" : "bg-[#d5d9e0]")} aria-hidden>
        <span className={cn("absolute left-0.5 top-0.5 size-6 rounded-full bg-white transition-transform duration-200", on && "translate-x-5")} />
      </span>
    </button>
  );
}
