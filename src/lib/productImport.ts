import { categoryFromLabel } from "@/lib/productCategory";
import type { SheetTable } from "@/lib/sheetFile";
import { serialToDate } from "@/lib/sheetFile";

/** 표의 칸(열)이 앱의 어느 항목인지 */
export const IMPORT_FIELDS = [
  { value: "place", label: "공간" },
  { value: "kind", label: "품목" },
  { value: "name", label: "제품명" },
  { value: "brand", label: "브랜드" },
  { value: "model", label: "모델번호" },
  { value: "spec", label: "규격·색상" },
  { value: "category", label: "분류" },
  { value: "shop", label: "구매처" },
  { value: "qty", label: "수량" },
  { value: "unitPrice", label: "단가" },
  { value: "price", label: "금액(합계)" },
  { value: "purchasedAt", label: "구매일" },
  { value: "url", label: "상품 링크" },
  { value: "memo", label: "메모" },
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number]["value"];
export type ColumnMap = Partial<Record<ImportField, number>>;

export const PRICE_UNITS = [
  { value: "won", label: "원", times: 1 },
  { value: "thousand", label: "천원", times: 1_000 },
  { value: "man", label: "만원", times: 10_000 },
  { value: "none", label: "금액 빼기", times: 0 },
] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number]["value"];

export type SheetPlan = {
  name: string;
  rows: string[][];
  headerRow: number;
  headers: string[];
  map: ColumnMap;
  /** 제목 줄을 알아봤는지. 아니면 사용자가 칸을 골라야 해요 */
  recognized: boolean;
  /** 표에 적힌 금액 단위. 안 적혀 있으면 null */
  unit: PriceUnit | null;
};

export type ImportItem = {
  key: string; // 화면에서 줄을 구분하는 값
  name: string;
  place: string | null;
  category: string;
  brand: string | null;
  model: string | null;
  spec: string | null;
  shop: string | null;
  qty: string | null;
  price: number | null;
  purchasedAt: string | null;
  url: string | null;
  memo: string | null;
};

export const MAX_IMPORT = 1000;
const MAX_PRICE = 2_000_000_000; // DB 정수 칸 한도 아래

/** 괄호와 띄어쓰기·기호를 뺀 제목 */
const norm = (s: string) => s.replace(/\([^)]*\)|\[[^\]]*\]/g, "").replace(/[\s·.,/_*:-]/g, "").toLowerCase();

/** 앞에 있는 규칙일수록 더 정확한 제목 */
const HEADER_RULES: Record<ImportField, RegExp[]> = {
  place: [/^(공간|위치|설치위치|설치공간|장소|설치장소)$/, /^(방|실|구역|층)$/],
  kind: [/^(품목|품목명)$/, /^(항목|종류|물품|품명)$/],
  name: [/^(제품명|상품명|제품|상품|제품이름|상품이름)$/, /제품명|상품명/, /^(이름|name|자재명|자재)$/],
  brand: [/^(브랜드|제조사|메이커|brand)$/],
  model: [/^(모델|모델명|모델번호|품번|제품번호|model)$/],
  spec: [/^(규격|규격색상|사양|스펙|색상|사이즈|크기|옵션)$/, /^규격/],
  category: [/^(분류|카테고리|category)$/, /^(구분|유형)$/],
  shop: [/^(구매처|구입처|판매처|쇼핑몰|업체|업체명|거래처|계약상대)$/, /^(구매처|구입처)/],
  qty: [/^(수량|개수|qty)$/],
  unitPrice: [/^(단가|개당가격)$/, /^단가/],
  price: [/^(금액|합계|합계금액|총액|총금액|금액합계|구매금액|구입금액|결제금액)$/, /^(가격|구매가|구입가|판매가|price)$/, /^(금액|합계)/],
  purchasedAt: [/^(구매일|구입일|구매날짜|구입날짜|구매일자|구입일자|주문일|날짜|일자)$/],
  url: [/^(링크|url|주소|상품링크|구매링크|제품링크)$/],
  memo: [/^(메모|비고|참고|특이사항|memo)$/],
};

function mapHeaders(cells: string[]): ColumnMap {
  const map: ColumnMap = {};
  const used = new Set<number>();
  const names = cells.map(norm);
  for (let level = 0; level < 3; level++) {
    for (const { value: field } of IMPORT_FIELDS) {
      const rule = HEADER_RULES[field][level];
      if (!rule || map[field] != null) continue;
      // 긴 문장은 제목이 아니에요
      const i = names.findIndex((n, idx) => n !== "" && n.length <= 20 && !used.has(idx) && rule.test(n));
      if (i >= 0) {
        map[field] = i;
        used.add(i);
      }
    }
  }
  return map;
}

