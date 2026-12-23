import { amountsIn, maskSecrets, maskText } from "@/lib/kakaoImport";
import { PRICE_UNITS, parseDate, type PriceUnit } from "@/lib/productImport";
import type { SheetTable } from "@/lib/sheetFile";

/**
 * 단지 자료 엑셀을 시트마다 알아보고(세대, 장부, 업체…) 앱에 넣을 줄로 바꿉니다.
 * 브라우저에서 돌아가므로 서버 전용 모듈을 import하지 마세요. 파일 원본은 서버로 보내지 않아요.
 */
export const SHEET_KINDS = [
  { value: "unit", label: "세대", hint: "세대·주소 찾기" },
  { value: "due", label: "관리비 납부", hint: "필지별 납부 기록" },
  { value: "ledger", label: "수입·지출", hint: "관리비 장부" },
  { value: "vendor", label: "업체 연락처", hint: "단지 안내의 업체" },
  { value: "equipment", label: "공용 장비", hint: "단지 안내의 장비" },
  { value: "doc", label: "서류·도면", hint: "단지 안내의 서류" },
  { value: "decision", label: "회의·결정", hint: "안건·결정" },
  { value: "notice", label: "공지", hint: "공지" },
  { value: "wiki", label: "단지 안내", hint: "단지 안내" },
  { value: "todo", label: "할 일·일정", hint: "할 일·약속" },
] as const;
export type SheetKind = (typeof SHEET_KINDS)[number]["value"];

type Field = {
  key: string;
  label: string;
  /** 제목 칸에 쓰는 말 (띄어쓰기·괄호 뺀 것). 앞에 있을수록 먼저 봐요 */
  words: string[];
  /** 이 칸이 있으면 이 종류일 가능성 */
  weight: number;
};
const f = (key: string, label: string, weight: number, words: string): Field => ({ key, label, weight, words: words.split(" ") });

