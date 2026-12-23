import { test } from "node:test";
import assert from "node:assert/strict";
import { finishItem, planSheets, readsWell } from "../productImport";
import { MAX_SCAN_TEXT, checkAnswer, commonUnit, scanChunks, type ScanAnswer } from "../productScan";

// 아래 제품과 금액은 모두 지어낸 예시입니다.
const table = (rows: string[][], name = "우리집") => ({ name, rows });
const item = (x: Partial<ScanAnswer["items"][number]>): ScanAnswer["items"][number] => ({ row: 1, category: "etc", ...x });

test("표 나누기: 빠지는 줄이 없고 뒤 조각에는 앞의 공간이 붙음", () => {
  const rows = [["우리집 물건 정리"], [], ["거실", "가나 소파"], ...Array.from({ length: 95 }, (_, i) => ["", `가나 선반 ${i}`])];
  const chunks = scanChunks([table(rows), table([["메모"]], "빈 시트")]);
  assert.equal(chunks.length, 3);
  assert.deepEqual([chunks[0].from, chunks.at(-1)!.to], [1, rows.length]);
  for (let i = 1; i < chunks.length; i++) assert.equal(chunks[i].from, chunks[i - 1].to + 1);
  assert.match(chunks[2].text, /A열에 마지막으로 적힌 값: 거실 \(3행\)/);
  assert.ok(!chunks[0].text.includes("참고할 줄"));
});

test("표 나누기: 한 칸만 적힌 공간 줄이 멀리 있어도 붙음", () => {
  const rows = ["거실", "주방"].flatMap((place) => [["", place], ...Array.from({ length: 30 }, (_, i) => ["", `가나 물건 ${i}`, "10"])]);
  const chunks = scanChunks([table(rows)]);
  assert.match(chunks[1].text.split("<읽을 줄>")[0], /32행 \| B: 주방/);
});

test("표 나누기: 글이 긴 표도 보낼 수 있는 길이 안", () => {
  const rows = Array.from({ length: 80 }, () => Array.from({ length: 12 }, () => "가".repeat(3000)));
  const chunks = scanChunks([table(rows)]);
  assert.ok(chunks.every((c) => c.text.length <= MAX_SCAN_TEXT), String(Math.max(...chunks.map((c) => c.text.length))));
  assert.equal(chunks.at(-1)!.to, 80);
});

test("AI 답 확인: 표에 없는 줄·금액·모델번호는 쓰지 않음", () => {
  const rows = [["거실"], ["가나 소파", "SF-100", "1,200"], ["다라 조명", "", "35만원"], ["마바 탁자"]];
  const [chunk] = scanChunks([table(rows)]);
  const got = checkAnswer(
    {
      unit: "thousand",
      items: [
        item({ row: 2, place: "거실", name: "가나 소파", model: "SF-100", price: 1200 }),
        item({ row: 3, name: "다라 조명", model: "ZZ-999", price: 350000 }),
        item({ row: 4, name: "없는 냉장고" }),
        item({ row: 40, name: "가나 소파" }),
      ],
    },
    chunk,
    rows,
  );
  assert.deepEqual(got.map((x) => [x.name, x.model, x.price]), [["가나 소파", "SF-100", 1200], ["다라 조명", undefined, null]]);
});

test("단위: 칸 안에 적힌 단위가 표 단위보다 먼저", () => {
  assert.equal(commonUnit(["unknown", "man", "man", "won"]), "man");
  assert.equal(commonUnit(["unknown"]), null);
  assert.equal(finishItem({ name: "가나 조명", category: "light", price: 35, unit: "man" }, "won", "0:0").price, 350000);
  assert.equal(finishItem({ name: "가나 소파", category: "furniture", price: 1200 }, "thousand", "0:1").price, 1200000);
});

test("칸 제목으로 충분한 표만 AI 없이 읽음", () => {
  assert.equal(readsWell(planSheets([table([["공간", "제품명", "금액"], ["거실", "가나 소파", "100"], ["주방", "다라 냉장고", "200"]])])), true);
  assert.equal(readsWell(planSheets([table([["우리집 물건"], ["거실"], ["가나 소파", "100"], ["다라 조명", "35만원"]])])), false);
});
