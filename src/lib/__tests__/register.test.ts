import { test } from "node:test";
import assert from "node:assert/strict";
import { buildingOf, dateText, draftFromApi, draftOf, homePatch, isEmptyDraft, numberText, otherAddress, structureOf, tidyDraft, timelineOf } from "../register";

test("면적·층수 글자에서 숫자만 뽑는다", () => {
  assert.equal(numberText("1,024.50㎡"), "1024.5");
  assert.equal(numberText("지상 2층"), "2");
  assert.equal(numberText("-"), "");
  assert.equal(numberText("0"), "0");
});

test("여러 모양의 날짜를 맞추고 없는 날은 버린다", () => {
  for (const s of ["2019.5.14.", "2019년 5월 14일", "2019-05-14", "20190514", "2019. 05. 14"]) assert.equal(dateText(s), "2019-05-14", s);
  for (const s of ["", "2019", "2019.13.40", "2019.2.30", "0000-00-00"]) assert.equal(dateText(s), "", s);
});

test("주구조를 앱의 구조 선택지로 바꾼다", () => {
  assert.equal(structureOf("철근콘크리트구조"), "concrete");
  assert.equal(structureOf("철골철근콘크리트구조"), "concrete");
  assert.equal(structureOf("일반목구조"), "wood");
  assert.equal(structureOf("경량철골구조"), "steel");
  assert.equal(structureOf("벽돌구조"), "masonry");
  assert.equal(structureOf("시멘트블록구조"), "masonry");
  assert.equal(structureOf("기타구조"), null);
});

test("이상한 값이 와도 정해진 모양으로 맞춘다", () => {
  assert.ok(isEmptyDraft(tidyDraft(null)));
  const d = tidyDraft({ roof: " - ", mainUse: "단독주택", floorsUp: "2.0", totalArea: 12, floors: [null, { floor: "1층", use: "단독주택", area: "90.12㎡" }, { floor: "" }], changes: "x" });
  assert.equal(d.roof, "");
  assert.equal(d.floorsUp, "2");
  assert.equal(d.totalArea, "");
  assert.deepEqual(d.floors, [{ building: "", floor: "1층", structure: "", use: "단독주택", area: "90.12" }]);
  assert.deepEqual(d.changes, []);
});

test("사람·권리에 관한 변동과 앞날 날짜는 뺀다", () => {
  const d = tidyDraft({
    changes: [
      { date: "2021.3.2", text: "증축 (1층 창고 12㎡)" },
      { date: "2020.1.1", text: "소유자 변경" },
      { date: "2020.1.1", text: "홍길동 800101-1****** 등록" },
      { date: "2999.1.1", text: "증축" },
    ],
  });
  assert.deepEqual(d.changes, [{ date: "2021-03-02", text: "증축 (1층 창고 12㎡)" }]);
});

test("저장할 값: 못 읽은 칸은 기존 집 정보를 건드리지 않는다", () => {
  assert.deepEqual(homePatch(tidyDraft({})), {});
  const d = tidyDraft({ approvalDate: "2019.5.14", totalArea: "181.32", mainStructure: "일반목구조", floors: [{ floor: "1층", use: "주택", area: "90" }] });
  assert.deepEqual(homePatch(d), { builtYear: 2019, areaM2: 181.32, structure: "wood" });
  assert.deepEqual(draftOf(buildingOf(d)), d);
  assert.deepEqual(buildingOf(tidyDraft({})), {});
});

test("타임라인: 사용승인을 한 번만 넣고 날짜순으로 둔다", () => {
  const d = tidyDraft({ approvalDate: "2019.5.14", changes: [{ date: "2021.3.2", text: "증축" }] });
  assert.deepEqual(timelineOf(d).map((r) => r.date), ["2019-05-14", "2021-03-02"]);
  const twice = tidyDraft({ approvalDate: "2019.5.14", changes: [{ date: "2019.5.14", text: "신축 사용승인" }] });
  assert.equal(timelineOf(twice).length, 1);
});

