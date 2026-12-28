"use client";

import { useEffect } from "react";
import { COMPLEX_COOKIE, COMPLEX_COOKIE_AGE } from "@/lib/complexChoice";

/**
 * 창을 두 개 열고 한쪽에서 단지를 바꾸면, 다른 창에서 쓴 공지나 장부가 엉뚱한 단지에 들어갈 수 있습니다.
 * 그래서 지금 만지는 창에 보이는 단지로 쿠키를 맞춥니다.
 */
export function KeepComplex({ id }: { id: string }) {
  useEffect(() => {
    const keep = () => {
      const want = `${COMPLEX_COOKIE}=${id}`;
      if (document.cookie.split("; ").includes(want)) return;
      document.cookie = `${want}; path=/; max-age=${COMPLEX_COOKIE_AGE}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    };
    const events = ["focus", "pointerdown", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, keep, true));
    return () => events.forEach((e) => window.removeEventListener(e, keep, true));
  }, [id]);
  return null;
}
