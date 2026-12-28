import Link from "next/link";
import { ChevronLeft, Package, Sprout, type LucideIcon } from "lucide-react";
import { Art, type ArtName } from "@/components/art";
import { cn } from "@/lib/util";

export function Header({ title, back, right }: { title: string; back?: string; right?: React.ReactNode }) {
  return (
    <header
      className="app-header sticky top-0 z-20 flex h-14 items-center gap-1 bg-white/92 px-4 backdrop-blur-xl pc:static pc:z-auto pc:h-auto pc:bg-transparent pc:pb-2 pc:pt-9 pc:backdrop-blur-none"
      style={{ viewTransitionName: "app-header" }}
    >
      {back && (
        <Link
          href={back}
          transitionTypes={["nav-back"]}
          className="-ml-2.5 grid size-10 place-items-center rounded-full text-ink transition-colors hover:bg-sand active:bg-sand"
          aria-label="뒤로"
        >
          <ChevronLeft size={24} strokeWidth={2} aria-hidden />
        </Link>
      )}
      <h1 className="font-display flex-1 truncate text-[20px] font-extrabold pc:text-[30px]">{title}</h1>
      {right}
    </header>
  );
}

/** 빈 화면: 무엇이 들어오는지 + 왜 비었는지 + 어떻게 시작하는지 */
export function Empty({
  icon: Icon = Sprout,
  art,
  title,
  children,
  action,
}: {
  icon?: LucideIcon;
  /** 있으면 선 아이콘 대신 물건 그림 */
  art?: ArtName;
  title: string;
  children?: React.ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-11 text-center">
      {art ? (
        <Art name={art} size={76} className="mb-2" />
      ) : (
        <div className="icon-tile mb-2 size-14">
          <Icon size={26} strokeWidth={1.7} aria-hidden />
        </div>
      )}
      <p className="font-display text-[18px] font-extrabold">{title}</p>
      {children && <div className="max-w-[290px] text-[14px] leading-relaxed text-mute">{children}</div>}
      {action && <Link href={action.href} className="btn-primary mt-3 px-6">{action.label}</Link>}
    </div>
  );
}

export function Thumb({
  src,
  alt = "",
  className,
  fallback: Fallback = Package,
  art,
}: {
  src?: string | null;
  alt?: string;
  className?: string;
  fallback?: LucideIcon;
  /** 사진이 없을 때 보일 갈래 그림 (PRODUCT_ART, TOOL_ART) */
  art?: { art: ArtName; tint: string };
}) {
  return (
    <div className={cn("grid shrink-0 place-items-center overflow-hidden rounded-2xl text-faint", !src && art ? art.tint : "bg-sand", className ?? "size-14")}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="size-full object-cover" referrerPolicy="no-referrer" />
      ) : art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/art/${art.art}.svg`} alt="" className="size-[56%] object-contain" />
      ) : (
        <Fallback size={22} strokeWidth={1.6} aria-hidden />
      )}
    </div>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", className ?? "bg-sand text-ink")}>{children}</span>;
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-sand px-4 py-3.5 text-[13px] leading-relaxed text-mute">{children}</p>;
}

/**
 * PC에서 두 칸으로 나누는 main (휴대폰은 위에서 아래로 한 줄).
 * 바로 아래에 칸 두 개를 두고, 스크롤 등장(reveal)은 main이 아니라 칸에 붙여요.
 */
export const PC_SPLIT = "page-wide p-4 pc:grid pc:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] pc:items-start pc:gap-8";
/** PC_SPLIT의 칸. 휴대폰에서 칸 사이를 띄워요. 칸 안 간격(space-y)은 쓰는 곳에서 정해요 */
export const PC_COL = "reveal not-last:mb-4 pc:not-last:mb-0";
/** 휴대폰은 한 장에 이어진 목록, PC는 두 줄로 나눈 카드. 안의 li에는 PC_CARD를 붙여요 */
export const PC_CARDS = "card divide-y divide-line pc:grid pc:grid-cols-2 pc:gap-3 pc:divide-y-0 pc:rounded-none pc:[background:none] pc:shadow-none";
export const PC_CARD = "pc:card pc:overflow-hidden";

/** 오른쪽 끝의 › 대신 쓰는 화살표 */
export { ChevronRight as Chevron } from "lucide-react";

/** 숨긴 라디오·체크박스를 감싼 label에 쓰는 칩 스타일 */
export const RADIO_CHIP = "chip cursor-pointer has-[:checked]:solid has-[:checked]:text-white";
