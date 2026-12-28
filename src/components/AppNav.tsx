"use client";

import Link from "next/link";
import Form from "next/form";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { Bell, Building2, CalendarCheck, House, Package, Plus, Search, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/util";

type Tab = { href: string; label: string; Icon: LucideIcon };
type Props = { complex?: boolean };
/** 안 읽은 알림 수와 그중 가장 최근 것의 id */
type Unread = { count: number; latest: string | null };

const TABS: Tab[] = [
  { href: "/home", label: "홈", Icon: House },
  { href: "/products", label: "제품 기록", Icon: Package },
  { href: "/care", label: "관리", Icon: CalendarCheck },
  { href: "/neighbors", label: "이웃", Icon: UsersRound },
  { href: "/my", label: "내 집", Icon: UserRound },
];

const COMPLEX_TAB: Tab = { href: "/complex", label: "단지", Icon: Building2 };

// 단지 회원이면 '이웃' 앞에 '단지' 탭을 넣습니다.
const tabsFor = (complex: boolean) => (complex ? [...TABS.slice(0, 3), COMPLEX_TAB, ...TABS.slice(3)] : TABS);
const isOn = (path: string, href: string) => path === href || path.startsWith(href + "/");

/** 휴대폰: 아래에 붙은 탭 */
export function BottomNav({ complex = false }: Props) {
  const path = usePathname();
  const tabs = tabsFor(complex);
  return (
    <nav
      aria-label="메뉴"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t border-line bg-white pb-[env(safe-area-inset-bottom)] pc:hidden"
      style={{ viewTransitionName: "bottom-nav" }}
    >
      <ul className={cn("grid px-1", tabs.length === 6 ? "grid-cols-6" : "grid-cols-5")}>
        {tabs.map(({ href, label, Icon }) => {
          const on = isOn(path, href);
          return (
            <li key={href}>
              <Link
                href={href}
                transitionTypes={["tab"]}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] transition-[color,transform] duration-200 active:scale-95",
                  on ? "font-bold text-ink" : "font-medium text-[#7d838e]",
                )}
              >
                <Icon size={23} strokeWidth={on ? 2.4 : 1.8} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** PC: 위쪽에 붙은 메뉴 (로고, 메뉴, 찾기, 기록, 알림) */
export function TopNav({ complex = false, unread }: Props & { unread: Unread }) {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-30 hidden h-[72px] bg-white/95 backdrop-blur-xl pc:block" style={{ viewTransitionName: "top-nav" }}>
      <div className="mx-auto flex h-full max-w-[1160px] items-center gap-6 px-8 xl:gap-8">
        <Link href="/home" transitionTypes={["tab"]} className="flex shrink-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-8 rounded-[9px]" />
          <span className="font-display text-[22px] font-extrabold">마당</span>
        </Link>
        <nav aria-label="메뉴">
          <ul className="flex items-center gap-1">
            {tabsFor(complex).map(({ href, label }) => {
              const on = isOn(path, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    transitionTypes={["tab"]}
                    aria-current={on ? "page" : undefined}
                    className={cn("block whitespace-nowrap rounded-full px-2.5 py-2 text-[16px] transition-colors hover:bg-sand xl:px-3.5", on ? "font-extrabold text-ink" : "font-semibold text-mute hover:text-ink")}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <Form action="/search" role="search" className="relative min-w-0">
            <Search size={18} strokeWidth={2} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute" aria-hidden />
            <input
              type="search"
              name="q"
              aria-label="제품, 공지, 이웃 글 찾기"
              placeholder="제품, 공지, 이웃 글 찾기"
              className="h-11 w-full max-w-[250px] rounded-full bg-sand pl-11 pr-4 text-[14px] outline-none placeholder:text-mute focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--color-ink)]"
            />
          </Form>
          <Link href="/products/new" className="btn-sm hidden shrink-0 !px-4 !py-2.5 xl:inline-flex"><Plus size={16} strokeWidth={2.4} aria-hidden />제품 기록하기</Link>
          <NavBell {...unread} />
        </div>
      </div>
    </header>
  );
}

const SEEN = "madang-notif-seen";
const seenId = () => {
  try {
    return sessionStorage.getItem(SEEN);
  } catch {
    return null;
  }
};
const noChange = () => () => {};

/**
 * 종 모양 알림 단추. PC 메뉴의 수는 처음 연 때의 것이라 그대로 남으므로,
 * 알림 화면을 열었으면 그때까지의 알림은 본 것으로 치고 숫자를 감춰요.
 */
export function NavBell({ count, latest }: Unread) {
  const path = usePathname();
  const here = path === "/notifications";
  const seen = useSyncExternalStore(noChange, seenId, () => null);
  useEffect(() => {
    if (!here || !latest) return;
    try {
      sessionStorage.setItem(SEEN, latest);
    } catch {
      // 저장을 막아 둔 브라우저에서는 숫자가 남아 있을 뿐이에요
    }
  }, [here, latest]);
  const n = here || (latest && latest === seen) ? 0 : count;
  return (
    <Link href="/notifications" className="relative grid size-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-sand active:bg-sand" aria-label={n > 0 ? `알림 ${n}개` : "알림"}>
      <Bell size={22} strokeWidth={2} aria-hidden />
      {n > 0 && <span className="absolute right-0 top-0 grid min-w-[18px] place-items-center rounded-full bg-point px-1 text-[11px] font-bold leading-[18px] text-ink ring-2 ring-white">{n > 99 ? "99+" : n}</span>}
    </Link>
  );
}