const MEMO = f("memo", "메모", 0, "메모 비고 참고 특이사항 기타");
const PLACE = "있는곳 보관장소 보관위치 보관 위치 장소";
export const KIND_FIELDS: Record<SheetKind, Field[]> = {
  unit: [
    f("lotNo", "번지", 2, "번지 필지번호 필지 세대번호 동호수 호수 세대"),
    f("jibun", "지번", 3, "지번 지번주소"),
    f("road", "도로명", 3, "도로명 도로명주소 주소"),
    f("alias", "별명", 2, "별명 집이름 택호 세대명"),
    f("occupied", "입주 여부", 3, "입주여부 입주 입주상태 거주여부 상태"),
    f("phone", "소유자 연락처 유무", 0, "소유자연락처 연락처 전화번호 휴대폰 휴대전화 핸드폰 전화"),
    f("memo", "운영진 메모", 0, "운영진메모 메모 비고 특이사항"),
  ],
  due: [
    f("unit", "번지·세대", 1, "번지 필지번호 필지 세대번호 동호수 호수 세대 지번 세대명 별명"),
    f("year", "연도", 2, "연도 년도 귀속연도 납부연도 해당연도"),
    f("paid", "납부 여부", 3, "납부여부 납부상태 납부 완납여부 완납 상태"),
    f("paidAt", "납부한 날", 3, "납부일 납부한날 납부일자 납부날짜 입금일 입금일자 입금날짜"),
    f("amount", "금액", 1, "납부액 납부금액 입금액 금액 관리비 부과액 연회비"),
    MEMO,
  ],
  ledger: [
    f("date", "날짜", 1, "날짜 일자 거래일자 거래일시 거래일 지출일 사용일 집행일 입금일 년월일"),
    f("title", "내용", 1, "내용 적요 내역 사용내역 지출내역 거래내용 항목 사용처 품목 기재내용"),
    f("in", "들어온 돈", 3, "수입 수입액 수입금액 입금 입금액 입금금액 맡기신금액 들어온돈"),
    f("out", "나간 돈", 3, "지출 지출액 지출금액 출금 출금액 출금금액 찾으신금액 나간돈"),
    f("amount", "금액", 1, "금액 거래금액 사용금액 집행금액 합계금액"),
    f("inout", "수입·지출 구분", 2, "수입지출 입출금 입출금구분 거래구분 구분 유형"),
    f("fund", "통장", 1, "통장 통장명 계정 회계 회계구분"),
    f("vendor", "업체", 0, "업체 업체명 거래처 지급처"),
    MEMO,
  ],
  vendor: [
    f("title", "업체 이름", 3, "업체이름 업체명 업체 상호 상호명 회사명 회사 거래처 이름"),
    f("contact", "전화번호", 2, "전화번호 전화 연락처 대표번호 대표전화 휴대폰 핸드폰"),
    f("work", "하는 일", 2, "하는일 맡은일 업종 업무 담당업무 공종 분야 작업내용 구분 분류"),
    f("lastJob", "최근 맡긴 일", 1, "최근맡긴일 최근작업 공사명 공사내용 시공내용 거래내용"),
    f("amount", "금액", 0, "금액 공사금액 비용 계약금액"),
    f("warrantyUntil", "보증 만료", 2, "보증만료 보증만료일 보증기간 하자보증 하자보증기간 보증"),
    MEMO,
  ],
  equipment: [
    f("title", "장비 이름", 3, "장비이름 장비명 장비 공구 공구명 비품 비품명 시설 시설명 물품 물품명 품명 품목 이름"),
    f("location", "있는 곳", 1, PLACE),
    f("caution", "주의할 점", 2, "주의할점 주의사항 주의"),
    f("how", "사용법", 1, "사용법 사용방법 쓰는법"),
    f("qty", "수량", 1, "수량 개수"),
    MEMO,
  ],
  doc: [
    f("title", "서류 이름", 3, "서류이름 서류명 서류 문서명 문서 자료명 자료 도면명 도면 파일명 제목 이름"),
    f("status", "상태", 1, "상태 보유여부 유무 보유"),
    f("where", "있는 곳", 1, PLACE),
    f("holder", "원본 가진 곳", 2, "원본가진곳 원본보유처 원본 보유처 작성처 발행처 시공사"),
    MEMO,
  ],
  decision: [
    f("title", "안건", 3, "안건 안건명 회의명 제목 의제"),
    f("date", "결정한 날", 1, "결정한날 결정일 회의일 회의일자 투표일 일시 날짜 일자"),
    f("decision", "결정 내용", 3, "결정내용 결정사항 결정 의결내용 의결사항 투표결과 회의결과 결과"),
    f("yes", "찬성", 3, "찬성 찬성수"),
    f("no", "반대", 3, "반대 반대수"),
    f("amount", "비용", 0, "비용 예산 금액"),
    f("vendor", "업체", 0, "업체 업체명"),
    f("stage", "진행 상태", 0, "진행상태 상태 가결여부"),
    f("body", "논의 내용", 1, "논의내용 회의내용 내용 논의사항"),
    MEMO,
  ],
  notice: [
    f("title", "제목", 1, "제목 공지제목 공지"),
    f("body", "내용", 1, "내용 공지내용 본문"),
    f("date", "공지한 날", 1, "공지한날 공지일 게시일 작성일 날짜 일자"),
  ],
  wiki: [
    f("title", "제목", 1, "제목 항목 질문 이름"),
    f("body", "내용", 1, "내용 안내내용 안내 설명 답변"),
    f("section", "분류", 1, "분류 구분 카테고리"),
  ],
  todo: [
    f("title", "할 일", 2, "할일 할일이름 일정 일정명 점검항목 업무 업무명 항목 제목 내용"),
    f("due", "기한", 2, "기한 예정일 마감 마감일 만료일 점검일 다음점검일 날짜 일자"),
    f("owner", "담당", 1, "담당 담당자 맡은사람"),
    f("status", "상태", 1, "상태 완료여부 완료 진행상태"),
    MEMO,
  ],
};

/** 시트 이름으로 짐작. 앞에 있는 것부터 봐요 */
const NAME_RULES: [SheetKind, RegExp][] = [
  ["due", /납부|미납|수납|부과/],
  ["ledger", /장부|수입|지출|입출금|통장|결산|거래내역|회계|사용내역/],
  ["vendor", /업체|거래처|협력사/],
  ["equipment", /장비|공구|비품|시설|물품/],
  ["doc", /서류|도면|문서|자료/],
  ["decision", /회의|안건|결정|투표|의결/],
  ["notice", /공지/],
  ["todo", /할일|일정|점검|약속/],
  ["unit", /세대|필지|주소|입주|호수/],
  ["wiki", /안내|생활|규칙|규약/],
];

