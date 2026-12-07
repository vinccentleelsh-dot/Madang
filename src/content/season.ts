// 한국 기후 기준 단독주택 월별 관리 항목.
// 중부지방 기준이며, 남부(제주·남해안)는 겨울 항목을 2주가량 늦춰 봅니다.
// when: 그 달 안에서 권장 시기 (early 1~10일, mid 11~20일, late 21일~)

export type SeasonTask = {
  key: string;
  months: number[];
  when?: "early" | "mid" | "late";
  title: string;
  note: string;
  area: "exterior" | "water" | "heat" | "garden" | "safety" | "interior" | "roof";
  only?: { houseType?: string[]; structure?: string[] };
  /** 매달 반복 (완료해도 다음 달 다시 표시) */
  repeat?: boolean;
};

export const SEASON_TASKS: SeasonTask[] = [
  // ── 1월 ──
  { key: "pipe-freeze-check", months: [1, 2], when: "early", title: "동파 위험 배관 점검", note: "보온재가 벗겨진 곳, 외부 수도꼭지 보온 커버 확인. 영하 10도 아래면 실내 수도를 조금 틀어 두기", area: "water" },
  { key: "snow-roof", months: [1, 2], title: "지붕·처마 눈 확인", note: "처마 고드름과 지붕 눈 무게 확인. 무리하게 올라가지 말고 밀대 사용", area: "roof" },
  { key: "deicer-stock", months: [1], when: "early", title: "제설제·모래 재고 확인", note: "현관·진입로 경사로용 염화칼슘 또는 친환경 제설제", area: "safety" },
  { key: "boiler-pressure", months: [1, 12], title: "보일러 압력·배기구 확인", note: "압력 1~2bar 유지, 배기구에 눈·고드름 막힘 없는지", area: "heat", repeat: true },
  { key: "ventilate-winter", months: [1, 2, 12], title: "결로·곰팡이 환기", note: "하루 2번 10분 맞통풍. 북쪽 벽, 창틀 실리콘 곰팡이 확인", area: "interior", repeat: true },
  { key: "pellet-wood", months: [1], title: "장작·펠릿 보관 상태", note: "젖지 않게 덮개, 벽에서 띄워 쌓기", area: "heat", only: { structure: ["wood"] } },
  // ── 2월 ──
  { key: "pruning-winter", months: [2], when: "mid", title: "낙엽수 겨울 전정", note: "잎이 나기 전 죽은 가지, 교차 가지 정리. 벚나무·목련은 꽃 진 뒤로 미루기", area: "garden" },
  { key: "garden-plan", months: [2], title: "올해 정원·텃밭 계획", note: "작년 기록 보고 모종·씨앗·퇴비 주문 목록 만들기", area: "garden" },
  { key: "tool-maintenance", months: [2], title: "정원 공구 손질", note: "전정가위 날 갈기, 예초기 날·오일 점검", area: "garden" },
  // ── 3월 ──
  { key: "gutter-spring", months: [3, 4], when: "mid", title: "우수관·물받이 낙엽 청소", note: "겨울 동안 쌓인 낙엽·흙 제거. 집수정 배수 확인", area: "roof" },
  { key: "outdoor-faucet-open", months: [3], when: "late", title: "외부 수도 다시 열기", note: "꽁꽁 언 곳 없는지 확인 후 서서히 개방, 누수 확인", area: "water" },
  { key: "exterior-crack", months: [3], title: "외벽·기초 균열 점검", note: "겨울 동결로 생긴 균열 사진 찍어 두기. 0.3mm 넘으면 보수 상담", area: "exterior" },
  { key: "lawn-spring", months: [3, 4], title: "잔디 깨우기", note: "마른 잎 갈퀴질, 배토, 첫 비료", area: "garden" },
  { key: "compost", months: [3], title: "퇴비 넣고 텃밭 흙 갈기", note: "파종 2주 전 퇴비·석회", area: "garden" },
  { key: "pest-spring", months: [3, 4], title: "봄 소독 (석회유황합제)", note: "새순 나기 전 과수·정원수 월동 해충 방제", area: "garden" },
  // ── 4월 ──
  { key: "deck-stain", months: [4, 5], title: "데크 오일스테인", note: "맑은 날이 3일 이어질 때. 물청소 → 건조 → 도포 2회", area: "exterior" },
  { key: "window-screen", months: [4], when: "late", title: "방충망 점검·교체", note: "찢어진 곳, 틈새 모헤어 확인", area: "interior" },
  { key: "sow-veg", months: [4], title: "텃밭 모종 심기", note: "상추·고추·토마토는 늦서리 지나고(중부 4월 하순~5월 초)", area: "garden" },
  { key: "aircon-clean", months: [4, 5], title: "에어컨 필터·실외기 청소", note: "실외기 주변 낙엽·거미줄 제거, 시운전", area: "heat" },
  { key: "pollen-wash", months: [4], title: "송홧가루 물청소", note: "창틀·데크·차양 송홧가루 씻어내기", area: "exterior" },
  // ── 5월 ──
  { key: "weed-control", months: [5, 6, 7], title: "잡초 정리", note: "장마 전 뿌리째 뽑기, 멀칭으로 재발 줄이기", area: "garden", repeat: true },
  { key: "termite-check", months: [5], title: "흰개미·목재 부후 점검", note: "데크 하부, 목재 기둥 하단 두드려 보기", area: "exterior", only: { structure: ["wood"], houseType: ["hanok"] } },
  { key: "mosquito", months: [5, 6], title: "모기 서식지 없애기", note: "고인 물, 화분 받침, 우수통 덮개 확인", area: "garden" },
  { key: "roof-check-spring", months: [5], title: "지붕재·실리콘 점검", note: "슁글 들뜸, 기와 깨짐, 환기구·안테나 주변 실리콘", area: "roof" },
  // ── 6월 ──
  { key: "monsoon-drain", months: [6], when: "mid", title: "장마 대비 배수로 청소", note: "마당 배수구·트렌치 덮개 열어 흙 제거, 배수 펌프 시운전", area: "water" },
  { key: "slope-check", months: [6], title: "옹벽·축대·경사면 점검", note: "배부름, 물 새어 나옴, 균열 사진 기록", area: "safety" },
  { key: "dehumid", months: [6, 7, 8], title: "제습·지하 습기 관리", note: "창고·다락·보일러실 제습기, 습도 60% 이하", area: "interior", repeat: true },
  { key: "lawn-mow-summer", months: [6, 7, 8], title: "잔디 깎기 (2주 1회)", note: "한 번에 1/3 이상 깎지 않기", area: "garden", repeat: true },
  // ── 7월 ──
  { key: "typhoon-prep", months: [7, 8, 9], title: "태풍 대비 날림 물건 고정", note: "화분·파라솔·트램펄린 묶기, 창문 테이프 대신 창틀 틈 고정", area: "safety" },
  { key: "pest-summer", months: [7], title: "여름 병해충 방제", note: "미국흰불나방, 진딧물, 응애 확인 후 부분 방제", area: "garden" },
  { key: "leak-after-rain", months: [7, 8], title: "폭우 뒤 누수 흔적 확인", note: "천장 얼룩, 창호 하단, 지하·반지하 벽 젖음", area: "roof" },
  // ── 8월 ──
  { key: "solar-clean", months: [8, 4], title: "태양광 패널 청소", note: "흐린 날 아침에 부드러운 솔과 물만", area: "roof" },
  { key: "sow-autumn", months: [8], when: "late", title: "김장 채소 파종", note: "배추 모종·무 씨앗, 중부 8월 하순~9월 초", area: "garden" },
  // ── 9월 ──
  { key: "exterior-paint", months: [9, 10], title: "외벽·목재 도장", note: "습도 낮은 가을이 도장 적기. 색 코드는 제품 기록에 남기기", area: "exterior" },
  { key: "chimney", months: [9], title: "연통·벽난로 청소", note: "화목난로 사용 전 그을음 제거, 연통 이음부 점검", area: "heat", only: { structure: ["wood"] } },
  { key: "pruning-autumn", months: [9], title: "생울타리 다듬기", note: "추석 전 회양목·쥐똥나무 정리. 늦게 하면 새순이 얼어요", area: "garden" },
  { key: "lawn-autumn", months: [9], title: "잔디 가을 비료·보식", note: "빈 곳 보식, 칼륨 비료", area: "garden" },
  // ── 10월 ──
  { key: "boiler-service", months: [10], when: "early", title: "보일러 점검·시운전", note: "난방 시작 전 시운전, 배관 공기 빼기, 필요하면 A/S 예약", area: "heat" },
  { key: "pipe-insulation", months: [10, 11], title: "수도·배관 보온재 보강", note: "외부 노출 배관, 계량기함 보온재·헌 옷 채우기", area: "water" },
  { key: "gutter-autumn", months: [10, 11], when: "late", title: "가을 낙엽 우수관 청소", note: "낙엽 다 진 뒤 한 번 더. 막힘 방지망 설치 고려", area: "roof" },
  { key: "bulb-plant", months: [10], title: "봄 구근 심기", note: "튤립·수선화·무스카리, 땅 얼기 전", area: "garden" },
  { key: "window-seal", months: [10], title: "창호 틈새 단열", note: "문풍지, 실리콘 갈라짐, 방풍비닐 준비", area: "interior" },
  { key: "co-detector", months: [10], title: "일산화탄소·화재 경보기 배터리", note: "보일러실·거실 경보기 테스트 버튼 눌러 보기", area: "safety" },
  // ── 11월 ──
  { key: "outdoor-faucet-drain", months: [11], when: "mid", title: "외부 수도 물빼기", note: "부동전 잠그고 물 빼기, 호스 걷어 보관", area: "water" },
  { key: "tree-wrap", months: [11], title: "정원수 월동 준비", note: "어린 나무·배롱나무 줄기 감싸기, 장미 밑동 흙 덮기", area: "garden" },
  { key: "kimjang-garden", months: [11], when: "early", title: "김장 채소 수확", note: "배추는 영하 5도 전에 수확", area: "garden" },
  { key: "deck-winter", months: [11], title: "데크·야외 가구 월동", note: "가구 덮개, 화분 들이기, 바베큐 그릴 청소 후 보관", area: "exterior" },
  { key: "snow-tools", months: [11], when: "late", title: "제설 도구 꺼내 두기", note: "눈삽·밀대·제설제를 현관 가까이", area: "safety" },
  // ── 12월 ──
  { key: "freeze-alert", months: [12, 1, 2], title: "한파 예보 때 수도 조금 틀어 두기", note: "영하 10도 아래 예보면 밤새 물을 조금 흘려 두기, 계량기함 보온", area: "water", repeat: true },
  { key: "septic", months: [12], title: "정화조 청소 일정 확인", note: "연 1회 의무(지자체마다 다름). 청소 업체 기록 남기기", area: "water", only: { houseType: ["rural", "hanok"] } },
  { key: "year-review", months: [12], when: "late", title: "올해 집 기록 돌아보기", note: "수리·구매 기록 정리, 내년 공사 예산 메모", area: "interior" },
];

