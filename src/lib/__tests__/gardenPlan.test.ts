import assert from "node:assert/strict";
import { test } from "node:test";
import { layoutGarden, linePlant, lookOf, movePlant, moveZone, moveZoneCorner, resetPlant, sizePlant, spotsOf, type GardenPlant } from "../gardenPlan";
import { bounds, inside, planFromFile, planToFile, readPlan, type HousePlan, type Pt, type Room } from "../housePlan";

const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const room = (id: string, name: string, poly: Pt[], o: Partial<Room> = {}): Room => ({ id, name, floor: "wood", poly, ...o });
/** 지어낸 집: 20m × 16m 땅 위쪽에 10m × 7m 이층집, 2층에 옥상 */
const plan: HousePlan = {
  v: 1,
  roof: "flat",
  floors: [
    { id: "f1", name: "1층", h: 2700, slab: 300, openings: [], items: [], rooms: [room("y", "마당", box(0, 0, 20000, 16000), { out: true, floor: "grass" }), room("a", "거실", box(5000, 1000, 15000, 8000))] },
    { id: "f2", name: "2층", h: 2700, slab: 300, openings: [], items: [], rooms: [room("b", "안방", box(5000, 1000, 11000, 8000)), room("r", "옥상", box(11000, 1000, 15000, 8000), { out: true, floor: "deck" })] },
  ],
};
const p = (name: string, location: string | null = null, quantity: string | null = null): GardenPlant => ({ id: name, name, speciesKey: null, location, quantity });
const list = [p("덩굴장미", "앞마당", "7주"), p("라일락 흰색", "옆마당", "1주"), p("회양목", "울타리", "15주"), p("체리나무", "옥상", "4그루"), p("잔디", "앞마당")];
const find = (l: ReturnType<typeof layoutGarden>, name: string) => l.placed.find((x) => x.plant.name === name)!;

test("이름으로 식물의 생김새를 알아보고, 잔디는 세우지 않아요", () => {
  assert.equal(lookOf(p("덩굴장미"))?.form, "stems");
  assert.equal(lookOf(p("목수국"))?.bloom, "#fbf6e6");
  assert.equal(lookOf(p("라일락 흰색"))?.bloom, "#fdfaf4");
  assert.equal(lookOf(p("처음 보는 나무"))?.form, "tree");
  assert.equal(lookOf(p("잔디")), null);
  assert.equal(lookOf(p("블루베리"))?.bloom, "#5468b0", "'블루'를 색으로 읽지 않아요");
});

test("수량만큼 점을 놓아요", () => {
  const tree = lookOf(p("단풍나무"))!, tulip = lookOf(p("튤립"))!;
  assert.deepEqual([spotsOf("10주", tree), spotsOf(null, tree), spotsOf("1,000주", tree), spotsOf("30㎡", tree)], [10, 1, 40, 1]);
  assert.deepEqual([spotsOf("30구", tulip), spotsOf(null, tulip)], [3, 3]);
});

test("위치마다 자리를 잡고, 집과 겹치지 않게 심어요", () => {
  const l = layoutGarden(plan, list);
  assert.deepEqual(l.zones.map((z) => z.name), ["앞마당", "옆마당", "울타리", "옥상"]);
  assert.deepEqual(l.placed.map((x) => x.spots.length).sort((a, b) => a - b), [1, 4, 7, 15]);
  for (const x of l.placed.filter((x) => !x.zone.floor)) for (const s of x.spots) {
    assert.ok(!inside(s.at, box(5000, 1000, 15000, 8000)), `${x.plant.name} ${s.at}`);
    assert.ok(inside(s.at, box(0, 0, 20000, 16000)));
    assert.equal(s.pot, false);
  }
  // 넓은 아래쪽이 앞마당
  assert.ok(bounds(find(l, "덩굴장미").zone.poly).y0 >= 8000);
  const roof = find(l, "체리나무");
  assert.equal(roof.zone.floor, "f2");
  assert.ok(roof.spots.every((s) => s.z === 3000 && s.pot && inside(s.at, box(11000, 1000, 15000, 8000))));
  assert.deepEqual(layoutGarden(plan, list), l, "다시 셈해도 같은 자리");
});