export type SheetMap = Record<string, number | undefined>;
export type ComplexPlan = {
  name: string;
  rows: string[][];
  headerRow: number;
  headers: string[];
  kind: SheetKind;
  map: SheetMap;
  /** 종류를 스스로 알아봤는지. 아니면 꺼 두고 사용자가 고르게 해요 */
  recognized: boolean;
  unit: PriceUnit | null;
  /** 시트 이름이나 제목 위에 적힌 연도 */
  year: number | null;
};

export type SheetRow = {
  key: string;
  kind: SheetKind;
  title: string;
  body: string;
  date: string | null;
  amount: number | null;
  /** unit: occupied|empty · due: paid|unpaid · ledger: in|out · decision: 안건 단계 · 그 밖: 단지 자료 상태 */
  status: string | null;
  fields: Record<string, string>;
  /** 이대로는 넣을 수 없는 까닭 */
  problem: string | null;
  /** 넣을 수 있지만 처음에는 꺼 두는 까닭 */
  hold: string | null;
};

export const MAX_SHEET_ROWS = 1000;
const MAX_MONEY = 2_000_000_000;

const norm = (s: string) => s.replace(/\([^)]*\)|\[[^\]]*\]/g, "").replace(/[\s·.,/_*:-]/g, "").toLowerCase();
const bare = (s: string) => s.replace(/[\s·.,/_():-]/g, "").toLowerCase();
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** 어느 종류든 넣지 않는 칸 */
const SECRET_HEADER = /비밀번호|비번|패스워드|password|도어락|출입번호|주민등록|주민번호|생년월일/i;
/** 이웃 한 사람을 알아볼 수 있는 칸. 세대·납부 표에서는 늘 빼고, 다른 표에서는 내용에 붙이지 않아요 */
const PERSON_HEADER = /성명|이름|소유자|세대주|입주자|거주자|예금주|입금자|의뢰인|보낸분|받는분|연락처|전화|휴대폰|핸드폰|이메일|메일|가족|차량/;
const SKIP_HEADER = /^(번호|순번|no|연번|잔액|잔고|거래후잔액|남은금액|누계|취급점|거래점)$/i;

/** 어느 표에나 있을 수 있어서, 종류를 짐작하는 데는 조금만 쳐 주는 제목 */
const COMMON = new Set("제목 이름 내용 항목 날짜 일자 구분 분류 상태 금액 업무".split(" "));

function mapHeaders(kind: SheetKind, cells: string[]): { map: SheetMap; score: number } {
  const names = cells.map(norm);
  const map: SheetMap = {};
  const used = new Set<number>();
  let score = 0;
  // 딱 맞는 제목부터, 그다음 '최근 납부일자'처럼 앞뒤로 말이 붙은 제목
  for (const exact of [true, false]) {
    for (const field of KIND_FIELDS[kind]) {
      if (map[field.key] != null) continue;
      for (const w of field.words) {
        const i = names.findIndex(
          (n, idx) =>
            n !== "" && n.length <= 20 && !used.has(idx) && !SECRET_HEADER.test(n) && !SKIP_HEADER.test(n) &&
            (exact ? n === w : w.length >= 2 && (n.startsWith(w) || n.endsWith(w))),
        );
        if (i < 0) continue;
        map[field.key] = i;
        used.add(i);
        score += (COMMON.has(names[i]) ? Math.min(field.weight, 1) : field.weight) + (exact ? 0.1 : 0);
        break;
      }
    }
  }
  return { map, score };
}

