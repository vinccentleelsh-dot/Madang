import test from "node:test";
import assert from "node:assert/strict";
import { EMPTY_MODEL, SHAPES, alignFile, centerOf, distToRing, editLot, fitHouse, followMap, groundAt, inRing, isWing, lotsOf, outline, ownerOf, sunAt, transform, wrongModelFile, type ComplexModel, type ModelFile, type Point } from "../complexModel";
import { modelFileSchema, modelSchema } from "../complexModelSchema";
import type { ComplexMap } from "../parcels";

// 지어낸 마을. 실제 단지 자료를 넣지 마세요.
// 20m x 20m 땅 여섯 개(두 줄)와 그 사이 길, 관리동
const cell = (x: number, y: number, w = 200, h = 200) => [[x, y, x + w, y, x + w, y + h, x, y + h, x, y]];
const map: ComplexMap = {
  w: 800,
  h: 500,
  at: { lng: 127, lat: 37 },
  lots: [
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ unitId: `u${i}`, name: `7-${i + 1}`, common: false, rings: cell((i % 3) * 200, i < 3 ? 0 : 300) })),
    { unitId: null, name: "", common: true, rings: cell(0, 200, 600, 100) },
    { unitId: null, name: "관리동", common: true, rings: cell(600, 0) },
  ],
};
const units = [0, 1, 2, 3, 4, 5].map((i) => ({ id: `u${i}`, lotNo: `7-${i + 1}`, occupied: i !== 5 }));

test("집 놓기: 어떤 모양이든 땅 안에 들어가고, 좁은 땅에는 놓지 않음", () => {
  const square: Point[] = [[0, 0], [20, 3], [17, 23], [-3, 20]];
  for (const s of SHAPES) {
    const h = fitHouse([square], s.value);
    assert.ok(h, s.label);
    for (const p of h.flatMap(outline)) assert.ok(inRing(square, p) && distToRing(square, p) > 0.8, s.label);
  }
  assert.equal(fitHouse([[[0, 0], [6, 0], [6, 6], [0, 6]]], "one"), null);
});

test("입주한 땅과 관리동에만 저절로 집을 세움", () => {
  const lots = lotsOf(map, units, EMPTY_MODEL);
  assert.deepEqual(lots.map((l) => Boolean(l.house)), [true, true, true, true, true, false, false, true]);
  assert.ok(lots.every((l) => !l.house || l.auto));
  assert.equal(lots[0].m2, 400);
});

test("땅 하나 고치기: 집, 집 없음, 높이, 되돌리기", () => {
  let lots = lotsOf(map, units, EMPTY_MODEL);
  const house = fitHouse(lots[1].rings, "ell")!;
  let m = editLot(EMPTY_MODEL, lots, 1, { house });
  m = editLot(m, lots, 1, { h: 3.5 });
  m = editLot(m, lots, 1, { h: 4 });
  m = editLot(m, lots, 0, { house: null });
  lots = lotsOf(map, units, m);
  assert.deepEqual([lots[1].house, lots[1].auto, lots[1].h, m.levels.length], [house, false, 4, 1]);
  assert.equal(lots[0].house, null);
  assert.equal(ownerOf(lots, house)?.i, 1);
  // 옆 땅으로 넘어간 집은 옆 땅의 집
  assert.equal(ownerOf(lots, transform(house, { dx: 20 }))?.i, 2);
  m = editLot(editLot(m, lots, 1, { house: "auto" }), lots, 0, { house: "auto" });
  assert.deepEqual([m.houses, m.bare], [[], []]);
  assert.ok(modelSchema.safeParse(m).success);
});

test("돌리고 키워도 가운데는 그대로", () => {
  const h = fitHouse(lotsOf(map, units, EMPTY_MODEL)[0].rings, "two")!;
  const four = [1, 2, 3, 4].reduce((x) => transform(x, { turn: 90 }), h);
  h.forEach((p, i) => { const q = four[i]; assert.ok(isWing(p) && isWing(q) && Math.hypot(p.x - q.x, p.y - q.y) < 0.1 && p.a === q.a); });
  const big = transform(h, { scale: 1.2 });
  assert.ok(Math.hypot(centerOf(big)[0] - centerOf(h)[0], centerOf(big)[1] - centerOf(h)[1]) < 0.05);
});

test("땅 높이: 바둑판이 있으면 그 사이 값, 없으면 가까운 땅", () => {
  const terrain = { x: 0, y: 0, step: 10, cols: 2, h: [0, 10, 0, 10] };
  assert.equal(groundAt([], terrain, [5, 5]), 5);
  assert.equal(groundAt([], terrain, [-50, 0]), 0);
  const lots = lotsOf(map, units, { ...EMPTY_MODEL, levels: [[10, 10, 8]] });
  assert.ok(groundAt(lots, undefined, [10, 0.1]) > 7);
  assert.ok(groundAt(lots, undefined, [50, 45]) < 1);
});

test("배치도를 다시 만들어 시작점이 옮겨지면 모형도 따라 옮김", () => {
  const m: ComplexModel = { ...EMPTY_MODEL, at: { lng: 127, lat: 37 }, levels: [[10, 10, 2]] };
  assert.equal(followMap(m, map), m);
  // 시작점이 서쪽으로 가면 같은 곳의 x는 커짐
  const west = followMap(m, { ...map, at: { lng: 126.9999, lat: 37.0001 } });
  assert.ok(Math.abs(west.levels[0][0] - 18.9) < 0.2 && Math.abs(west.levels[0][1] - 21.1) < 0.2, String(west.levels[0]));
  assert.deepEqual(west.at, { lng: 126.9999, lat: 37.0001 });
});

