import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { SheetFileError, parseCsv, readSheetFile } from "../sheetFile";
import { buildItems, defaultSheets, joinName, parseDate, planSheets } from "../productImport";
import { categoryFromLabel } from "../productCategory";

// 아래 제품과 금액은 모두 지어낸 예시입니다.
type Cell = string | number | { f: string; v?: number } | { date: number } | null;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** 테스트용 작은 .xlsx */
function xlsx(sheets: { name: string; rows: Cell[][]; merges?: string[]; hidden?: boolean }[]) {
  const col = (i: number) => String.fromCharCode(65 + i);
  const strings: string[] = [];
  const cell = (c: Cell, ref: string) => {
    if (c == null) return `<c r="${ref}" s="0"/>`;
    if (typeof c === "string") return `<c r="${ref}" t="s"><v>${strings.push(c) - 1}</v></c>`;
    if (typeof c === "number") return `<c r="${ref}"><v>${c}</v></c>`;
    if ("date" in c) return `<c r="${ref}" s="1"><v>${c.date}</v></c>`;
    return `<c r="${ref}"><f>${c.f}</f>${c.v == null ? "" : `<v>${c.v}</v>`}</c>`;
  };
  const files: Record<string, Uint8Array> = {};
  sheets.forEach((s, i) => {
    const rows = s.rows.map((r, y) => (r.length ? `<row r="${y + 1}">${r.map((c, x) => cell(c, `${col(x)}${y + 1}`)).join("")}</row>` : "")).join("");
    const merges = s.merges ? `<mergeCells>${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "";
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`<worksheet><cols><col min="1" max="1"/></cols><sheetData>${rows}</sheetData>${merges}</worksheet>`);
  });
  files["xl/workbook.xml"] = strToU8(`<workbook><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  files["xl/_rels/workbook.xml.rels"] = strToU8(`<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`);
  files["xl/styles.xml"] = strToU8(`<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy&quot;년&quot; m&quot;월&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>`);
  files["xl/sharedStrings.xml"] = strToU8(`<sst>${strings.map((s, i) => (i % 2 ? `<si><r><t>${esc(s.slice(0, 1))}</t></r><r><t xml:space="preserve">${esc(s.slice(1))}</t></r></si>` : `<si><t>${esc(s)}</t><rPh><t>x</t></rPh></si>`)).join("")}</sst>`);
  return zipSync(files);
}

const load = (bytes: Uint8Array, name = "a.xlsx") => planSheets(readSheetFile(name, bytes));

test("공간·품목·모델·천원 단위 표를 제품으로 읽기", () => {
  const plans = load(xlsx([
    { name: "제품 목록", rows: [
      ["공간", "품목", "제품명·규격", "모델번호", "분류", "구입처·업체", "수량", "단가(천원)", "금액(천원)", "메모", "공사비 항목"],
      ["주방", "인덕션", "가나 3구", "GN-3", "가전", "가나전자", 1, 900, 900, "A&B < C", "가전"],
      ["현관", "현관 타일", "무광 600*600", null, "타일", "다라타일", 7, 50, { f: "G3*H3", v: 350 }, null, "타일"],
      ["욕실", "변기", "일체형", "TT-1", "욕실", null, 3, 200.5, { f: "G4*H4" }, null, "도기"],
      ["욕실", "매입등", null, null, "조명", null, 82, 7, 541, null, "전기"],
      ["욕실", "거울", null, null, "욕실", null, 1, null, 0, null, "도기"],
      ["합계", null, null, null, null, null, null, null, 9999, null, null],
    ] },
    { name: "공사비 요약", rows: [["항목", "현재 금액(천원)", "메모"], ["목공", 100, null]] },
    { name: "확인할 점", rows: [["번호", "위치", "내용"], [1, "주방", "모델 확인"]] },
    { name: "숨긴 표", hidden: true, rows: [["공간", "제품명"], ["방", "비밀"]] },
  ]));
  assert.deepEqual(plans.map((p) => p.name), ["제품 목록", "공사비 요약"]);
  assert.deepEqual(defaultSheets(plans), [0]);
  assert.equal(plans[0].unit, "thousand");
  const items = buildItems(plans[0], "thousand", "0");
  assert.deepEqual(items.map((i) => [i.place, i.name, i.category, i.price]), [
    ["주방", "인덕션 가나 3구", "appliance", 900_000],
    ["현관", "현관 타일 무광 600*600", "paint", 350_000],
    ["욕실", "변기 일체형", "water", 601_500], // 계산 결과가 저장 안 된 칸은 단가×수량
    ["욕실", "매입등", "light", 541_000],
    ["욕실", "거울", "interior", null],
  ]);
  assert.equal(items[0].model, "GN-3");
  assert.equal(items[0].shop, "가나전자");
  assert.equal(items[0].memo, "A&B < C");
  assert.equal(items[1].memo, "단가 50,000원");
  assert.equal(items[3].memo, null); // 반올림된 단가는 남기지 않음
  assert.ok(buildItems(plans[0], "none", "0").every((i) => i.price === null && !i.memo?.includes("단가")));
});

test("위에 안내 줄이 있고 공간을 합치거나 비워 둔 표", () => {
  const [merged] = load(xlsx([{ name: "정원", merges: ["A4:A5"], rows: [
    ["단위: 만원", null, null, null], [],
    ["위치", "품목", "수량", "금액", "구매일"],
    ["앞마당", "남천", 15, 7.5, { date: 46096 }],
    [null, "자갈", 10, 15, "2026년 3월"],
  ] }]));
  assert.equal(merged.unit, "man");
  assert.deepEqual(buildItems(merged, "man", "0").map((i) => [i.place, i.name, i.category, i.price, i.purchasedAt]), [
    ["앞마당", "남천", "garden", 75_000, "2026-03-15"],
    ["앞마당", "자갈", "garden", 150_000, "2026-03-01"],
  ]);
  const [blank] = load(new TextEncoder().encode("공간,제품명\n거실,소파\n,탁자\n,조명\n침실,침대\n,협탁\n"), "가구.csv");
  assert.deepEqual(buildItems(blank, "won", "0").map((i) => i.place), ["거실", "거실", "거실", "침실", "침실"]);
});

test("CSV: 따옴표, 줄바꿈, EUC-KR", () => {
  assert.deepEqual(parseCsv('a,"b ""1"", c"\r\n"두\n줄",2'), [["a", 'b "1", c'], ["두\n줄", "2"]]);
  const eucKr = new Uint8Array([0xb0, 0xf8, 0xb0, 0xa3, 0x2c, 0xc1, 0xa6, 0xc7, 0xb0, 0xb8, 0xed, 0x0a, 0xb0, 0xc5, 0xbd, 0xc7, 0x2c, 0x54, 0x56]); // 공간,제품명 / 거실,TV
  const [plan] = load(eucKr, "a.csv");
  assert.deepEqual(buildItems(plan, "won", "0").map((i) => [i.place, i.name]), [["거실", "TV"]]);
});

test("제목을 못 알아보면 사용자가 칸을 고르게", () => {
  const [plan] = load(xlsx([{ name: "표", rows: [["어디", "무엇"], ["거실", "소파"]] }]));
  assert.equal(plan.recognized, false);
  assert.deepEqual(buildItems(plan, "won", "0"), []);
  assert.deepEqual(buildItems({ ...plan, map: { place: 0, name: 1 } }, "won", "0").map((i) => [i.place, i.name]), [["거실", "소파"]]);
});

test("공사 내역서의 '계약상대' 칸은 구매처로 읽음", () => {
  const [plan] = planSheets([{ name: "가구", rows: [["품목", "제품명", "계약상대"], ["책장", "모던500", "한샘"]] }]);
  assert.equal(buildItems(plan, "won", "0")[0].shop, "한샘");
});

test("읽을 수 없는 파일은 이유를 알려 줌", () => {
  assert.throws(() => readSheetFile("a.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), SheetFileError);
  assert.throws(() => readSheetFile("a.xlsx", new Uint8Array([0x50, 0x4b, 3, 4, 0])), SheetFileError);
  assert.throws(() => readSheetFile("a.pdf", new Uint8Array([0x25, 0x50])), SheetFileError);
});

test("내려받는 양식을 그대로 채워 올릴 수 있음", () => {
  const tables = readSheetFile("t.xlsx", new Uint8Array(readFileSync("public/product-import-template.xlsx")));
  const plans = planSheets(tables);
  assert.deepEqual(plans.map((p) => p.name), ["제품 목록"]);
  assert.equal(plans[0].unit, "won");
  assert.deepEqual(Object.keys(plans[0].map).sort(), ["brand", "category", "memo", "model", "name", "place", "price", "purchasedAt", "qty", "shop", "spec", "url"]);
  assert.deepEqual(buildItems(plans[0], "won", "0"), []);
});

test("이름 합치기, 날짜, 분류", () => {
  assert.equal(joinName("롤스크린", "암막 롤스크린"), "암막 롤스크린");
  assert.equal(joinName("변기", ""), "변기");
  assert.equal(parseDate("26.3.5"), "2026-03-05");
  assert.equal(parseDate("20260305"), "2026-03-05");
  assert.equal(parseDate("2026-02-30"), null);
  assert.equal(parseDate("추후"), null);
  assert.equal(categoryFromLabel("조명·전기", "아무거나"), "light");
  assert.equal(categoryFromLabel("벽지·바닥", "마루"), "paint");
  assert.equal(categoryFromLabel("", "데크 오일"), "paint");
});
