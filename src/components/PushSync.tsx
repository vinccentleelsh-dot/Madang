"use client";

import { useEffect } from "react";
import { resume } from "@/lib/pushClient";

const DONE = "madang-push-synced";

/** 알림을 켜 둔 기기로 들어오면, 로그인마다 한 번 서버의 기기 정보를 새로 맞춰요 */
export function PushSync({ userId, session }: { userId: string; session: string }) {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(DONE) === session) return;
      sessionStorage.setItem(DONE, session);
    } catch {
      return;
    }
    resume(userId).catch(() => {});
  }, [userId, session]);
  return null;
}
