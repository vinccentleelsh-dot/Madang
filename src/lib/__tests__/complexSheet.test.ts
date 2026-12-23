import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyEdit, buildRows, changeKind, checkRows, droppedHeaders, findUnit, looksLikePerson, planComplexSheets, type ComplexPlan } from "../complexSheet";
import { maskSecrets } from "../kakaoImport";
import { readSheetFile } from "../sheetFile";

// 아래 이름, 번호, 금액은 모두 지어낸 예시입니다.
const funds = [{ key: "residents", name: "입주민 관리비" }, { key: "union", name: "조합 관리비" }];
const plan = (name: string, rows: string[][]) => planComplexSheets([{ name, rows }])[0];
const build = (p: ComplexPlan, sheetKey = "0") => buildRows(p, { sheetKey, unit: p.unit ?? "won", year: 2026, fundKey: "residents", funds });
const read = (name: string, rows: string[][]) => build(plan(name, rows));

test("시트 이름이 달라도 제목 칸으로 종류를 알아보기", () => {
  const kinds = planComplexSheets([
    { name: "Sheet1", rows: [["번지", "지번", "도로명주소", "입주여부"], ["1", "10-1", "가나1길 2", "입주"]] },
    { name: "Sheet2", rows: [["거래일시", "적요", "출금액", "입금액", "잔액"], ["2026-03-02 10:11:12", "전기요금", "50,000", "", "1"]] },
    { name: "Sheet3", rows: [["업체명", "연락처", "작업내용"], ["가나설비", "02-000-0000", "수도"]] },
    { name: "Sheet4", rows: [["번지", "납부여부", "납부일"], ["1", "완납", "2026-01-05"]] },
    { name: "Sheet5", rows: [["안건", "찬성", "반대", "결과"], ["가로등 교체", "12", "3", "가결"]] },
    { name: "공용 비품", rows: [["품명", "보관장소", "수량"], ["예초기", "창고", "1"]] },
    { name: "도면 목록", rows: [["파일명", "보관장소"], ["전기 도면", "관리동"]] },
    { name: "관리동 이용", rows: [["제목", "내용"], ["이용 시간", "9시부터"]] },
    { name: "알림", rows: [["제목", "내용", "날짜"], ["단수", "3시부터", "2026-01-02"]] },
    { name: "2월 회의", rows: [["제목", "내용"], ["가로등", "교체하기로 함"]] },
  ]).map((p) => p.kind);
  assert.deepEqual(kinds, ["unit", "ledger", "vendor", "due", "decision", "equipment", "doc", "wiki", "notice", "decision"]);
});

test("세대 표: 이름·전화번호·비밀번호는 넣지 않고 연락처가 있는지만 남기기", () => {
  const p = plan("세대 현황", [
    ["단지 세대 현황"],
    ["번지", "소유자 성명", "휴대폰", "지번", "도로명주소", "입주여부", "현관 비밀번호", "비고"],
    ["33번지", "홍길동", "010-0000-1234", "가상시 나라동 499-15", "가상시 나라동 가나2길 6 (나라동)", "입주", "9876*", "연락은 010-0000-1234"],
    ["34", "성춘향", "", "499-16", "", "미입주", "", ""],
  ]);
  const rows = build(p);
  assert.deepEqual(rows[0].fields, { lotNo: "33", jibun: "499-15", road: "가나2길 6", contact: "yes" });
  assert.equal(rows[0].status, "occupied");
  assert.equal(rows[1].status, "empty");
  assert.equal(rows[1].fields.contact, "no");
  assert.doesNotMatch(JSON.stringify(rows), /홍길동|성춘향|1234|9876/);
  assert.deepEqual(droppedHeaders(p), ["소유자 성명", "현관 비밀번호"]);
});

