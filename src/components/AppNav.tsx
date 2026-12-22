"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Building2, CalendarCheck, House, KeyRound, Package, Plus, UsersRound, type LucideIcon } from "lucide-react";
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

// 단지 회원이면 '이웃' 앞에 '단지' 탭을 넣습니다.
const tabsFor = (complex: boolean) => (complex ? [...TABS.slice(0, 3), COMPLEX_TAB, ...TABS.slice(3)] : TABS);
const isOn = (path: string, href: string) => path === href || path.startsWith(href + "/");

/** 휴대폰: 아래에 떠 있는 탭 */
export function BottomNav({ complex = false }: { complex?: boolean }) {
  const path = usePathname();
  const tabs = tabsFor(complex);
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] pc:hidden px-3 pb-[max(10px,env(safe-area-inset-bottom))]"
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
          const on = isOn(path, href);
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

/** PC: 왼쪽에 고정된 메뉴 */
export function SideNav({ complex = false }: { complex?: boolean }) {
  const path = usePathname();
  const links = [...tabsFor(complex), { href: "/notifications", label: "알림", Icon: Bell }];
  return (
    <nav
      aria-label="메뉴"
      className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-line bg-[#fbfaf7] px-4 py-6 pc:flex"
      style={{ viewTransitionName: "side-nav" }}
    >
      <Link href="/home" transitionTypes={["tab"]} className="flex items-center gap-2.5 px-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-8 rounded-[9px]" />
        <span className="font-display text-[20px] font-semibold">마당</span>
      </Link>
      <ul className="mt-8 space-y-1">
        {links.map(({ href, label, Icon }) => {
          const on = isOn(path, href);
          return (
            <li key={href}>
              <Link
                href={href}
                transitionTypes={["tab"]}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[15px] transition-[color,background] duration-200",
                  on ? "lacquer font-semibold" : "text-mute hover:bg-sand hover:text-ink",
                )}
              >
                <Icon size={19} strokeWidth={on ? 2 : 1.7} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/products/new" className="btn-soft mt-auto w-full">
        <Plus size={17} strokeWidth={2.2} aria-hidden />산 제품 기록하기
      </Link>
    </nav>
  );
}
