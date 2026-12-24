import test from "node:test";
import assert from "node:assert/strict";
import { boxOf, defaultNaming, guessComplex, jibunOf, labelAt, lotName, makeDraft, matchUnit, packMap, pnuFromPostcode, readBuildings, readParcels, shortRoad, tilesFor, toMeters, unpackRings, type Ring } from "../parcels";

// 지어낸 마을. 실제 단지 자료를 넣지 마세요.
const DONG = "4183099999";
const pnu = (bon: number, bu = 0, san = "1") => DONG + san + String(bon).padStart(4, "0") + String(bu).padStart(4, "0");
const square = (x: number, y: number, s = 0.0002): Ring => [[127 + x, 37 + y], [127 + x + s, 37 + y], [127 + x + s, 37 + y - s], [127 + x, 37 + y - s], [127 + x, 37 + y]];
const feature = (p: string, jibun: string, ring: Ring) => ({ type: "Feature", properties: { pnu: p, jibun, addr: `경기도 가상군 솔내면 솔내리 ${jibun}` }, geometry: { type: "MultiPolygon", coordinates: [[ring]] } });

test("주소 찾기 결과에서 필지 고유번호", () => {
  const base = { bcode: DONG };
  assert.equal(pnuFromPostcode({ ...base, jibunAddress: "경기 가상군 솔내면 솔내리 120-7" }), pnu(120, 7));
  assert.equal(pnuFromPostcode({ ...base, jibunAddress: "경기 가상군 솔내면 솔내리 산 12-3" }), pnu(12, 3, "2"));
  assert.equal(pnuFromPostcode({ ...base, jibunAddress: "경기 가상군 솔내면 솔내리 120 (솔내마을)" }), pnu(120));
  assert.equal(pnuFromPostcode({ ...base, jibunAddress: "", autoJibunAddress: "경기 가상군 솔내면 솔내리 121-1" }), pnu(121, 1));
  // 지번이 비면 건물관리번호로. 대지·산 표시가 PNU와 하나씩 어긋남
  assert.equal(pnuFromPostcode({ ...base, buildingCode: `${DONG}001200007000001` }), pnu(120, 7));
  assert.equal(pnuFromPostcode({ ...base, buildingCode: `${DONG}100120003000001` }), pnu(12, 3, "2"));
  assert.equal(pnuFromPostcode({ ...base }), null);
  assert.equal(pnuFromPostcode({ jibunAddress: "경기 가상군 솔내면 솔내리 120-7" }), null);
});

test("지번 글자", () => {
  assert.equal(jibunOf(pnu(120, 7)), "120-7");
  assert.equal(jibunOf(pnu(120)), "120");
  assert.equal(jibunOf(pnu(12, 3, "2")), "산 12-3");
});

test("연속지적도 응답 읽기: 지목, 나뉜 땅, 잘못된 줄", () => {
  const list = readParcels([
    feature(pnu(120, 1), "120-1대", square(0, 0)),
    feature(pnu(120, 2), "120-2 도", square(0.0002, 0)),
    feature(pnu(120, 2), "120-2 도", square(0.0004, 0)),
    { properties: { pnu: "짧음" }, geometry: { type: "Polygon", coordinates: [square(0, 0)] } },
    { properties: { pnu: pnu(1) }, geometry: null },
  ]);
  assert.deepEqual(list.map((p) => [p.jibun, p.jimok, p.dong, p.rings.length]), [["120-1", "대", "솔내리", 1], ["120-2", "도", "솔내리", 2]]);
  assert.deepEqual(readParcels(undefined), []);
});

test("미터로 바꾸고, 저장할 때는 왼쪽 위를 0으로", () => {
  const m = toMeters([square(0, 0)], [127, 37]);
  const b = boxOf(m);
  assert.ok(Math.abs(b.w - 17.8) < 0.1 && Math.abs(b.h - 22.2) < 0.1, JSON.stringify(b));
  const packed = packMap([{ name: "1", common: false, rings: toMeters([square(0.001, 0.001)], [127, 37]) }], [127, 37]);
  assert.ok(Math.abs(packed.at.lng - 127.001) < 1e-9 && Math.abs(packed.at.lat - 37.001) < 1e-9);
  assert.deepEqual([packed.w, packed.h], [178, 222]);
  assert.ok(packed.lots[0].rings[0].every((n) => Number.isInteger(n) && n >= 0 && n <= 222));
  assert.deepEqual(unpackRings(packed.lots[0].rings)[0][0], [0, 0]);
});

test("배경 지도 타일은 땅과 같은 자리에 놓인다", () => {
  // 서울시청 근처 z18 타일. 번호는 슬리피 맵 공식으로 따로 계산한 값
  const [lng, lat, z] = [126.978, 37.5665, 18];
  const col = Math.floor(((lng + 180) / 360) * 2 ** z);
  const rad = (lat * Math.PI) / 180;
  const row = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z);
  const tiles = tilesFor({ x: -1500, y: -1500, w: 3000, h: 3000 }, { lng, lat, perMeter: 10 }, z);
  const mine = tiles.find((t) => t.row === row && t.col === col)!;
  assert.ok(mine, "가운데 타일이 있어야 함");
  // 0,0(그 위치)은 그 타일 안에 있고, 타일들은 보이는 네모를 빈틈없이 덮는다
  assert.ok(mine.x <= 0 && mine.x + mine.w > 0 && mine.y <= 0 && mine.y + mine.h > 0);
  assert.ok(Math.min(...tiles.map((t) => t.x)) <= -2400 && Math.max(...tiles.map((t) => t.x + t.w)) >= 2400);
  assert.ok(Math.min(...tiles.map((t) => t.y)) <= -2400 && Math.max(...tiles.map((t) => t.y + t.h)) >= 2400);
  assert.ok(tiles.length <= 49, String(tiles.length));
  // z18 타일 한 변은 이 위도에서 약 121m
  if (mine.z === 18) assert.ok(Math.abs(mine.w / 10 - 121.2) < 0.5 && Math.abs(mine.h / 10 - 121.2) < 0.7, `${mine.w} ${mine.h}`);
  assert.equal(mine.z, 18);
});