test("통장 내역: 들어온 돈·나간 돈, 보낸 사람 이름 가리기, 이월은 한 번만", () => {
  const rows = checkRows(read("2026 통장", [
    ["거래일시", "적요", "출금액", "입금액", "잔액"],
    ["2026.01.01", "전월이월", "", "1,000,000", "1,000,000"],
    ["2026.01.05 09:10", "홍길동", "", "50,000", "1,050,000"],
    ["2026.01.07", "크린넷 수리", "300,000", "", "750,000"],
    ["2026.02.01", "전월이월", "", "750,000", "750,000"],
    ["", "전기요금", "10,000", "", "740,000"],
    ["합계", "", "310,000", "", ""],
  ]), new Set(), []);
  assert.deepEqual(rows.map((r) => [r.date, r.status, r.amount, r.title]), [
    ["2026-01-01", "in", 1_000_000, "전월이월"],
    ["2026-01-05", "in", 50_000, "입금"],
    ["2026-01-07", "out", 300_000, "크린넷 수리"],
    ["2026-02-01", "in", 750_000, "전월이월"],
    ["2026-02-01", "out", 10_000, "전기요금"],
  ]);
  assert.equal(rows[0].hold, null);
  assert.ok(rows[3].hold);
  assert.doesNotMatch(JSON.stringify(rows), /홍길동|잔액/);
});

test("금액 한 칸 장부: 구분 칸, 시트 이름, 음수, 천원 단위", () => {
  assert.deepEqual(read("장부", [["날짜", "구분", "내용", "금액(천원)"], ["3/2", "수입", "관리비", "600"], ["3월 5일", "지출", "제초", "-20"], ["2026-03-06", "지출", "제초", "20"]]).map((r) => [r.date, r.status, r.amount]), [
    ["2026-03-02", "in", 600_000],
    ["2026-03-05", "in", 20_000],
    ["2026-03-06", "out", 20_000],
  ]);
  assert.equal(read("2025년 수입", [["날짜", "내용", "금액"], ["5.1", "관리비", "1000"]])[0].status, "in");
  assert.equal(read("2025년 수입", [["날짜", "내용", "금액"], ["5.1", "관리비", "1000"]])[0].date, "2025-05-01");
  assert.equal(read("지출", [["날짜", "내용", "금액"], ["2026-05-01", "제초", "1000"]])[0].status, "out");
});

test("날짜를 모르는 장부 줄은 고친 뒤에만 넣기", () => {
  const [r] = read("지출", [["날짜", "내용", "금액"], ["봄", "제초", "1000"]]);
  assert.ok(r.problem);
  assert.equal(applyEdit(r, { date: "2026-04-01" }).problem, null);
  assert.ok(applyEdit(r, { body: "메모" }).problem);
});

test("업체: 전화번호는 남기고 모르는 칸은 내용에, 비밀번호·주민번호·계좌는 가리기", () => {
  const [r] = read("업체", [
    ["업체명", "연락처", "하는 일", "금액", "보증기간", "담당자", "계약 조건", "비고"],
    ["가나설비", "010-0000-1234", "크린넷 수리", "60만원", "2년", "김과장", "선금 30%", "계좌 111-22-3333333 / 주민번호 900101-1234567"],
  ]);
  assert.equal(r.fields.contact, "010-0000-1234");
  assert.equal(r.fields.amount, "600,000원");
  assert.equal(r.fields.warrantyUntil, undefined);
  assert.match(r.body, /보증: 2년/);
  assert.match(r.body, /담당자: 김과장\n계약 조건: 선금 30%/);
  assert.doesNotMatch(r.body, /3333333|900101/);
});

test("비밀번호를 적은 줄은 다른 칸의 숫자도 가리기", () => {
  const [r] = read("단지 안내", [["제목", "내용"], ["관리동 비밀번호", "4321 누르고 별표"]]);
  assert.equal(r.kind, "wiki");
  assert.equal(r.body, "●●●● 누르고 별표");
  assert.equal(r.fields.section, "hall");
});

test("회의·서류·할 일의 상태 읽기", () => {
  const d = read("회의 결과", [["안건", "결정일", "결정 내용", "찬성", "반대"], ["옹벽 세척", "2026-10-05", "진행하기로 함", "15명", "2"], ["정자 설치", "2026-10-05", "부결", "3", "14"]]);
  assert.deepEqual(d.map((r) => [r.status, r.fields.yes, r.date]), [["decided", "15", "2026-10-05"], ["rejected", "3", "2026-10-05"]]);
  assert.deepEqual(read("서류", [["서류명", "보유여부", "보관장소"], ["토목 도면", "X", ""], ["계약서", "", "관리동"], ["전기 도면", "시공사 보관", ""]]).map((r) => r.status), ["missing", "have", "elsewhere"]);
  assert.deepEqual(read("일정", [["할 일", "기한", "완료 여부"], ["소화기 점검", "2026-12-30", ""], ["제초", "2026-08-01", "완료"], ["누수 점검", "2026-08-01", "미완료"]]).map((r) => r.status), ["open", "done", "open"]);
});

