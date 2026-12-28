import test from "node:test";
import assert from "node:assert/strict";
import { areaKey, matchComplex, placeColumns, placeFromPostcode, placeFromText, placeOf, type KnownComplex } from "../complexFind";

const post = (jibun: string, road: string) => ({ bcode: "4183025021", sido: "경기", sigungu: "양평군", bname: "양수리", bname1: "양서면", bname2: "양수리", jibunAddress: `경기 양평군 양서면 양수리 ${jibun}`, roadAddress: `경기 양평군 양서면 ${road}` });
const empty: KnownComplex = { address: "", area: "", village: "", bcode: "", jibun: "", homes: [], units: [] };
const here = { sido: "경기도", sigungu: "양평군", village: "양수리" };
const units = [{ jibun: "120-1", road: "솔내길 2" }, { jibun: "양수리 120-2", road: "" }, { jibun: "77", road: "" }];

test("주소 찾기 결과를 지번과 동네까지 읽는다", () => {
  assert.deepEqual(placeFromPostcode(post("120-15", "솔내길 6")), { address: "경기 양평군 양서면 솔내길 6", sido: "경기", sigungu: "양평군", village: "양서면 양수리", bcode: "4183025021", jibun: "120-15" });
  assert.equal(placeFromText("경기 양평군 양서면 양수리 120-15").jibun, "120-15");
  assert.equal(placeFromText("경기 양평군 양서면 솔내길 6").jibun, "");
});

test("시·도 이름을 다르게 적어도 같은 곳으로 본다", () => {
  assert.equal(areaKey({ sido: "경기도", sigungu: "양평군" }), areaKey({ sido: "경기", sigungu: "양평군" }));
  assert.equal(areaKey({ sido: "충청북도", sigungu: "청주시 상당구" }), areaKey({ sido: "충북", sigungu: "청주시상당구" }));
  assert.equal(areaKey({ sido: "세종특별자치시", sigungu: "" }), areaKey({ sido: "세종", sigungu: "세종특별자치시" }));
  assert.notEqual(areaKey({ sido: "경남", sigungu: "고성군" }), areaKey({ sido: "강원", sigungu: "고성군" }));
  assert.notEqual(areaKey({ sido: "경상남도", sigungu: "고성군" }), areaKey({ sido: "경상북도", sigungu: "고성군" }));
});

test("주소를 적지 않은 예전 단지도 세대 지번·도로명과 회원 동네로 찾는다", () => {
  const c = { ...empty, homes: [here], units };
  assert.equal(matchComplex(placeFromPostcode(post("120-2", "솔내길 4")), c), "exact"); // 지번
  assert.equal(matchComplex(placeFromPostcode(post("300", "솔내길 2")), c), "exact"); // 도로명
  assert.equal(matchComplex(placeFromPostcode(post("120-9", "달빛길 9")), c), "near"); // 본번
  assert.equal(matchComplex(placeFromPostcode(post("300", "솔내길 40")), c), "near"); // 같은 길
  assert.equal(matchComplex(placeFromPostcode(post("77-3", "달빛길 9")), c), null); // 하나뿐인 본번
  assert.equal(matchComplex(placeFromPostcode(post("300", "달빛길 9")), c), null);
});

test("다른 동네의 같은 지번은 찾지 않는다", () => {
  const far = { ...empty, homes: [{ sido: "경남", sigungu: "거제시", village: "양수리" }], units };
  assert.equal(matchComplex(placeFromPostcode(post("120-1", "솔내길 2")), far), null);
});

test("주소가 하나도 없는 단지는 같은 동네일 때만 물어본다", () => {
  assert.equal(matchComplex(placeFromPostcode(post("5", "달빛길 9")), { ...empty, homes: [here] }), "near");
  assert.equal(matchComplex(placeFromPostcode(post("5", "달빛길 9")), empty), null);
});

test("저장한 단지 주소로 다시 찾는다", () => {
  const p = placeFromPostcode(post("120-15", "솔내길 6"));
  const saved = placeColumns(p);
  const c = { ...empty, ...placeOf(saved), area: saved.area };
  assert.equal(matchComplex(p, c), "exact");
  assert.equal(matchComplex(placeOf(saved), c), "exact");
  assert.equal(matchComplex(placeFromPostcode(post("120-3", "달빛길 1")), c), "near");
  // 우리 집 주소처럼 지번을 모를 때
  assert.equal(matchComplex({ ...p, bcode: "", jibun: "" }, c), "exact");
});
