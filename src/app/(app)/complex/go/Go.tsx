"use client";

import { startTransition, useEffect, useRef } from "react";
import { Header } from "@/components/ui";
import { switchComplex } from "../actions";

export function Go({ complexId, to }: { complexId: string; to?: string }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    startTransition(() => switchComplex(complexId, to));
  }, [complexId, to]);
  return (
    <>
      <Header title="우리 단지" />
      <main className="p-4"><p className="text-[14px] text-mute" role="status">단지를 여는 중이에요</p></main>
    </>
  );
}