test("납부: 세대 찾기, 연도, 이미 있는 줄", () => {
  const units = [{ lotNo: "33", jibun: "499-15", road: "가나2길 6", alias: "초록이네" }, { lotNo: "4", jibun: "499-4", road: "", alias: "" }];
  const rows = read("2025 관리비 납부", [["번지", "성명", "납부액", "납부일"], ["33번지", "홍길동", "600,000", "2025-01-03"], ["499-4", "", "", ""], ["99", "", "600000", "2025-02-01"]]);
  assert.deepEqual(rows.map((r) => [r.fields.year, r.status, r.amount]), [["2025", "paid", 600_000], ["2025", "unpaid", null], ["2025", "paid", 600_000]]);
  const checked = checkRows(rows, new Set(["due:33|499-15|가나2길6|초록이네:2025"]), units);
  assert.equal(checked[0].hold, "이미 있어요");
  assert.equal(checked[1].problem, null);
  assert.ok(checked[2].problem);
  assert.equal(findUnit("초록이네", units), units[0]);
  assert.equal(findUnit("가나2길 6", units), units[0]);
  assert.equal(findUnit("", units), null);
});

test("같은 파일의 세대 시트로도 납부를 맞추고, 두 번 나온 세대는 하나만", () => {
  const plans = planComplexSheets([
    { name: "세대", rows: [["번지", "지번"], ["1", "10-1"], ["1", "10-1"]] },
    { name: "납부", rows: [["번지", "연도", "납부 여부"], ["1", "2026", "O"]] },
  ]);
  const rows = checkRows(plans.flatMap((p, i) => build(p, String(i))), new Set(), []);
  assert.deepEqual(rows.map((r) => [r.kind, r.hold, r.problem]), [["unit", null, null], ["unit", "표에 두 번 나와요", null], ["due", null, null]]);
});

test("종류를 바꾸면 칸도 다시 맞추기", () => {
  const p = changeKind(plan("Sheet1", [["제목", "내용", "날짜"], ["단수 안내", "3시부터", "2026-01-02"]]), "todo");
  assert.equal(p.kind, "todo");
  assert.equal(build(p)[0].title, "단수 안내");
});

test("보낸 사람 이름 짐작", () => {
  for (const s of ["홍길동", "김영자", "이 순 신", "박문수님"]) assert.equal(looksLikePerson(s), true, s);
  for (const s of ["전기료", "이월금", "관리비", "조합비", "예금이자", "한국전력공사", "이자"]) assert.equal(looksLikePerson(s), false, s);
});

test("전화번호와 날짜, 지번은 계좌번호로 가리지 않기", () => {
  assert.equal(maskSecrets("010-0000-1234 2026-05-01 499-15 02-000-0000"), "010-0000-1234 2026-05-01 499-15 02-000-0000");
  assert.equal(maskSecrets("비번 1234# 계좌 3333-01-1234567"), "비번 ●●●● 계좌 (계좌번호 가림)");
});

test("빈 양식: 모든 시트의 종류와 칸을 알아보고, '적는 법'은 넘어가기", () => {
  const tables = readSheetFile("t.xlsx", new Uint8Array(readFileSync("public/complex-import-template.xlsx")));
  assert.equal(planComplexSheets(tables).length, 0);
  const filled = tables.slice(1).map((t) => ({ ...t, rows: [t.rows[0], t.rows[0].map(() => "1")] }));
  const plans = planComplexSheets(filled);
  assert.deepEqual(plans.map((p) => p.kind), ["unit", "due", "ledger", "vendor", "equipment", "doc", "decision", "notice", "wiki", "todo"]);
  for (const p of plans) {
    const used = new Set(Object.values(p.map));
    assert.deepEqual(p.headers.filter((_, i) => !used.has(i)), [], p.name);
  }
});
