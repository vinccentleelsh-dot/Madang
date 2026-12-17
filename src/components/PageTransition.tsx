"use client";

import { ViewTransition } from "react";
import { usePathname } from "next/navigation";

/**
 * 주소가 바뀔 때 화면을 부드럽게 바꿔요.
 * - 뒤로(Header의 ‹): 왼쪽에서 들어와요  → Link transitionTypes={["nav-back"]}
 * - 아래 탭: 제자리에서 살짝 떠올라요     → Link transitionTypes={["tab"]}
 * - 그 밖의 이동: 오른쪽에서 들어와요
 * 같은 주소에서 검색·필터만 바뀌거나 저장 후 새로 고칠 때는 움직이지 않아요.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const map = { "nav-back": "page-back", tab: "page-tab", default: "page-forward" };
  return (
    <ViewTransition key={path} enter={map} exit={map} default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