/** 표마다 제목 줄과 칸을 알아봅니다. 제품 이름 칸을 못 찾은 표는 뺍니다. */
export function planSheets(tables: SheetTable[]): SheetPlan[] {
  const plans: SheetPlan[] = [];
  for (const { name, rows } of tables) {
    let best: { row: number; map: ColumnMap; score: number } | null = null;
    for (let r = 0; r < Math.min(rows.length, 20); r++) {
      const map = mapHeaders(rows[r]);
      const score = Object.keys(map).length;
      if (score >= 2 && (map.name != null || map.kind != null) && score > (best?.score ?? 0)) best = { row: r, map, score };
    }
    if (best) plans.push(makePlan(name, rows, best.row, best.map, true));
  }
  if (plans.length > 0) return plans;
  // 하나도 못 알아보면, 칸이 두 개 넘게 찬 첫 줄을 제목으로 보고 사용자가 고르게 합니다.
  for (const { name, rows } of tables) {
    const r = rows.findIndex((x) => x.filter(Boolean).length >= 2);
    if (r >= 0 && r < rows.length - 1) plans.push(makePlan(name, rows, r, {}, false));
  }
  return plans;
}

function makePlan(name: string, rows: string[][], headerRow: number, map: ColumnMap, recognized: boolean): SheetPlan {
  const headers = rows[headerRow];
  // 금액 제목 → 제목 위에 적힌 '단위: 천원' 순서로 찾아요
  const texts = [map.price, map.unitPrice].flatMap((i) => (i == null ? [] : [headers[i]])).concat(rows.slice(0, headerRow).flat());
  const unitText = texts.find((t) => /(천|만)\s*원|단위\s*[:：]?\s*원|\(원\)/.test(t));
  const unit = !unitText ? null : /천\s*원/.test(unitText) ? "thousand" : /만\s*원/.test(unitText) ? "man" : "won";
  return { name, rows, headerRow, headers, map, recognized, unit };
}

/** 처음부터 켜 둘 표: 공간 칸이 있는 표. 하나도 없으면 첫 표만 켭니다. (공사비 합계표나 인건비표가 섞이지 않게) */
export function defaultSheets(plans: SheetPlan[]): number[] {
  const on = plans.flatMap((p, i) => (p.recognized && p.map.place != null ? [i] : []));
  return on.length ? on : plans.length ? [0] : [];
}

const TOTAL_ROW = /^(총|전체)?\s*(합계|소계|총계|계|total)$|(소계|합계)$/i;

