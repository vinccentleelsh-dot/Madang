import Link from "next/link";
import { cn } from "@/lib/util";

export function Header({ title, back, right }: { title: string; back?: string; right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-paper/95 px-4 backdrop-blur">
      {back && (
        <Link href={back} className="-ml-2 grid size-9 place-items-center rounded-full text-xl hover:bg-sand" aria-label="뒤로">
          ‹
        </Link>
      )}
      <h1 className="flex-1 truncate text-[18px] font-bold">{title}</h1>
      {right}
    </header>
  );
}

export function Empty({ icon = "🌱", title, children }: { icon?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
      <div className="text-3xl">{icon}</div>
      <p className="font-semibold">{title}</p>
      {children && <div className="text-[14px] text-mute">{children}</div>}
    </div>
  );
}

export function Thumb({ src, alt = "", className, fallback = "📦" }: { src?: string | null; alt?: string; className?: string; fallback?: string }) {
  return (
    <div className={cn("grid shrink-0 place-items-center overflow-hidden rounded-xl bg-sand text-2xl", className ?? "size-14")}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="size-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <span aria-hidden>{fallback}</span>
      )}
    </div>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", className ?? "bg-moss-50 text-moss-700")}>{children}</span>;
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-sand px-3.5 py-3 text-[13px] leading-relaxed text-mute">{children}</p>;
}

/** 숨긴 라디오·체크박스를 감싼 label에 쓰는 칩 스타일 */
export const RADIO_CHIP = "chip cursor-pointer has-[:checked]:border-moss-600 has-[:checked]:bg-moss-600 has-[:checked]:text-white";
