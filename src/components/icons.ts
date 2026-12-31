// 분류별 선 아이콘 (lucide-react). 데이터에는 이모지를 두지 않고, 화면에서 이 표로 아이콘을 골라요.
import {
  Apple,
  BookOpen,
  Blocks,
  Building2,
  Carrot,
  Cherry,
  ClipboardList,
  Coins,
  DraftingCompass,
  Flame,
  Flower2,
  FolderOpen,
  Grape,
  HandHelping,
  Hammer,
  House,
  Layers,
  LayoutGrid,
  LeafyGreen,
  MapPinned,
  Phone,
  Pin,
  ShieldAlert,
  Shrub,
  Sofa,
  Sprout,
  Trash2,
  TreeDeciduous,
  TreePine,
  Droplets,
  Zap,
  type LucideIcon,
} from "lucide-react";

/** 단지 백과 종류 */
export const ITEM_KIND_ICON: Record<string, LucideIcon> = {
  wiki: BookOpen,
  vendor: Phone,
  equipment: Hammer,
  doc: FolderOpen,
  todo: Pin,
};

/** 단지 안내 분류 */
export const GUIDE_SECTION_ICON: Record<string, LucideIcon> = {
  fee: Coins,
  trash: Trash2,
  hall: Building2,
  roles: HandHelping,
  power: Zap,
  etc: ClipboardList,
};

/** 계절 할 일 분야 */
export const AREA_ICON: Record<string, LucideIcon> = {
  exterior: House,
  water: Droplets,
  heat: Flame,
  garden: Sprout,
  safety: ShieldAlert,
  interior: Sofa,
  roof: House,
  etc: ClipboardList,
};

/** 도면 종류 (src/lib/drawings.ts) */
export const DRAWING_ICON: Record<string, LucideIcon> = {
  set: Layers,
  plan: LayoutGrid,
  site: MapPinned,
  elevation: House,
  electric: Zap,
  plumbing: Droplets,
  structure: Blocks,
  garden: Sprout,
  etc: DraftingCompass,
};

/** 정원 식물 (src/content/plants.ts의 key) */
const PLANT_ICON: Record<string, LucideIcon> = {
  pine: TreePine,
  "crape-myrtle": TreeDeciduous,
  maple: TreeDeciduous,
  cherry: TreeDeciduous,
  magnolia: TreeDeciduous,
  zelkova: TreeDeciduous,
  boxwood: Shrub,
  privet: Shrub,
  azalea: Flower2,
  rose: Flower2,
  hydrangea: Flower2,
  lilac: Flower2,
  tulip: Flower2,
  "panicle-hydrangea": Flower2,
  nandina: Shrub,
  "dappled-willow": TreeDeciduous,
  fig: TreeDeciduous,
  hosta: Sprout,
  lawn: Sprout,
  persimmon: Apple,
  apple: Apple,
  jujube: Cherry,
  blueberry: Grape,
  grape: Grape,
  lettuce: LeafyGreen,
  cabbage: LeafyGreen,
  pepper: Carrot,
  tomato: Carrot,
  garlic: Carrot,
};

export const plantIcon = (key?: string | null): LucideIcon => (key && PLANT_ICON[key]) || Sprout;
