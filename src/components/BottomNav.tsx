"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, CalendarCheck, House, KeyRound, Package, UsersRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/util";

type Tab = { href: string; label: string; Icon: LucideIcon };

const TABS: Tab[] = [
  { href: "/home", label: "홈", Icon: House },
  { href: "/products", label: "제품 기록", Icon: Package },
  { href: "/care", label: "관리", Icon: CalendarCheck },
  { href: "/neighbors", label: "이웃", Icon: UsersRound },
  { href: "/my", label: "내 집", Icon: KeyRound },
];

const COMPLEX_TAB: Tab = { href: "/complex", label: "단지", Icon: Building2 };

export function BottomNav({ complex = false }: { complex?: boolean }) {
  const path = usePathname();
  // 단지 회원이면 '이웃' 앞에 '단지' 탭을 넣습니다.
  const tabs = complex ? [...TABS.slice(0, 3), COMPLEX_TAB, ...TABS.slice(3)] : TABS;
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] px-3 pb-[max(10px,env(safe-area-inset-bottom))]"
      style={{ viewTransitionName: "bottom-nav" }}
    >
      {/* 떠 있는 유리 막대: 뒤가 흐리게 비치고 위쪽 가장자리에 빛이 맺혀요 */}
      <ul
        className={cn(
          "grid rounded-[26px] bg-[#fbfaf7]/94 p-1.5 backdrop-blur-2xl backdrop-saturate-150",
          "shadow-[inset_0_1px_0_rgb(255_255_255/0.9),0_0_0_1px_rgb(40_36_28/0.07),0_14px_34px_-12px_rgb(20_30_24/0.3)]",
          tabs.length === 6 ? "grid-cols-6" : "grid-cols-5",
        )}
      >
        {tabs.map(({ href, label, Icon }) => {
          const on = path === href || path.startsWith(href + "/");
          return (
            <li key={href}>
              <Link
                href={href}
                transitionTypes={["tab"]}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-[20px] pb-1.5 pt-2 text-[10.5px] tracking-[-0.01em] transition-[color,background,box-shadow,transform] duration-200 active:scale-95",
                  on ? "lacquer font-semibold !text-white" : "text-faint hover:text-mute",
                )}
              >
                <Icon size={21} strokeWidth={on ? 2 : 1.6} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
