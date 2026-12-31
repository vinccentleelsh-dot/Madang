"use client";

import { useEffect } from "react";
import { dropCopies } from "@/lib/houseCopy";

/** 로그아웃했거나 그림을 지운 뒤: 이 기기에 남긴 집 모형을 지워요 */
export function ForgetHouse() {
  useEffect(() => void dropCopies(), []);
  return null;
}