test("모형 파일을 번지로 맞추기: 돌아가고 옮겨진 파일, 번지가 하나 틀린 파일, 다른 단지 파일", () => {
  const t = 0.05;
  const away = ([x, y]: Point): Point => [x * Math.cos(t) - y * Math.sin(t) + 300, x * Math.sin(t) + y * Math.cos(t) - 40];
  const lots = lotsOf(map, units, EMPTY_MODEL);
  const file: ModelFile = { ...EMPTY_MODEL, houses: [[{ k: "g", x: away([30, 10])[0], y: away([30, 10])[1], l: 10, w: 5, a: (t * 180) / Math.PI, f: 2, c: 0 }]], lots: lots.slice(0, 6).map((l) => ({ name: `${l.name}번지`, mid: away(l.mid) })) };
  assert.ok(modelFileSchema.safeParse(file).success);
  const fit = alignFile(file, map, units)!;
  assert.equal(fit.matched, 6);
  const p = fit.model.houses[0][0];
  assert.ok(p.k === "g" && Math.hypot(p.x - 30, p.y - 10) < 0.1 && (p.a < 0.1 || p.a > 359.9));
  assert.ok(lotsOf(map, units, fit.model)[1].house?.length === 1);
  const wrong = { ...file, lots: file.lots.map((l, i) => (i === 5 ? { ...l, mid: away([5, 5]) } : l)) };
  assert.equal(alignFile(wrong, map, units)?.matched, 5);
  assert.equal(alignFile({ ...file, lots: file.lots.map((l) => ({ ...l, name: l.name.replace("7-", "") })) }, map, units)?.matched, 6);
  assert.equal(alignFile({ ...file, lots: file.lots.map((l) => ({ ...l, name: `가${l.name}` })) }, map, units), null);
  assert.equal(alignFile({ ...file, lots: file.lots.map((l) => ({ ...l, mid: [l.mid[0] * 3, l.mid[1] * 3] })) }, map, units), null);
});

test("해: 하지 한낮은 높고 동지는 낮고, 오전에는 동쪽", () => {
  const at = { lng: 127, lat: 37 };
  const deg = (m: number, h: number) => (Math.asin(sunAt(m, 21, h, at).up) * 180) / Math.PI;
  assert.ok(Math.abs(deg(6, 12.55) - 76.4) < 0.5);
  assert.ok(Math.abs(deg(12, 12.5) - 29.6) < 0.5);
  assert.ok(sunAt(3, 21, 9, at).east > 0 && sunAt(3, 21, 16, at).east < 0);
  assert.ok(sunAt(12, 21, 12, at).north < 0 && deg(12, 19) < 0);
});

test("저장 전 검사: 너무 먼 값과 모르는 모양은 거절", () => {
  const wing = { k: "g", x: 5, y: 5, l: 10, w: 5, a: 0, f: 2, c: 0 };
  const ok = (part: object) => modelSchema.safeParse({ ...EMPTY_MODEL, houses: [[part]] }).success;
  assert.ok(ok(wing));
  assert.ok(!ok({ ...wing, x: 99_999 }) && !ok({ ...wing, k: "z" }) && !ok({ ...wing, c: 99 }) && !ok({ ...wing, x: NaN }));
});

test("도면으로 만든 집과 땅: 옮기고 돌려도 높이는 그대로, 파일 맞추기에서도 함께 옮김", () => {
  const box = { c: "#ffffff", p: [2, 0, 2, 8, 0, 2, 8, 5, 8], i: [0, 1, 2] };
  const solid = { k: "m" as const, pts: [[2, 2], [8, 2], [8, 8], [2, 8]] as Point[], f: 2, c: 0, mesh: [box] };
  const [moved] = transform([solid], { dx: 1, turn: 90 });
  assert.ok(moved.k === "m");
  assert.deepEqual(moved.mesh[0].p, [9, 0, 2, 9, 0, 8, 3, 5, 8]);
  const lots = lotsOf(map, units, EMPTY_MODEL);
  const file: ModelFile = { ...EMPTY_MODEL, houses: [[solid]], land: [box], lots: lots.slice(0, 6).map((l) => ({ name: l.name, mid: [l.mid[0] - 20, l.mid[1]] })) };
  assert.ok(modelFileSchema.safeParse(file).success);
  const { model } = alignFile(file, map, units)!;
  assert.deepEqual(model.land?.[0].p, [22, 0, 2, 28, 0, 2, 28, 5, 8]);
  assert.equal(lotsOf(map, units, model)[1].house?.[0].k, "m");
  // 없는 꼭짓점을 가리키면 거절
  assert.ok(!modelFileSchema.safeParse({ ...file, land: [{ ...box, i: [0, 1, 9] }] }).success);
});

test("모형 파일이 아닌 파일은 형식을 알려 줌", () => {
  assert.equal(wrongModelFile({ name: "마을 모형 (1).JSON", size: 10 }), null);
  assert.match(wrongModelFile({ name: "배치도.pdf", size: 9_000_000 })!, /\.json.*\.pdf/);
  assert.match(wrongModelFile({ name: "모형", size: 10 })!, /\.json/);
  assert.match(wrongModelFile({ name: "a.json", size: 9_000_000 })!, /너무 커요/);
});
