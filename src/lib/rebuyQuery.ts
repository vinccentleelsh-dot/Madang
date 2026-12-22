/**
 * '같은 제품 다시 사기' 검색어를 만듭니다.
 * 제품 이름이 '페인트 외벽'처럼 흔한 말이고 진짜 제품명은 규격 칸에, 브랜드는 구매처 칸에 적힌 기록이 많아서
 * 두 칸에서 제품을 가리키는 말만 골라 함께 넣습니다.
 */

/** 가게 이름이면서 제품 브랜드이기도 한 곳. 여기 없는 구매처(동네 타일 가게 등)는 검색어에 넣지 않아요. */
const MAKERS = [
  // 가구·침구
  "한샘", "현대리바트", "리바트", "일룸", "까사미아", "에넥스", "이케아", "IKEA", "퍼시스", "데스커", "시디즈", "에이스침대", "시몬스", "템퍼", "씰리", "자코모", "다우닝", "에몬스",
  // 가전·냉난방
  "LG", "삼성", "밀레", "보쉬", "필립스", "다이슨", "샤오미", "하츠", "엘리카", "SK매직", "쿠쿠", "쿠첸", "코웨이", "위니아", "캐리어", "파세코", "신일", "스마트카라", "경동나비엔", "귀뚜라미", "린나이", "힘펠",
  // 욕실·마감재·창호
  "대림바스", "아메리칸스탠다드", "이누스", "로얄앤코", "콜러", "칸스톤", "KCC", "LX하우시스", "LX지인", "노루페인트", "삼화페인트", "제비스코", "벤자민무어", "던에드워드", "동화자연마루", "구정마루", "이건창호", "영림", "예림", "아덱스", "마페이",
  // 정원·공구
  "웨버", "타카기", "가데나", "마끼다", "디월트", "밀워키", "스탠리", "계양",
];

const bare = (s: string) => s.replace(/\s/g, "").toLowerCase();

/** 글 안에 브랜드 이름이 있는지. 'LG'가 다른 영어 낱말 속 글자와 맞지 않도록 앞뒤를 봅니다. */
function makerIn(text: string) {
  return MAKERS.find((m) => (/^[A-Z]+$/.test(m) ? new RegExp(`(?<![A-Za-z])${m}(?![A-Za-z])`, "i").test(text) : text.includes(m)));
}

const UNIT = "mm|cm|m|km|t|kg|g|l|ml|리터|w|kw|k|v|a|hz|hp|kwh|구|병|개|장|평|도|호|인용|단";
const SIZE = [
  /^\d[\d.,*x×~-]*$/i, // 900*300*250
  new RegExp(`^\\d[\\d.,*x×~-]*(${UNIT})$`, "i"), // 60cm, 40*40*3m, 6500K
  /^[rhwdlφø]\d{2,4}(mm|cm)?$/i, // R10, H186
  /^(폭|너비|높이|깊이|길이|지름|두께)[\d.,]*(mm|cm|m)?$/i,
  /^ip\d{2}$/i,
];
const NOT_NAME = /^(대|중|소|특대|미정|모름|없음)$/;
const MAX_SPEC_WORDS = 5;

/** 규격 칸에서 크기·용량을 뺀 말. 크기까지 넣으면 맞는 상품이 거의 안 나와요. */
function specWords(spec: string) {
  return spec
    .split(/[\s,/·+|()[\]]+/)
    .filter((w) => /[\p{L}\d]/u.test(w) && !NOT_NAME.test(w) && !SIZE.some((re) => re.test(w)))
    .slice(0, MAX_SPEC_WORDS);
}

type RebuyProduct = { name: string; brand: string | null; model: string | null; spec: string | null; shop: string | null };

export function rebuyQuery(p: RebuyProduct) {
  const own = [p.brand, p.name, p.model, p.spec].filter(Boolean).join(" ");
  // 한샘에서 산 밀레 인덕션처럼, 이미 다른 브랜드가 적혀 있으면 구매처는 넣지 않아요
  const maker = p.brand || makerIn(own) ? null : makerIn(p.shop ?? "");
  const words = [p.name];
  const has = (w: string) => bare(words.join(" ")).includes(bare(w));
  const lead = p.brand ?? maker;
  if (lead && !has(lead)) words.unshift(lead);
  for (const w of specWords(p.spec ?? "")) if (!has(w)) words.push(w);
  // 'YA-820 / YL-060S'처럼 여러 개면 첫 번째만
  const model = p.model?.split(/\s+\/\s+/)[0].trim();
  if (model && !has(model)) words.push(model);
  return words.join(" ").replace(/\s+/g, " ").trim();
}

export const rebuySearchUrl = (p: RebuyProduct) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(rebuyQuery(p))}`;
