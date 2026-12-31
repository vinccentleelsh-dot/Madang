import test from "node:test";
import assert from "node:assert/strict";
import { findSpecies } from "../../content/plants";
import { isDay, lastByKind, logsByYear, parsePlantLines, parsePlantTask, plantedOn, plantedText, plantTaskKey, sinceText, taskForLog } from "../plantLog";

const today = "2026-12-31";

test("심은 때는 아는 만큼만 저장한다", () => {
  assert.equal(plantedOn(2021, null, null, today), "2021");
  assert.equal(plantedOn(2021, 4, null, today), "2021-04");
  assert.equal(plantedOn(2021, 4, 5, today), "2021-04-05");
  assert.equal(plantedOn(2021, null, 5, today), "2021");
  assert.equal(plantedOn(null, 4, 5, today), null);
  assert.equal(plantedOn(2021, 2, 30, today), null);
  assert.equal(plantedOn(2021, 13, null, today), null);
  assert.equal(plantedOn(2027, null, null, today), null);
  assert.equal(plantedOn(2026, null, null, "2026-03-01"), "2026");
  assert.equal(plantedOn(2026, 4, null, "2026-03-01"), null);
});

test("심은 때와 햇수를 읽기 좋게", () => {
  assert.equal(plantedText("2021", today), "2021년 · 6년째");
  assert.equal(plantedText("2021-04", today), "2021년 4월 · 6년째");
  assert.equal(plantedText("2026-04-05", today), "2026년 4월 5일 · 1년째");
});

test("마지막으로 한 날", () => {
  assert.equal(sinceText("2026-12-31", today), "오늘");
  assert.equal(sinceText("2026-12-30", today), "어제");
  assert.equal(sinceText("2026-12-19", today), "12일 전");
  assert.equal(sinceText("2026-03-02", today), "3월 2일");
  assert.equal(sinceText("2025-03-02", today), "2025.3.2");
  assert.deepEqual(
    lastByKind([{ kind: "prune", date: "2025-03-02" }, { kind: "water", date: "2026-07-01" }, { kind: "water", date: "2026-08-01" }, { kind: "note", date: today }]).map((x) => [x.key, x.date]),
    [["water", "2026-08-01"], ["prune", "2025-03-02"]],
  );
});

test("해마다 묶고 순서를 지킨다", () => {
  assert.deepEqual(logsByYear([{ date: "2026-05-01" }, { date: "2026-03-01" }, { date: "2025-01-01" }]).map((y) => [y.year, y.items.length]), [["2026", 2], ["2025", 1]]);
});

test("할 일과 기록을 잇는다", () => {
  assert.deepEqual(parsePlantTask(plantTaskKey("a-b-1", "prune", "2026-05")), { plantId: "a-b-1", kind: "prune", month: "2026-05" });
  assert.equal(parsePlantTask("s:m12-faucet:2026-12"), null);
  assert.equal(parsePlantTask("g:spot:2026-12"), null);
  const pine = { id: "x", speciesKey: "pine" };
  assert.equal(taskForLog(pine, "prune", "2026-05-03"), "p:x:prune:2026-05");
  assert.equal(taskForLog(pine, "prune", "2026-06-03"), null);
  assert.equal(taskForLog(pine, "water", "2026-05-03"), null);
  assert.equal(taskForLog({ id: "x", speciesKey: null }, "prune", "2026-05-03"), null);
});

test("날짜 확인", () => {
  assert.ok(isDay("2024-02-29"));
  assert.ok(!isDay("2026-02-29"));
  assert.ok(!isDay("2026-2-9"));
});

test("여러 식물 한 번에 적기", () => {
  assert.deepEqual(parsePlantLines("배롱나무, 앞마당, 2021\n\n남천\n 장미 , 2020년, 대문 옆 \n잔디\t뒷마당", today), [
    { name: "배롱나무", location: "앞마당", quantity: null, plantedOn: "2021" },
    { name: "남천", location: null, quantity: null, plantedOn: null },
    { name: "장미", location: "대문 옆", quantity: null, plantedOn: "2020" },
    { name: "잔디", location: "뒷마당", quantity: null, plantedOn: null },
  ]);
  assert.deepEqual(parsePlantLines("남천, 옆마당, 20주, 2022\n수국, 1 그루", today), [
    { name: "남천", location: "옆마당", quantity: "20주", plantedOn: "2022" },
    { name: "수국", location: null, quantity: "1 그루", plantedOn: null },
  ]);
  const when = (s: string) => parsePlantLines(`잔디, 앞마당, ${s}`, today)[0].plantedOn;
  for (const s of ["2021년 3월", "2021년3월", "2021-03", "2021.3", "2021. 3.", "2021/3"]) assert.equal(when(s), "2021-03", s);
  for (const s of ["2021년 3월 5일", "2021-03-05", "2021.3.5", "2021. 3. 5."]) assert.equal(when(s), "2021-03-05", s);
  assert.equal(when("2021"), "2021");
  assert.equal(when("2021년 13월"), null);
  assert.deepEqual(parsePlantLines(" , \n", today), []);
});

test("이름으로 종류를 찾는다", () => {
  const key = (n: string) => findSpecies(n)?.key;
  assert.equal(key("목수국"), "panicle-hydrangea");
  assert.equal(key("수국"), "hydrangea");
  assert.equal(key("영국장미"), "rose");
  assert.equal(key("배롱나무 핑크"), "crape-myrtle");
  assert.equal(key("배롱"), "crape-myrtle");
  assert.equal(key("무화과나무"), "fig");
  assert.equal(key("삼색 버드나무"), "dappled-willow");
  assert.equal(key("튤립·히아신스·알리움"), "tulip");
  assert.equal(key("영산홍"), "azalea");
  assert.equal(key("버드나무"), undefined);
  assert.equal(key("나무"), undefined);
});
