import { cn } from "@/lib/util";

/**
 * 마당 풍경 위에 글을 얹는 배너. 글이 놓이는 쪽은 짙게 깔아 흰 글씨가 또렷해요.
 * tall은 세로로 긴 자리: 글은 위, 집은 아래 (phone이면 휴대폰에서만)
 */
export function Scene({ src, tall, className, children }: { src: string; tall?: "phone" | "always"; className?: string; children?: React.ReactNode }) {
  const night = src.includes("night");
  const shade = night ? "from-[#1b2450] via-[#1b2450]/75 to-transparent" : "from-[#17539a] via-[#17539a]/70 to-transparent";
  return (
    <div className={cn("relative isolate overflow-hidden text-white", night ? "bg-[#1b2450]" : "bg-[#17539a]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className={cn("absolute inset-x-0 bottom-0 -z-20 w-full object-cover", !tall ? "h-full object-[56%_50%]" : "h-[74%] object-[74%_50%]", tall === "phone" && "pc:h-full pc:object-[56%_50%]")}
      />
      {/* tall: 그림은 아래 74%에 두고, 그 위쪽 하늘은 바탕색에서 이어지게 */}
      {tall && <div aria-hidden className={cn("absolute inset-x-0 top-[25.5%] -z-10 h-[36%] bg-gradient-to-b", shade, tall === "phone" && "pc:hidden")} />}
      {tall !== "always" && <div aria-hidden className={cn("absolute inset-y-0 left-0 -z-10 w-[72%] bg-gradient-to-r pc:w-[52%]", shade, tall && "max-pc:hidden")} />}
      {children}
    </div>
  );
}
