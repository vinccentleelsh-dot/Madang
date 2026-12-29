"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Art } from "@/components/art";
import { currentSubscription, detectSupport, isOwner } from "@/lib/pushClient";
import { ChevronRight } from "lucide-react";

/** 이 기기에서 아직 알림을 켜지 않았으면 켜는 화면으로 안내해요 */
export function PushInvite({ userId }: { userId: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    (async () => {
      const support = detectSupport();
      if (support === "none") return;
      setShow(support !== "ok" || Notification.permission !== "granted" || !isOwner(userId) || !(await currentSubscription()));
    })().catch(() => {});
  }, [userId]);
  if (!show) return null;
  return (
    <Link href="/notifications/settings" className="tap mb-4 flex items-center gap-4 rounded-[var(--radius-card)] bg-[#fff3dc] p-5">
      <Art name="mega" size={52} />
      <span className="flex-1">
        <span className="block text-[16px] font-extrabold">마당을 닫아 두어도 알림 받기</span>
        <span className="mt-0.5 block text-[14px] text-ink/65">한파 전날 저녁, 할 일 기한, 단지 공지를 놓치지 않게 알려 드려요.</span>
      </span>
      <ChevronRight size={18} className="shrink-0 opacity-70" aria-hidden />
    </Link>
  );
}