export const SEASONS = [
  { key: "spring", label: "봄", months: [3, 4, 5] },
  { key: "summer", label: "여름", months: [6, 7, 8] },
  { key: "autumn", label: "가을", months: [9, 10, 11] },
  { key: "winter", label: "겨울", months: [12, 1, 2] },
] as const;

export function seasonOf(month: number) {
  return SEASONS.find((s) => (s.months as readonly number[]).includes(month))!;
}

export type CheckItem = { key: string; title: string; note: string };

export const CHECKLISTS: Record<string, CheckItem[]> = {
  spring: [
    { key: "crack", title: "외벽·기초 균열", note: "겨울 지나 새로 생긴 균열이 있는지 사진으로 비교" },
    { key: "roof", title: "지붕재 들뜸", note: "땅에서 망원으로 슁글·기와 상태 보기" },
    { key: "gutter", title: "우수관 막힘", note: "물 부었을 때 바로 빠지는지" },
    { key: "deck", title: "데크 상판 썩음·들뜬 못", note: "드라이버로 눌러 들어가면 교체 필요" },
    { key: "faucet", title: "외부 수도 누수", note: "개방 후 벽 안쪽 젖음 확인" },
    { key: "screen", title: "방충망 구멍", note: "모서리 틈새까지" },
    { key: "fence", title: "담장·대문 흔들림", note: "기둥 밑동, 경첩" },
  ],
  summer: [
    { key: "drain", title: "마당 배수구 흙막힘", note: "트렌치 덮개 열어 보기" },
    { key: "pump", title: "배수 펌프 작동", note: "물 부어 자동 작동 확인" },
    { key: "slope", title: "옹벽·축대 배부름", note: "장마 전후 사진 비교" },
    { key: "humid", title: "창고·다락 곰팡이", note: "냄새, 벽 얼룩" },
    { key: "ac", title: "실외기 주변 통풍", note: "실외기 앞 50cm 비우기" },
    { key: "tree", title: "큰 나무 죽은 가지", note: "태풍 때 부러질 가지" },
  ],
  autumn: [
    { key: "boiler", title: "보일러 시운전·배기", note: "소음, 물 샘, 배기통 이음부" },
    { key: "insul", title: "배관 보온재", note: "외부 노출 구간 전부" },
    { key: "window", title: "창호 실리콘·틈새", note: "손을 대 보면 바람이 느껴지는지" },
    { key: "paint", title: "외벽 도장 벗겨짐", note: "남·서쪽 면 집중" },
    { key: "chimney", title: "연통 그을음·이음부", note: "화목난로·벽난로 사용하는 집" },
    { key: "alarm", title: "경보기 배터리", note: "화재·일산화탄소" },
    { key: "gutter", title: "낙엽 막힘", note: "물받이 끝 집수구" },
  ],
  winter: [
    { key: "faucet", title: "외부 수도 물빼기", note: "부동전 잠금 확인" },
    { key: "meter", title: "계량기함 보온", note: "헌 옷·보온재로 빈틈 채우기" },
    { key: "boiler", title: "보일러 압력", note: "1~2bar" },
    { key: "vent", title: "배기구 눈 막힘", note: "폭설 뒤 바로 확인" },
    { key: "condense", title: "결로·곰팡이", note: "북쪽 방, 붙박이장 뒤" },
    { key: "snow", title: "제설 도구·제설제", note: "현관 가까이" },
    { key: "roof", title: "처마 고드름", note: "출입구 위 고드름 제거" },
  ],
};
