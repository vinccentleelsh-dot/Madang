import { cn } from "@/lib/util";

/*
 * 색이 있는 그림은 여기서만 골라요. 파일은 public/art, 만드는 코드는 scripts/art.mjs.
 * 뜻은 늘 옆의 글이 전하니 그림은 화면 낭독기에서 건너뛰어요(alt="").
 */
export type ArtName =
  | "lamp" | "paint" | "thermo" | "tap" | "mower" | "drill" | "ladder" | "mega" | "vote" | "wallet" | "phone" | "map" | "book" | "pin"
  | "flame" | "window" | "leaf" | "house" | "nail" | "fridge" | "sofa" | "grill" | "box" | "shield" | "toolbox" | "washer" | "folder" | "camera" | "chat";

export function Art({ name, size = 36, className }: { name: ArtName; size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/art/${name}.svg`} alt="" width={size} height={size} className={cn("shrink-0", className)} />;
}

/** 옅은 회색 자리에 담은 물건 그림 */
export function ArtTile({ name, className, size = 30 }: { name: ArtName; className?: string; size?: number }) {
  return <span className={cn("icon-tile", className ?? "size-12")}><Art name={name} size={size} /></span>;
}

/** 제품 갈래마다의 그림과 바탕색 (사진이 없을 때) */
export const PRODUCT_ART: Record<string, { art: ArtName; tint: string }> = {
  light: { art: "lamp", tint: "bg-[#fff3dc]" },
  water: { art: "tap", tint: "bg-[#e3f1ff]" },
  heat: { art: "thermo", tint: "bg-[#ffe9e1]" },
  exterior: { art: "house", tint: "bg-[#e9edf6]" },
  paint: { art: "paint", tint: "bg-[#f3eae2]" },
  garden: { art: "mower", tint: "bg-[#e2f4e8]" },
  tool: { art: "drill", tint: "bg-[#fff3d1]" },
  appliance: { art: "fridge", tint: "bg-[#edf1f7]" },
  interior: { art: "sofa", tint: "bg-[#e6eeff]" },
  bbq: { art: "grill", tint: "bg-[#ffe9e1]" },
  etc: { art: "box", tint: "bg-[#f6ede3]" },
};

/** 빌려주는 장비 갈래 */
export const TOOL_ART: Record<string, { art: ArtName; tint: string }> = {
  garden: { art: "mower", tint: "bg-[#e2f4e8]" },
  power: { art: "drill", tint: "bg-[#fff3d1]" },
  clean: { art: "washer", tint: "bg-[#e3f1ff]" },
  ladder: { art: "ladder", tint: "bg-[#ffeee0]" },
  bbq: { art: "grill", tint: "bg-[#ffe9e1]" },
  etc: { art: "toolbox", tint: "bg-[#edf1f7]" },
};

/** 할 일 분야 */
export const AREA_ART: Record<string, ArtName> = {
  exterior: "house", water: "tap", heat: "flame", garden: "leaf", safety: "shield", interior: "window", roof: "house", etc: "nail",
};

const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"] as const;

/** 지금(한국 시간)의 계절과 낮밤에 맞는 마당 풍경 */
export function sceneSrc(now = new Date()) {
  const k = new Date(now.getTime() + 9 * 3600e3);
  const h = k.getUTCHours();
  return `/art/scene-${SEASONS[k.getUTCMonth()]}-${h >= 7 && h < 18 ? "day" : "night"}.svg`;
}