/** 이 칸들이 있어야 그 종류로 볼 수 있어요 */
function complete(kind: SheetKind, m: SheetMap, headers: string[], named: boolean) {
  const has = (...keys: string[]) => keys.some((k) => m[k] != null);
  if (kind === "unit") return has("lotNo", "jibun", "road") && has("jibun", "road", "alias", "occupied", "phone");
  if (kind === "due") return has("unit") && has("paid", "paidAt", "amount");
  if (kind === "ledger") return has("title") && has("in", "out", "amount");
  // '제목, 내용'만 있는 표는 이름이 공지나 회의가 아니면 단지 안내로 봐요
  if (kind === "wiki") return has("title") && has("body");
  if (kind === "notice") return has("title") && has("body") && (named || has("date"));
  if (kind === "decision" && !named && !has("decision", "yes", "no") && !/안건|회의|의제/.test(headers[m.title ?? -1] ?? "")) return false;
  return has("title") && Object.values(m).filter((x) => x != null).length >= 2;
}

const yearIn = (s: string) => {
  const m = s.match(/(?<!\d)(20\d{2})(?!\d)/) ?? s.match(/(?<!\d)(\d{2})\s*년/);
  return m ? (m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1])) : null;
};

export function planComplexSheets(tables: SheetTable[]): ComplexPlan[] {
  const plans: ComplexPlan[] = [];
  for (const { name, rows } of tables) {
    const byName = NAME_RULES.find(([, re]) => re.test(name.replace(/\s/g, "")))?.[0];
    let best: { row: number; kind: SheetKind; map: SheetMap; score: number } | null = null;
    for (let r = 0; r < Math.min(rows.length, 20); r++) {
      if (rows[r].filter(Boolean).length < 2) continue;
      for (const { value: kind } of SHEET_KINDS) {
        const { map, score } = mapHeaders(kind, rows[r]);
        const total = score + (kind === byName ? 5 : 0);
        if (complete(kind, map, rows[r], kind === byName) && total > (best?.score ?? 2)) best = { row: r, kind, map, score: total };
      }
    }
    const headerRow = best?.row ?? rows.findIndex((x) => x.filter(Boolean).length >= 2);
    if (headerRow < 0 || !rows.slice(headerRow + 1).some((r) => r.some(Boolean))) continue;
    const headers = rows[headerRow];
    const above = rows.slice(0, headerRow).flat();
    const unitText = [...headers, ...above].find((t) => /(천|만)\s*원|단위\s*[:：]?\s*원/.test(t));
    const kind = best?.kind ?? byName ?? "wiki";
    plans.push({
      name,
      rows,
      headerRow,
      headers,
      kind,
      map: best?.map ?? mapHeaders(kind, headers).map,
      recognized: best != null,
      unit: !unitText ? null : /천\s*원/.test(unitText) ? "thousand" : /만\s*원/.test(unitText) ? "man" : "won",
      year: yearIn(name) ?? above.map(yearIn).find((y) => y != null) ?? null,
    });
  }
  return plans;
}

export const changeKind = (p: ComplexPlan, kind: SheetKind): ComplexPlan => ({ ...p, kind, map: mapHeaders(kind, p.headers).map });

/** 금액 단위를 고를 수 있는 종류 */
export const hasMoney = (kind: SheetKind) => ["due", "ledger", "decision", "vendor"].includes(kind);

/** 화면에 알려 줄, 넣지 않는 칸 */
export function droppedHeaders(p: ComplexPlan): string[] {
  const used = new Set(Object.values(p.map));
  return p.headers.filter((h, i) => {
    if (!h || used.has(i)) return false;
    const n = norm(h);
    return !SKIP_HEADER.test(n) && (p.kind === "unit" || p.kind === "due" || SECRET_HEADER.test(n) || PERSON_HEADER.test(n));
  });
}

// ── 값 읽기 ────────────────────────────────────────────

function toMoney(s: string, times: number): number | null {
  const t = s.replace(/[\s,원₩]/g, "");
  const n = /^[-△▲]?\d+(\.\d+)?$/.test(t) ? Math.round(Number(t.replace(/^[△▲]/, "-")) * times) : (amountsIn(s)[0] ?? null);
  return n == null || n === 0 || Math.abs(n) > MAX_MONEY ? null : n;
}

