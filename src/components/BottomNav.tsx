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
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className={cn("grid", tabs.length === 6 ? "grid-cols-6" : "grid-cols-5")}>
        {tabs.map(({ href, label, Icon }) => {
          const on = path === href || path.startsWith(href + "/");
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className={cn("flex flex-col items-center gap-1 pb-2 pt-1.5 text-[11px]", on ? "font-bold text-moss-700" : "text-mute")}
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", on && "bg-moss-50")}>
                  <Icon size={21} strokeWidth={on ? 2.3 : 1.8} aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