test("등록한 주소와 대장 주소가 다른 집인지 본다", () => {
  assert.equal(otherAddress("경기 양평군 서종면 솔내길 12", "경기도 양평군 서종면 솔내길 12 (문호리)"), false);
  assert.equal(otherAddress("경기 양평군 서종면 솔내길 12", "경기도 양평군 서종면 솔내길 14"), true);
  assert.equal(otherAddress("경기 양평군 솔내로12번길 3", "경기도 양평군 솔내로12번길 3"), false);
  assert.equal(otherAddress("경기 양평군 문호리 123-4", "경기도 양평군 솔내길 14"), false);
});

// 공공데이터포털 응답 모양 (값은 지어낸 것)
const title = { mgmBldrgstPk: "1", mainAtchGbCd: "0", mainAtchGbCdNm: "주건축물", mainPurpsCdNm: "단독주택", etcPurps: "단독주택", newPlatPlc: " 경기도 양평군 양서면 시험길 6", strctCdNm: "철근콘크리트구조", etcStrct: "철근콘크리트구조", roofCdNm: "기타지붕", etcRoof: "경사지붕(징크)", platArea: 330, archArea: 95.5, bcRat: 28.94, totArea: 180.25, vlRat: 45.1, heit: 0, grndFlrCnt: 2, ugrndFlrCnt: 1, indrAutoUtcnt: 1, oudrAutoUtcnt: 1, useAprDay: "20200915", pmsDay: "20190402", stcnsDay: " " };
test("주소로 불러온 대장을 앱의 칸으로 옮긴다", () => {
  const got = draftFromApi({
    titles: [{ mgmBldrgstPk: "2", mainAtchGbCd: "1", mainPurpsCdNm: "창고", totArea: 500 }, title],
    floors: [
      { mgmBldrgstPk: "1", flrGbCdNm: "지상", flrNo: 2, flrNoNm: "2층", strctCdNm: "철근콘크리트구조", etcPurps: "단독주택", area: 60 },
      { mgmBldrgstPk: "1", flrGbCdNm: "지하", flrNo: 1, flrNoNm: "지1", strctCdNm: "철근콘크리트구조", etcPurps: "주차장", area: 40.1 },
      { mgmBldrgstPk: "2", flrGbCdNm: "지상", flrNo: 1, flrNoNm: "1층", mainPurpsCdNm: "창고", area: 10 },
      { mgmBldrgstPk: "9", flrNo: 1, flrNoNm: "1층", area: 99 },
    ],
    zones: [{ jijiguGbCd: "2", jijiguCdNm: "경관지구" }, { jijiguGbCd: "1", jijiguGbCdNm: "용도지역코드", jijiguCdNm: "제1종전용주거지역", reprYn: "1" }],
    septic: [{ mgmBldrgstPk: "1", modeCdNm: "부패탱크방법", capaPsper: 10 }],
  })!;
  const { floors, changes, ...rest } = got.draft;
  assert.deepEqual(rest, {
    approvalDate: "2020-09-15", totalArea: "180.25", mainStructure: "철근콘크리트구조", roof: "경사지붕(징크)", floorsUp: "2", floorsDown: "1", siteArea: "330", buildingArea: "95.5",
    coverage: "28.94", floorAreaRatio: "45.1", height: "", mainUse: "단독주택", zoning: "제1종전용주거지역", septic: "부패탱크방법 10인용", parking: "2", permitDate: "2019-04-02", startDate: "",
  });
  assert.deepEqual(floors.map((f) => [f.building, f.floor, f.use, f.area]), [["주1", "지하 1층", "주차장", "40.1"], ["주1", "2층", "단독주택", "60"], ["부1", "1층", "창고", "10"]]);
  assert.deepEqual(changes, []);
  assert.equal(got.road, "경기도 양평군 양서면 시험길 6");
});
test("건물이 하나면 어느 건물인지 적지 않고, 건물이 없으면 null", () => {
  assert.equal(draftFromApi({ titles: [title], floors: [{ mgmBldrgstPk: "1", flrNo: 1, flrNoNm: "1층", area: 60 }], zones: [], septic: [] })!.draft.floors[0].building, "");
  assert.equal(draftFromApi({ titles: [], floors: [], zones: [], septic: [] }), null);
});