/** parseDate에 더해, 연도 없이 적은 '3/15', '3월 15일'은 표의 연도로 읽어요 */
function toDate(s: string, year: number | null) {
  const t = s.trim();
  const md = t.match(/^(\d{1,2})\s*(?:월|[/.-])\s*(\d{1,2})\s*일?\.?(?!\s*[-./월\d])/);
  if (md) return year ? parseDate(`${year}-${md[1]}-${md[2]}`) : null;
  return parseDate(t);
}

const NO = /^(x|n|no|×|✕|아니오|아니요|없음|무|0|false)$/i;
const TOTAL = /^(총|전체)?(합계|소계|총계|누계|월계|계|total)$|(소계|합계|누계)$/i;
const CARRY = /이월|전기잔액|전월잔액/;

/** 도로명 주소에서 '밀마루2길 6'만 */
const shortRoad = (s: string) => squash(s).match(/[가-힣A-Za-z0-9]+(?:로|길)\s*\d+(?:-\d+)?/)?.[0] ?? squash(s).slice(0, 40);
/** '세종시 고운동 499-15' → '499-15' */
const shortJibun = (s: string) => squash(s).match(/(?:산\s*)?\d+(?:-\d+)?(?=\s*(?:번지)?$)/)?.[0] ?? squash(s).slice(0, 20);
const shortLot = (s: string) => squash(s).replace(/\s*번지$/, "").slice(0, 10);

const SECTION_RULES: [string, RegExp][] = [
  ["fee", /관리비|회비|납부|계좌/],
  ["trash", /쓰레기|재활용|분리|음식물|크린넷/],
  ["hall", /관리동|회관|커뮤니티|공용공간/],
  ["roles", /담당|역할|임원|회장|총무|누가/],
  ["power", /전기|전력|한전|태양광|정전/],
];
const sectionOf = (s: string) => SECTION_RULES.find(([, re]) => re.test(s))?.[0];

function docStatus(s: string, where: string) {
  if (/다름|불일치|옛|구버전/.test(s)) return "outdated";
  if (/없|분실|미보유|찾는|모름/.test(s) || NO.test(s)) return "missing";
  if (/다른|외부|업체|시공사/.test(s)) return "elsewhere";
  return s || where ? "have" : null;
}

/** 통장 내역의 입금 줄에는 보낸 사람 이름만 적힌 경우가 많아요 */
const SURNAME = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민나진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용";
export const looksLikePerson = (s: string) => {
  const t = s.replace(/\(.*?\)/g, "").replace(/\s*(님|씨)$/, "").replace(/\s/g, "");
  return t.length === 3 && /^[가-힣]{3}$/.test(t) && SURNAME.includes(t[0]) && !/(금|료|세|비|액|분)$/.test(t);
};

// ── 줄 만들기 ───────────────────────────────────────────

export type BuildOptions = {
  sheetKey: string;
  unit: PriceUnit;
  /** 표에 연도가 없을 때 쓸 연도 */
  year: number;
  fundKey: string;
  funds: { key: string; name: string }[];
};