function toNumber(s: string) {
  const t = s.replace(/[\s,원₩]/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/** "2026-03-15", "26.3.15", "2026년 3월" 등 → YYYY-MM-DD */
export function parseDate(s: string): string | null {
  const t = s.trim();
  if (/^\d{5}(\.\d+)?$/.test(t)) return serialToDate(Number(t));
  const m = t.match(/^(\d{4}|\d{2})\s*[-./년]\s*(\d{1,2})(?:\s*[-./월]\s*(\d{1,2})?)?/) ?? t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return null;
  const y = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  const [mo, d] = [Number(m[2]), Number(m[3] || 1)];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1950 || y > 2100 || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const cut = (s: string, n: number) => squash(s).slice(0, n) || null;
export const bare = (s: string) => s.replace(/\s/g, "").toLowerCase();

/** '변기' + '플랫 비데일체형' → '변기 플랫 비데일체형'. 한쪽이 이미 들어 있으면 겹쳐 쓰지 않아요. */
export function joinName(kind: string, name: string) {
  if (!kind || !name) return kind || name;
  if (bare(name).includes(bare(kind))) return name;
  if (bare(kind).includes(bare(name))) return kind;
  return `${kind} ${name}`;
}

/** 표에서 읽은 한 줄. 금액은 표에 적힌 숫자 그대로이고, 원으로 바꾸는 것은 finishItem이 합니다. */
export type RawProduct = {
  place?: string;
  kind?: string;
  name?: string;
  brand?: string;
  model?: string;
  spec?: string;
  /** 앱 분류 값이나, 표에 적힌 분류 이름 */
  category?: string;
  shop?: string;
  qty?: string;
  unitPrice?: number | null;
  price?: number | null;
  /** 그 칸에 단위가 따로 적힌 경우. 없으면 표 전체 단위를 따릅니다 */
  unit?: PriceUnit;
  purchasedAt?: string;
  url?: string;
  memo?: string;
};

/** 칸을 알아본 표에서 제품 줄만 뽑습니다. */
export function rawProducts(plan: SheetPlan): RawProduct[] {
  const { map, rows, headerRow } = plan;
  const body = rows.slice(headerRow + 1);
  const at = (row: string[], f: ImportField) => (map[f] == null ? "" : (row[map[f]] ?? ""));

  // 공간을 첫 줄에만 적고 아래를 비워 둔 표는 위 값을 이어 씁니다.
  const named = body.filter((r) => at(r, "name") || at(r, "kind"));
  const placed = named.filter((r) => at(r, "place")).length;
  const carry = placed > 0 && placed < named.length * 0.6;
  let lastPlace = "";

  const out: RawProduct[] = [];
  for (const row of body) {
    const place = squash(at(row, "place"));
    if (place) lastPlace = place;
    const kind = squash(at(row, "kind"));
    const name = squash(at(row, "name"));
    if (!kind && !name) continue;
    if ([kind, name, place].some((x) => TOTAL_ROW.test(x))) continue;
    // 표 중간에 제목 줄이 다시 나오는 경우
    if ((map.name == null || at(row, "name") === plan.headers[map.name]) && (map.kind == null || at(row, "kind") === plan.headers[map.kind])) continue;
    out.push({
      place: place || (carry ? lastPlace : ""),
      kind,
      name,
      brand: at(row, "brand"),
      model: at(row, "model"),
      spec: at(row, "spec"),
      category: at(row, "category") || plan.name,
      shop: at(row, "shop"),
      qty: at(row, "qty"),
      unitPrice: toNumber(at(row, "unitPrice")),
      price: toNumber(at(row, "price")),
      purchasedAt: at(row, "purchasedAt"),
      url: at(row, "url"),
      memo: at(row, "memo"),
    });
  }
  return out;
}

export function finishItem(raw: RawProduct, unit: PriceUnit, key: string): ImportItem {
  const times = unit === "none" ? 0 : PRICE_UNITS.find((u) => u.value === (raw.unit ?? unit))!.times;
  const money = (n: number | null) => {
    if (n == null || !times) return null;
    const v = Math.round(n * times);
    return v > 0 && v <= MAX_PRICE ? v : null;
  };
  const qty = toNumber(raw.qty ?? "");
  const each = raw.unitPrice ?? null;
  const total = raw.price || (each != null ? each * (qty || 1) : null);
  // 단가가 반올림된 표도 있어서, 합계와 맞을 때만 메모에 남겨요
  const exact = each != null && total != null && Math.abs(each * (qty || 1) - total) <= Math.abs(total) * 0.01;
  const eachWon = exact ? money(each) : null;
  const name = joinName(squash(raw.kind ?? ""), squash(raw.name ?? "")).slice(0, 200);
  const url = raw.url?.trim() ?? "";
  const memo = [raw.memo?.trim(), eachWon && qty != null && qty !== 1 ? `단가 ${eachWon.toLocaleString("ko-KR")}원` : ""].filter(Boolean).join("\n");
  return {
    key,
    name,
    place: cut(raw.place ?? "", 60),
    category: categoryFromLabel(raw.category ?? "", name),
    brand: cut(raw.brand ?? "", 100),
    model: cut(raw.model ?? "", 100),
    spec: cut(raw.spec ?? "", 200),
    shop: cut(raw.shop ?? "", 100),
    qty: cut(raw.qty ?? "", 50),
    price: money(total),
    purchasedAt: parseDate(raw.purchasedAt ?? ""),
    url: /^https?:\/\/\S+$/.test(url) && url.length <= 2000 ? url : null,
    memo: memo.slice(0, 2000) || null,
  };
}

export function buildItems(plan: SheetPlan, unit: PriceUnit, sheetKey: string): ImportItem[] {
  return rawProducts(plan).map((raw, i) => finishItem(raw, unit, `${sheetKey}:${i}`));
}

/** 규칙만으로 충분히 읽히는 표인지. 공간과 제품 칸을 알아봤고, 채워진 줄의 절반 넘게 제품으로 읽혀야 합니다. */
export function readsWell(plans: SheetPlan[]): boolean {
  const on = defaultSheets(plans).map((i) => plans[i]).filter((p) => p.recognized && p.map.place != null);
  if (on.length === 0) return false;
  const filled = on.reduce((n, p) => n + p.rows.slice(p.headerRow + 1).filter((r) => r.some(Boolean)).length, 0);
  // 양식을 아직 채우지 않은 경우도 규칙대로 안내합니다.
  return on.reduce((n, p) => n + rawProducts(p).length, 0) >= filled * 0.5;
}

/** 이미 기록한 제품인지 볼 때 쓰는 값 */
export const sameKey = (p: { name: string; place: string | null; model: string | null }) => [p.name, p.place ?? "", p.model ?? ""].map(bare).join("|");