test("번지 글자는 ㄴ자 땅에서도 땅 안에 놓인다", () => {
  // 왼쪽 세로 막대 + 아래 가로 막대. 네모의 가운데(5, 5)는 땅 밖
  const ell: Ring = [[0, 0], [2, 0], [2, 8], [10, 8], [10, 10], [0, 10], [0, 0]];
  const { x, y } = labelAt([ell], "7");
  assert.ok((x < 2 && y < 10) || y > 8, `${x},${y}`);
});

test("처음 고르는 땅: 본번이 같고 이어진 땅만", () => {
  const lot = (p: string, x: number) => ({ pnu: p, box: { x, y: 0, w: 20, h: 20 } });
  const lots = [lot(pnu(120, 1), 0), lot(pnu(120, 2), 20), lot(pnu(120, 3), 50), lot(pnu(120, 4), 300), lot(pnu(121, 1), 70)];
  assert.deepEqual(guessComplex(pnu(120, 1), lots).sort(), [pnu(120, 1), pnu(120, 2), pnu(120, 3)]);
  assert.deepEqual(guessComplex(pnu(999), lots), []);
});

test("도로명만 남기기", () => {
  assert.equal(shortRoad(" 경기도 가상군 솔내면 솔내길 6 (솔내리)"), "솔내길 6");
  assert.equal(shortRoad("경기도 가상군 솔내면 큰솔로12번길 7-1"), "큰솔로12번길 7-1");
  assert.equal(shortRoad("경기도 가상군 솔내면 큰솔로 12번길 7"), "큰솔로 12번길 7");
  assert.equal(shortRoad("세종특별자치시 솔내1길 11 (가상동)"), "솔내1길 11");
  assert.equal(shortRoad(""), "");
});

const row = (bun: string, ji: string, purpose: string, road = "", san = "0") => ({ sigunguCd: "41830", bjdongCd: "99999", platGbCd: san, bun, ji, mainPurpsCdNm: purpose, newPlatPlc: road });

test("건축물대장: 창고가 먼저 와도 집을 앞세우고, 블록 번호 줄은 뺀다", () => {
  const m = readBuildings([row("0120", "0001", "창고시설"), row("0120", "0001", "단독주택", "경기도 가상군 솔내면 솔내길 1"), row("0120", "0009", "제1종근린생활시설"), row("0120", "0003", "단독주택", "", "2")]);
  assert.deepEqual(m.get(pnu(120, 1)), { road: "솔내길 1", home: true, purpose: "단독주택" });
  assert.equal(m.get(pnu(120, 9))?.home, false);
  assert.equal(m.size, 2);
});

test("초안: 집, 빈 땅, 길·공용을 나누고 번지 이름을 붙인다", () => {
  const parcels = readParcels([feature(pnu(120, 3), "120-3대", square(0, 0)), feature(pnu(120, 1), "120-1대", square(0, 0)), feature(pnu(120, 2), "120-2도", square(0, 0)), feature(pnu(120, 9), "120-9대", square(0, 0)), feature(pnu(120), "120임", square(0, 0))]);
  const b = readBuildings([row("0120", "0001", "단독주택", "경기도 가상군 솔내면 솔내길 1"), row("0120", "0009", "제1종근린생활시설")]);
  const how = defaultNaming(parcels.map((p) => p.pnu));
  assert.equal(how, "bubun");
  assert.deepEqual(makeDraft(parcels, b, how).map((l) => [l.lotNo, l.kind, l.road, l.note]), [
    ["120", "empty", "", ""],
    ["1", "home", "솔내길 1", ""],
    ["2", "common", "", ""],
    ["3", "empty", "", ""],
    ["9", "common", "", "제1종근린생활시설"],
  ]);
  // 건축물대장을 못 읽어도 초안은 나온다
  assert.deepEqual(makeDraft(parcels, null, "jibun").map((l) => [l.lotNo, l.kind]), [["120", "empty"], ["120-1", "empty"], ["120-2", "common"], ["120-3", "empty"], ["120-9", "empty"]]);
});

test("본번이 섞이면 지번을 그대로 번지로 쓴다", () => {
  assert.equal(defaultNaming([pnu(120, 1), pnu(121, 1)]), "jibun");
  assert.equal(lotName(pnu(12, 3, "2"), "jibun"), "산12-3");
});

test("이미 있는 세대 찾기", () => {
  const units = [{ lotNo: "1", jibun: "120-1" }, { lotNo: "2", jibun: "" }, { lotNo: "3", jibun: "솔내리 120-3번지" }, { lotNo: "4", jibun: "130-4" }];
  assert.equal(matchUnit({ lotNo: "1", jibun: "120-1" }, units), units[0]);
  assert.equal(matchUnit({ lotNo: "2", jibun: "120-2" }, units), units[1]);
  assert.equal(matchUnit({ lotNo: "3", jibun: "120-3" }, units), units[2]);
  assert.equal(matchUnit({ lotNo: "4", jibun: "120-4" }, units), null); // 지번이 다르면 번지가 같아도 다른 집
  assert.equal(matchUnit({ lotNo: "3", jibun: "솔내리 120-3" }, units), units[2]);
  assert.equal(matchUnit({ lotNo: "3", jibun: "가상리 120-3" }, units), null);
});
