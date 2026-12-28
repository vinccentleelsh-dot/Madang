import { test } from "node:test";
import assert from "node:assert/strict";
import { degree, dueTag, homeHeadline, weatherLine } from "../headline";

const w = { temp: 5, sky: "맑음", todayMin: 3, tomorrowMin: 4, rainTomorrowMm: 0, windMax: 3 };

test("날씨가 급하면 날씨를 먼저 말해요", () => {
  assert.equal(homeHeadline({ ...w, tomorrowMin: -11 }, 12, 4)[1], "수도를 살펴보세요");
  assert.equal(homeHeadline({ ...w, rainTomorrowMm: 40 }, 7, 4)[0], "내일 비가 많이 와요.");
  assert.equal(homeHeadline({ ...w, windMax: 15 }, 4, 4)[0], "바람이 강해요.");
  assert.equal(homeHeadline({ ...w, todayMin: -1 }, 11, 4)[0], "영하로 내려가요.");
});

test("날씨가 괜찮거나 모르면 할 일을 말해요", () => {
  assert.deepEqual(homeHeadline(w, 4, 3), ["4월 할 일이", "3개 남았어요"]);
  assert.deepEqual(homeHeadline(null, 4, 0), ["이번 달 할 일을", "모두 마쳤어요"]);
});

test("기온은 영하를 말로 적고, 0에 가까운 음수도 0도", () => {
  assert.equal(degree(-2.6), "영하 3도");
  assert.equal(degree(-0.3), "0도");
  assert.deepEqual(weatherLine({ ...w, temp: -3, tomorrowMin: -11 }), { now: "지금 영하 3도", more: "맑음, 내일 새벽 영하 11도" });
  assert.equal(weatherLine(null), null);
});

test("기한 표시", () => {
  assert.deepEqual(dueTag("2026-12-28", "2026-12-29"), { text: "지남", urgent: true });
  assert.deepEqual(dueTag("2026-12-29", "2026-12-29"), { text: "오늘", urgent: true });
  assert.deepEqual(dueTag("2027-01-04", "2026-12-29"), { text: "D-6", urgent: false });
  assert.equal(dueTag("2027-01-31", "2026-12-29"), null);
});
