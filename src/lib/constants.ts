export const HOUSE_TYPES = [
  { value: "detached", label: "도심 단독주택", hint: "주택가 단독 필지" },
  { value: "rural", label: "전원주택", hint: "마당 넓은 교외·농촌" },
  { value: "townhouse", label: "타운하우스·단지", hint: "여러 집이 모인 단지" },
  { value: "hanok", label: "한옥", hint: "목구조·기와" },
] as const;

export const STRUCTURES = [
  { value: "wood", label: "목조" },
  { value: "concrete", label: "철근콘크리트" },
  { value: "steel", label: "경량철골" },
  { value: "masonry", label: "조적(벽돌)" },
  { value: "unknown", label: "잘 몰라요" },
] as const;

export const HEATING = [
  { value: "gas", label: "도시가스 보일러" },
  { value: "oil", label: "기름 보일러" },
  { value: "lpg", label: "LPG" },
  { value: "electric", label: "전기·히트펌프" },
  { value: "wood", label: "화목" },
] as const;

export const PRODUCT_CATEGORIES = [
  { value: "light", label: "조명·전기" },
  { value: "water", label: "수도·배관" },
  { value: "heat", label: "냉난방" },
  { value: "exterior", label: "외장·지붕" },
  { value: "paint", label: "페인트·마감" },
  { value: "garden", label: "정원·조경" },
  { value: "tool", label: "공구·장비" },
  { value: "appliance", label: "가전" },
  { value: "interior", label: "인테리어" },
  { value: "bbq", label: "바베큐·야외" },
  { value: "etc", label: "기타" },
] as const;

export const PLACES = ["마당", "데크", "현관", "외벽", "지붕", "거실", "주방", "욕실", "다락", "창고", "보일러실", "주차장", "텃밭"];

export const BOARDS = [
  { value: "local", label: "동네" },
  { value: "qa", label: "질문" },
  { value: "brag", label: "우리 집 자랑" },
] as const;

export const TOPICS = [
  { value: "garden", label: "정원" },
  { value: "maintenance", label: "유지관리" },
  { value: "construction", label: "공사" },
  { value: "interior", label: "인테리어" },
  { value: "bbq", label: "요리·바베큐" },
  { value: "etc", label: "기타" },
] as const;

export const TOOL_KINDS = [
  { value: "garden", label: "정원 장비" },
  { value: "power", label: "전동공구" },
  { value: "clean", label: "청소·세척" },
  { value: "ladder", label: "사다리·작업대" },
  { value: "bbq", label: "바베큐·캠핑" },
  { value: "etc", label: "기타" },
] as const;

export const REVIEW_TAGS = ["약속 시간 잘 지켜요", "상태가 좋았어요", "사용법을 친절히 알려줘요", "깨끗하게 돌려줬어요", "다음에도 빌려주고 싶어요"];
export const THANKS = ["커피 한 잔", "텃밭 채소", "직접 구운 빵", "마음만"];

export const TIMELINE_KINDS: Record<string, { label: string; color: string }> = {
  purchase: { label: "구매", color: "bg-moss-100 text-moss-700" },
  repair: { label: "수리", color: "bg-amber-100 text-amber-800" },
  construction: { label: "공사", color: "bg-orange-100 text-orange-800" },
  garden: { label: "정원", color: "bg-lime-100 text-lime-800" },
  task: { label: "관리", color: "bg-sky-100 text-sky-800" },
  rental: { label: "나눔", color: "bg-violet-100 text-violet-800" },
  note: { label: "메모", color: "bg-stone-100 text-stone-700" },
};

/** 이웃 범위 (km). 좌표가 없으면 같은 시·군·구로 묶습니다. */
export const NEIGHBOR_RADIUS_KM = 2;

export function labelOf<T extends readonly { value: string; label: string }[]>(list: T, v: string | null | undefined) {
  return list.find((x) => x.value === v)?.label ?? v ?? "";
}