test("빈 그림이나 위치를 안 적은 식물도 놓을 데가 있어요", () => {
  const empty: HousePlan = { v: 1, roof: "flat", floors: [{ id: "f", name: "1층", h: 2700, slab: 300, openings: [], items: [], rooms: [] }] };
  assert.equal(layoutGarden(empty, [p("감나무"), p("장미", "뒷마당", "3주")]).placed.reduce((n, x) => n + x.spots.length, 0), 4);
  const tight = { ...plan, floors: [{ ...plan.floors[0], rooms: [room("y", "마당", box(4900, 900, 15100, 8100), { out: true, floor: "grass" }), plan.floors[0].rooms[1]] }] };
  assert.equal(find(layoutGarden(tight, list), "회양목").spots.length, 15);
});

test("하나를 옮기면 나머지는 그대로 있고, 저장했다 읽어도 같아요", () => {
  const l = layoutGarden(plan, list), rose = find(l, "덩굴장미");
  const next = movePlant(plan, l, rose, 2, 300, -200), after = layoutGarden(next, list);
  assert.deepEqual(find(after, "덩굴장미").spots.map((s) => s.at), rose.spots.map((s, i) => (i === 2 ? [s.at[0] + 300, s.at[1] - 200] : s.at)));
  assert.deepEqual(find(after, "회양목").spots, find(l, "회양목").spots);
  assert.deepEqual(readPlan(JSON.parse(JSON.stringify(next))), next);
  assert.deepEqual(planFromFile(planToFile(next))?.garden, next.garden);
  // 수량이 늘면 옮겨 둔 것은 두고 더 심어요
  const more = layoutGarden(next, [{ ...list[0], quantity: "9주" }, ...list.slice(1)]);
  assert.equal(find(more, "덩굴장미").spots.length, 9);
  assert.deepEqual(find(more, "덩굴장미").spots.slice(0, 7).map((s) => s.at), find(after, "덩굴장미").spots.map((s) => s.at));
  // 기록장에서 위치를 바꾸면 그 자리에 새로
  assert.equal(find(layoutGarden(next, [{ ...list[0], location: "옆마당" }, ...list.slice(1)]), "덩굴장미").moved, false);
  assert.deepEqual(find(layoutGarden(resetPlant(next, after, find(after, "덩굴장미")), list), "덩굴장미").spots, rose.spots);
});

test("줄을 그어 심기, 크기 바꾸기", () => {
  const l = layoutGarden(plan, list), a = layoutGarden(linePlant(plan, l, find(l, "체리나무"), [12000, 2000], [12000, 5000]), list);
  assert.deepEqual(find(a, "체리나무").spots.map((s) => s.at), [[12000, 2000], [12000, 3000], [12000, 4000], [12000, 5000]]);
  const big = find(layoutGarden(sizePlant(plan, l, find(l, "라일락 흰색"), 1.4), list), "라일락 흰색");
  assert.deepEqual([big.s, big.moved], [1.4, false]);
});

test("자리를 옮기면 옮겨 둔 식물도 따라가고, 모서리를 끌면 모양이 바뀌어요", () => {
  const l = layoutGarden(plan, list), one = movePlant(plan, l, find(l, "라일락 흰색"), "all", 100, 0), l1 = layoutGarden(one, list), tree = find(l1, "라일락 흰색");
  const l2 = layoutGarden(moveZone(one, l1, tree.zone, 500, 700), list);
  assert.deepEqual(find(l2, "라일락 흰색").spots[0].at, [tree.spots[0].at[0] + 500, tree.spots[0].at[1] + 700]);
  assert.deepEqual(find(l2, "회양목").spots, find(l, "회양목").spots);
  const cut = moveZoneCorner(one, l1, tree.zone, 0, [1, 2]);
  assert.deepEqual(cut.garden?.zones.find((z) => z.name === "옆마당")?.poly[0], [1, 2]);
});
