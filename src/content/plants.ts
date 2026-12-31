// 수종별 정원 작업 시기 (중부지방 기준). care: [월, 작업 종류, 설명]
export type CareKind = "prune" | "fertilize" | "pest" | "plant" | "harvest" | "winter" | "water" | "mow";
export type Species = { key: string; name: string; aliases?: string[]; care: [number, CareKind, string][] };

export const CARE_LABEL: Record<CareKind, string> = {
  prune: "가지치기",
  fertilize: "비료",
  pest: "방제",
  plant: "심기",
  harvest: "수확",
  winter: "월동",
  water: "물주기",
  mow: "깎기",
};

export const SPECIES: Species[] = [
  { key: "pine", name: "소나무", care: [[5, "prune", "순자르기 (새순 1/2~2/3)"], [3, "pest", "솔잎혹파리·깍지벌레 방제"], [10, "prune", "묵은 잎 솎기"], [3, "fertilize", "유기질 비료 소량"]] },
  { key: "crape-myrtle", name: "배롱나무", aliases: ["목백일홍"], care: [[3, "prune", "작년 가지 짧게 전정"], [11, "winter", "줄기 감싸기 (중부 이북)"], [6, "pest", "진딧물·깍지벌레 확인"]] },
  { key: "maple", name: "단풍나무", care: [[2, "prune", "겨울 전정 (수액 오르기 전)"], [7, "pest", "하늘소 구멍 확인"], [3, "fertilize", "밑거름"]] },
  { key: "cherry", name: "벚나무", care: [[5, "prune", "꽃 진 직후 가볍게 전정"], [7, "pest", "미국흰불나방 방제"], [11, "fertilize", "가을 비료"]] },
  { key: "magnolia", name: "목련", care: [[5, "prune", "꽃 진 뒤 전정"], [3, "fertilize", "밑거름"]] },
  { key: "boxwood", name: "회양목", care: [[6, "prune", "형태 다듬기"], [9, "prune", "추석 전 정리"], [5, "pest", "회양목명나방 확인"]] },
  { key: "privet", name: "쥐똥나무", aliases: ["생울타리"], care: [[6, "prune", "생울타리 다듬기"], [9, "prune", "가을 다듬기"]] },
  { key: "azalea", name: "철쭉", aliases: ["영산홍", "진달래"], care: [[5, "prune", "꽃 진 직후 다듬기 (늦으면 꽃눈 잘림)"], [6, "pest", "방패벌레 확인"], [3, "fertilize", "산성 비료"]] },
  { key: "rose", name: "장미", care: [[3, "prune", "새순 위 전정"], [5, "pest", "진딧물·흰가루병"], [11, "winter", "밑동 흙·짚 덮기"], [6, "prune", "시든 꽃 자르기"]] },
  { key: "hydrangea", name: "수국", care: [[8, "prune", "꽃 진 뒤 꽃 아래 2마디 전정"], [11, "winter", "밑동 멀칭"], [4, "fertilize", "비료 (색 조절)"]] },
  { key: "panicle-hydrangea", name: "목수국", aliases: ["나무수국"], care: [[3, "prune", "새순 나기 전 작년 가지 짧게 (올해 자란 가지에 꽃이 펴요)"]] },
  { key: "nandina", name: "남천", care: [[3, "prune", "새순 나기 전 묵은 줄기부터 솎기"]] },
  { key: "dappled-willow", name: "삼색버드나무", aliases: ["삼색개키버들", "개키버들", "하쿠로니시키"], care: [[3, "prune", "새순 나기 전 짧게 (새 가지일수록 잎 색이 고와요)"], [3, "fertilize", "천천히 녹는 비료, 밑동 덮기"], [7, "prune", "가지 끝 가볍게 다듬기 (분홍 새잎이 다시 나요)"]] },
  { key: "lilac", name: "라일락", aliases: ["수수꽃다리"], care: [[5, "prune", "꽃 진 직후 전정"], [3, "fertilize", "밑거름"]] },
  { key: "zelkova", name: "느티나무", care: [[2, "prune", "죽은 가지 정리"], [7, "pest", "외줄면충 확인"]] },
  { key: "persimmon", name: "감나무", care: [[2, "prune", "겨울 전정"], [5, "pest", "탄저병 방제"], [10, "harvest", "수확"], [11, "fertilize", "가을 비료"]] },
  { key: "apple", name: "사과나무", care: [[2, "prune", "겨울 전정"], [3, "pest", "석회유황합제"], [5, "prune", "열매 솎기"], [10, "harvest", "수확"]] },
  { key: "fig", name: "무화과", care: [[2, "prune", "겨울 전정"], [9, "harvest", "익은 것부터 수확"], [11, "winter", "줄기 감싸기 (영하 7~8도에 얼어요)"]] },
  { key: "jujube", name: "대추나무", care: [[3, "prune", "전정"], [6, "pest", "빗자루병 확인"], [9, "harvest", "수확"]] },
  { key: "blueberry", name: "블루베리", care: [[2, "prune", "묵은 가지 솎기"], [4, "fertilize", "피트모스·산성 비료"], [7, "harvest", "수확"], [6, "pest", "새 그물"]] },
  { key: "grape", name: "포도나무", care: [[2, "prune", "전정"], [6, "pest", "봉지 씌우기"], [8, "harvest", "수확"]] },
  { key: "lawn", name: "잔디", aliases: ["들잔디", "켄터키블루그래스"], care: [[3, "fertilize", "깨우기 비료·배토"], [5, "mow", "깎기 시작"], [6, "mow", "2주 1회"], [7, "mow", "2주 1회"], [8, "mow", "2주 1회"], [9, "fertilize", "가을 비료"], [5, "pest", "잡초 제거"]] },
  { key: "hosta", name: "비비추", aliases: ["옥잠화"], care: [[4, "pest", "달팽이 확인"], [11, "prune", "시든 잎 정리"]] },
  { key: "tulip", name: "튤립", aliases: ["수선화", "히아신스", "알리움", "구근"], care: [[10, "plant", "구근 심기"], [6, "harvest", "잎 마르면 캐서 보관"]] },
  { key: "lettuce", name: "상추", care: [[4, "plant", "모종 심기"], [5, "harvest", "겉잎부터 수확"], [9, "plant", "가을 파종"]] },
  { key: "pepper", name: "고추", care: [[5, "plant", "모종 심기 (늦서리 뒤)"], [6, "prune", "지주·곁순 따기"], [8, "harvest", "홍고추 수확"], [7, "pest", "탄저병 방제"]] },
  { key: "tomato", name: "토마토", care: [[5, "plant", "모종 심기"], [6, "prune", "곁순 따기·지주"], [7, "harvest", "수확"]] },
  { key: "cabbage", name: "배추", care: [[8, "plant", "모종 심기 (8월 하순)"], [9, "pest", "배추흰나비 애벌레"], [11, "harvest", "김장 수확"]] },
  { key: "garlic", name: "마늘", care: [[10, "plant", "심기"], [11, "winter", "짚 덮기"], [6, "harvest", "수확"]] },
];

/** 이름으로 종류 찾기. '목수국'이 '수국'으로 잡히지 않게 가장 길게 맞는 것을 고르고, 없으면 앞부분만 적은 이름(예: 배롱)으로 찾습니다 */
export function findSpecies(name: string): Species | undefined {
  const n = name.replace(/\s/g, "");
  if (n.length < 2 || n === "나무") return undefined;
  const names = SPECIES.flatMap((s) => [s.name, ...(s.aliases ?? [])].map((a) => ({ s, a })));
  const inside = names.filter(({ a }) => n.includes(a)).sort((x, y) => y.a.length - x.a.length);
  return (inside[0] ?? names.find(({ a }) => a.startsWith(n)))?.s;
}