export function buildRows(plan: ComplexPlan, opt: BuildOptions): SheetRow[] {
  const { map, headers, kind } = plan;
  const times = PRICE_UNITS.find((u) => u.value === opt.unit)!.times;
  const year = plan.year ?? opt.year;
  const used = new Set(Object.values(map));
  const strict = kind === "unit" || kind === "due";
  const extra = strict
    ? []
    : headers.flatMap((h, i) => {
        const n = norm(h ?? "");
        return h && !used.has(i) && !SKIP_HEADER.test(n) && !SECRET_HEADER.test(n) && !PERSON_HEADER.test(n) ? [i] : [];
      });
  const titleCol = map[kind === "due" ? "unit" : kind === "unit" ? "lotNo" : "title"];
  // 납부한 날이나 여부 칸이 없으면, '납부액'·'입금액'이라고 적힌 칸만 낸 것으로 봐요
  const amountMeansPaid = map.amount != null && /납부|입금/.test(headers[map.amount] ?? "");

  const out: SheetRow[] = [];
  let lastDate: string | null = null;
  plan.rows.slice(plan.headerRow + 1).forEach((row, i) => {
    const at = (k: string) => (map[k] == null ? "" : (row[map[k]!] ?? "").trim());
    if (!row.some(Boolean)) return;
    // 표 중간에 제목 줄이 다시 나오는 경우
    if (titleCol != null && row[titleCol] && row[titleCol] === headers[titleCol]) return;
    if (row.some((c) => c && c.length <= 8 && TOTAL.test(c.replace(/\s/g, "")))) return;

    // 비밀번호를 말하는 줄이면 다른 칸의 숫자도 가려요 ('관리동 비밀번호' | '1234')
    const secretRow = row.some((c) => c && c.length <= 30 && /비밀\s?번호|비번|출입\s?번호/.test(c));
    const hide = (s: string) => (secretRow ? s.replace(/\d{3,}[#*]*/g, "●●●●") : s);
    const clean = (s: string) => hide(kind === "vendor" ? maskSecrets(s) : maskText(s).text);
    const line = (label: string, v: string) => (v ? `${label}: ${v}` : "");
    const extras = extra.map((c) => line(squash(headers[c]), row[c] ?? ""));
    const body = (...parts: string[]) => clean([...parts, at("memo"), ...extras].map((s) => s.trim()).filter(Boolean).join("\n")).slice(0, 6000);
    const text = (k: string, max: number) => clean(squash(at(k))).slice(0, max);

    const base: SheetRow = { key: `${opt.sheetKey}:${i}`, kind, title: text("title", 120), body: "", date: null, amount: null, status: null, fields: {}, problem: null, hold: null };
    const set = (k: string, v: string) => {
      if (v) base.fields[k] = v.slice(0, 300);
    };
    const need = (label: string) => {
      if (!base.title) base.problem = `${label}이 비어 있어요`;
    };

    if (kind === "unit") {
      set("lotNo", shortLot(at("lotNo")));
      set("jibun", shortJibun(at("jibun")).slice(0, 20));
      set("road", shortRoad(at("road")).slice(0, 40));
      set("alias", clean(squash(at("alias"))).slice(0, 20));
      const { lotNo, jibun, road, alias } = base.fields;
      if (!lotNo && !jibun && !road) return;
      base.title = [lotNo && `${lotNo}번지`, alias].filter(Boolean).join(" ") || road || jibun;
      const occ = at("occupied");
      base.status = /미입주|미거주|빈|공터|공실|나대지|미건축|예정/.test(occ) || NO.test(occ) ? "empty" : "occupied";
      // 번호는 넣지 않고, 연락처가 있는지만 남겨요
      if (map.phone != null) base.fields.contact = /\d{4}/.test(at("phone")) || /^(o|y|yes|있음|유|○)$/i.test(at("phone")) ? "yes" : "no";
      base.body = body().slice(0, 500);
    } else if (kind === "due") {
      base.title = squash(at("unit")).slice(0, 40);
      if (!base.title) return;
      const y = yearIn(at("year")) ?? yearIn(at("paidAt")) ?? year;
      base.fields.year = String(y);
      base.amount = toMoney(at("amount"), times);
      base.date = toDate(at("paidAt"), y);
      const paid = at("paid");
      const said = paid !== "" && !/미납|미수|안\s?냄/.test(paid) && !NO.test(paid);
      base.status = (map.paid != null ? said : base.date || (map.paidAt == null && amountMeansPaid && base.amount)) ? "paid" : "unpaid";
      if (base.status === "unpaid") base.date = null;
      base.body = body().slice(0, 500);
    } else if (kind === "ledger") {
      const inn = toMoney(at("in"), times);
      const outt = toMoney(at("out"), times);
      const sum = toMoney(at("amount"), times);
      const how = at("inout");
      const amount = inn ?? outt ?? sum;
      if (!amount) return;
      // 구분 칸이 없으면 시트 이름('수입', '지출')으로, 그것도 없으면 나간 돈으로 봐요. 음수는 반대쪽(취소·환불)이에요
      const side = /수입|입금/.test(how) !== /지출|출금/.test(how) ? how : plan.name;
      const incoming = inn != null || (outt == null && /수입|입금/.test(side) && !/지출|출금/.test(side));
      const income = incoming === amount > 0;
      base.status = income ? "in" : "out";
      base.amount = Math.abs(amount);
      base.date = toDate(at("date"), year) ?? (at("date") ? null : lastDate);
      if (base.date) lastDate = base.date;
      else base.problem = "날짜를 알 수 없어요";
      if (income && looksLikePerson(at("title"))) {
        base.title = "입금";
        base.fields.nameHidden = "1";
      }
      base.title ||= text("vendor", 120);
      need("내용");
      if (CARRY.test(base.title)) base.fields.carry = "1";
      const fund = at("fund");
      base.fields.fund = opt.funds.find((x) => fund && (x.name.includes(fund) || fund.includes(x.name) || (/조합/.test(fund) && /조합/.test(x.name)) || (/입주/.test(fund) && /입주/.test(x.name))))?.key ?? opt.fundKey;
      const vendor = at("vendor");
      base.body = body(vendor && vendor !== at("title") && !looksLikePerson(vendor) ? `업체: ${vendor}` : "").slice(0, 2000);
      // 구분 칸이 '관리비', '공사'처럼 갈래를 적은 칸이면 메모로 남겨요
      if (how && !/수입|지출|입금|출금/.test(how)) base.body = [clean(`분류: ${how}`), base.body].filter(Boolean).join("\n");
    } else if (kind === "vendor") {
      const w = at("warrantyUntil");
      const until = parseDate(w.split(/[~～]/).at(-1)!);
      set("contact", maskSecrets(squash(at("contact"))).slice(0, 60));
      set("work", text("work", 300));
      set("lastJob", text("lastJob", 300));
      const money = toMoney(at("amount"), times);
      set("amount", money ? `${Math.abs(money).toLocaleString("ko-KR")}원` : text("amount", 60));
      if (until) set("warrantyUntil", until);
      base.body = body(until ? "" : line("보증", w));
      need("업체 이름");
    } else if (kind === "equipment") {
      set("location", text("location", 300));
      set("caution", text("caution", 300));
      base.status = "in";
      base.body = body(line("사용법", at("how")), line("수량", at("qty")));
      need("장비 이름");
    } else if (kind === "doc") {
      set("where", text("where", 300));
      set("holder", text("holder", 300));
      base.status = docStatus(at("status"), at("where"));
      base.body = body();
      need("서류 이름");
    } else if (kind === "decision") {
      const stage = `${at("stage")} ${at("decision")}`;
      set("decision", text("decision", 300));
      for (const k of ["yes", "no"]) set(k, at(k).match(/\d{1,4}/)?.[0] ?? "");
      set("vendor", text("vendor", 40));
      base.amount = Math.abs(toMoney(at("amount"), times) ?? 0) || null;
      base.date = toDate(at("date"), year);
      base.status = /부결|반려|취소|하지\s?않|않기로|무산/.test(stage) ? "rejected" : /완료|끝/.test(at("stage")) ? "done" : "decided";
      base.body = body(at("body"));
      need("안건");
    } else if (kind === "notice" || kind === "wiki") {
      base.body = body(at("body"));
      if (kind === "notice") base.date = toDate(at("date"), year);
      else set("section", sectionOf(at("section")) ?? sectionOf(`${base.title} ${plan.name}`) ?? "etc");
      need("제목");
    } else {
      base.date = toDate(at("due"), year);
      set("owner", text("owner", 60));
      base.status = /완료|끝|했음/.test(at("status")) && !/미완료/.test(at("status")) ? "done" : "open";
      base.body = body(base.date ? "" : line("기한", at("due")));
      need("할 일");
    }
    if (!base.title && !base.body && !Object.keys(base.fields).length) return;
    out.push(base);
  });
  return out;
}

// ── 겹치는 줄 · 세대 맞추기 ─────────────────────────────────

export type UnitRef = { lotNo: string; jibun: string; road: string; alias: string };

/** 납부 표의 '33번지', '499-15', '초록이네' 등을 세대 목록에서 찾아요. 둘 이상이면 못 찾은 것으로 봅니다. */
export function findUnit<T extends UnitRef>(text: string, units: T[]): T | null {
  const t = bare(text.replace(/번지/g, ""));
  if (!t) return null;
  const jib = squash(text).replace(/\s*번지$/, "");
  for (const test of [
    (u: T) => u.lotNo !== "" && bare(u.lotNo) === t && !jib.includes("-") === !u.lotNo.includes("-"),
    (u: T) => u.jibun !== "" && u.jibun.replace(/\s/g, "") === jib.replace(/\s/g, ""),
    (u: T) => (u.road !== "" && bare(u.road) === t) || (u.alias !== "" && (bare(u.alias) === t || bare(u.lotNo + u.alias) === t)),
  ]) {
    const hit = units.filter(test);
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) return null;
  }
  return null;
}

/** 이미 있는지 볼 때 쓰는 값. 하나라도 같으면 있는 것으로 봐요 */
export function rowKeys(r: Pick<SheetRow, "kind" | "title" | "date" | "amount" | "status" | "fields">, units: UnitRef[] = []): string[] {
  if (r.kind === "unit") return [r.fields.lotNo && `unit:lot:${bare(r.fields.lotNo)}`, r.fields.jibun && `unit:jibun:${r.fields.jibun.replace(/\s/g, "")}`].filter((x): x is string => Boolean(x));
  if (r.kind === "due") {
    const u = findUnit(r.title, units);
    return u ? [`due:${unitId(u)}:${r.fields.year}`] : [];
  }
  if (r.kind === "ledger") return [`ledger:${r.fields.fund}:${r.date}:${r.status}:${r.amount}:${bare(r.title)}`];
  if (r.kind === "decision" || r.kind === "notice") return [`${r.kind}:${bare(r.title)}:${r.date ?? ""}`];
  return [`${r.kind}:${bare(r.title)}`];
}
export const unitId = (u: UnitRef) => [bare(u.lotNo), u.jibun.replace(/\s/g, ""), bare(u.road), bare(u.alias)].join("|");

export type RowEdit = Partial<Pick<SheetRow, "title" | "body" | "date" | "amount">>;

/** 화면에서 고친 값을 넣고, 비어 있던 칸이 채워졌으면 문제를 풀어요 */
export function applyEdit(r: SheetRow, e: RowEdit | undefined): SheetRow {
  if (!e) return r;
  const next = { ...r, ...e };
  const problem = !next.title ? "이름이 비어 있어요" : r.kind !== "ledger" ? null : !next.date ? "날짜를 알 수 없어요" : !next.amount ? "금액이 비어 있어요" : null;
  return { ...next, problem };
}

/** 문제가 있거나 겹치는 줄에 까닭을 달아요 */
export function checkRows(rows: SheetRow[], known: Set<string>, units: UnitRef[]): SheetRow[] {
  const all = [...units, ...rows.flatMap((r) => (r.kind === "unit" ? [{ lotNo: "", jibun: "", road: "", alias: "", ...r.fields }] : []))];
  // 같은 세대가 앱과 표에 다 있으면 하나로 봐요
  const refs = [...new Map([...all].reverse().map((u) => [bare(u.lotNo) || unitId(u), u])).values()];
  const seen = new Set<string>();
  const carried = new Set<string>();
  // 이월은 가장 이른 것 하나만: 달마다 적힌 이월을 다 더하면 잔액이 부풀어요
  const firstCarry = new Map<string, string>();
  for (const r of rows)
    if (r.fields.carry && r.date && r.date < (firstCarry.get(r.fields.fund) ?? "9999")) firstCarry.set(r.fields.fund, r.date);
  return rows.map((r) => {
    if (r.problem) return r;
    if (r.kind === "due" && !findUnit(r.title, refs)) return { ...r, problem: "세대 목록에서 찾지 못했어요" };
    const keys = rowKeys(r, refs);
    if (keys.some((k) => known.has(k))) return { ...r, hold: "이미 있어요" };
    // 같은 날 같은 금액이 두 번 오간 것은 장부에서 흔해서 그대로 둬요
    if (r.kind !== "ledger" && keys.some((k) => seen.has(k))) return { ...r, hold: "표에 두 번 나와요" };
    keys.forEach((k) => seen.add(k));
    if (r.fields.carry) {
      if (r.date !== firstCarry.get(r.fields.fund) || carried.has(r.fields.fund)) return { ...r, hold: "앞에서 넘어온 돈이라 두 번 더해질 수 있어요" };
      carried.add(r.fields.fund);
    }
    return r;
  });
}
