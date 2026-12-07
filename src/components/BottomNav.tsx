"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/util";

const TABS = [
  { href: "/home", label: "홈", icon: "🏡" },
  { href: "/products", label: "제품 기록", icon: "📦" },
  { href: "/care", label: "관리", icon: "🗓️" },
  { href: "/neighbors", label: "이웃", icon: "🤝" },
  { href: "/my", label: "내 집", icon: "🔑" },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="grid grid-cols-5">
        {TABS.map((t) => {
          const on = path === t.href || path.startsWith(t.href + "/");
          return (
            <li key={t.href}>
              <Link href={t.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", on ? "font-bold text-moss-700" : "text-mute")}>
                <span className={cn("text-[20px] transition", on ? "" : "grayscale opacity-70")}>{t.icon}</span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
