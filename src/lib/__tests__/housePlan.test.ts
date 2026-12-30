import test from "node:test";
import assert from "node:assert/strict";
import { INNER, OUTER, areaOf, cutWalls, deriveWalls, dist, doorSwing, inside, labelAt, place, placesOf, planFromFile, planToFile, readPlan, roofRects, stack, type Room } from "../housePlan";
import { addFloor, addItem, addOpening, addRoom, bendEdge, drawnRect, dropLoose, freeSpot, levelDeg, moveEdge, moveRoom, moveWall, newFloor, newPlan, rect, rectSize, resizeRoom, samplePlan, slideOpening, snapItem, snapRoom, turnRoom, turnTrace, ROOM_PRESETS } from "../housePlanEdit";

const room = (id: string, x: number, y: number, w: number, d: number, more: Partial<Room> = {}): Room => ({ id, name: id, floor: "wood", poly: rect(x, y, w, d), ...more });
const two = () => ({ ...newFloor("1층"), rooms: [room("a", 0, 0, 4000, 3000), room("b", 4000, 0, 3000, 3000)] });

test("붙은 두 방 사이는 안쪽 벽 하나, 둘레는 이어진 바깥벽", () => {
  const { walls } = deriveWalls(two().rooms);
  const inner = walls.filter((w) => !w.outer);
  assert.equal(inner.length, 1);
  assert.equal(inner[0].t, INNER);
  assert.deepEqual([inner[0].a, inner[0].b], [[4000, 0], [4000, 3000]]);
  // 위아래 벽은 두 방을 지나 하나로 이어져요
  assert.equal(walls.filter((w) => w.outer).length, 4);
  assert.ok(walls.some((w) => w.outer && Math.round(dist(w.a, w.b)) === 7000));
  // 안쪽 벽의 끝은 바깥벽 두께의 절반까지 닿아요
  assert.equal(inner[0].pa, OUTER / 2);
});

test("길이가 다른 방이 붙으면 겹치는 곳만 안쪽 벽", () => {
  const { walls } = deriveWalls([room("a", 0, 0, 4000, 3000), room("b", 4000, 1000, 3000, 4000)]);
  const mid = walls.filter((w) => w.a[0] === 4000 && w.b[0] === 4000).map((w) => [w.a[1], w.b[1], Boolean(w.outer)]);
  assert.deepEqual(mid, [[0, 1000, true], [1000, 3000, false], [3000, 5000, true]]);
});

test("마당처럼 바깥 자리는 벽을 만들지 않는다", () => {
  assert.equal(deriveWalls([room("yard", 0, 0, 9000, 9000, { out: true })]).walls.length, 0);
});

test("비스듬한 방도 이웃 방과 벽을 함께 쓴다", () => {
  let f = two();
  f = { ...f, rooms: f.rooms.map((r) => ({ ...r, poly: r.poly.map(([x, y]) => [Math.round(x * 0.8 - y * 0.6), Math.round(x * 0.6 + y * 0.8)] as [number, number]) })) };
  const { walls, joints } = deriveWalls(f.rooms);
  assert.equal(walls.filter((w) => !w.outer).length, 1);
  assert.equal(joints.length, 0);
});

test("문은 가장 가까운 벽에 붙고, 벽을 다 트면 벽이 사라진다", () => {
  let f = two();
  const wall = cutWalls(f).walls.find((w) => !w.outer)!;
  const d = addOpening(f, "door", wall, [4000, 2900]);
  const [hole] = cutWalls(d.floor).walls.find((w) => !w.outer)!.holes;
  assert.deepEqual([hole.s0, hole.s1], [2100, 3000]); // 벽 밖으로 나가지 않게
  assert.deepEqual(slideOpening(d.floor, d.id, [3990, 1000], 200).openings[0].at, [4000, 1000]);
  assert.deepEqual(slideOpening(d.floor, d.id, [2000, 80], 200).openings[0].at, [2000, 0]); // 다른 벽으로
  f = addOpening(f, "gap", wall, [4000, 10]).floor;
  assert.equal(cutWalls(f).walls.find((w) => !w.outer)!.gone, true);
});

test("방을 옮기면 제 벽의 창은 따라가고 함께 쓰는 벽의 문은 남는다", () => {
  let f = two();
  const { walls } = cutWalls(f);
  f = addOpening(f, "win", walls.find((w) => w.a[0] === 7000 && w.b[0] === 7000)!, [7000, 1500]).floor;
  f = addOpening(f, "door", walls.find((w) => !w.outer)!, [4000, 1500]).floor;
  const g = moveRoom(f, "b", 500, 0);
  assert.deepEqual(g.openings.map((o) => o.at), [[7500, 1500], [4000, 1500]]);
  assert.equal(dropLoose({ ...g, rooms: g.rooms.filter((r) => r.id === "b") }).openings.length, 1);
});

test("변 밀기는 그 방만, 벽 밀기는 양쪽 방을 함께 바꾼다", () => {
  const one = moveEdge(two(), "a", 1, [500, 0]);
  assert.deepEqual(one.rooms.map((r) => rectSize(r.poly)!.w), [4500, 3000]);
  const wall = cutWalls(two()).walls.find((w) => !w.outer)!;
  assert.deepEqual(moveWall(two(), wall, [500, 0]).rooms.map((r) => rectSize(r.poly)!.w), [4500, 2500]);
  // 방이 뒤집힐 만큼은 밀리지 않아요
  assert.deepEqual(moveWall(two(), wall, [3500, 0]).rooms, two().rooms);
});

test("ㄱ자로 꺾고, 숫자로 크기를 바꾸고, 돌린다", () => {
  const f = bendEdge(two(), "a", 0);
  assert.equal(f.rooms[0].poly.length, 6);
  assert.equal(areaOf(f.rooms[0].poly), 12 - 2);
  assert.deepEqual(rectSize(resizeRoom(two(), "a", { w: 3500, d: 2500 }).rooms[0].poly), { w: 3500, d: 2500 });
  const t = turnRoom(two(), "b", 30);
  assert.ok(Math.abs(rectSize(t.rooms[1].poly)!.w - 3000) < 3);
  assert.ok(Math.abs(rectSize(resizeRoom(t, "b", { w: 2000 }).rooms[1].poly)!.w - 2000) < 3);
});

test("가까이 끌면 옆방에 붙고, 새 방은 빈자리에 놓인다", () => {
  const f = { ...two(), rooms: [room("a", 0, 0, 4000, 3000), room("b", 4600, 90, 3000, 3000)] };
  assert.deepEqual(snapRoom(f, "b", -500, 0, 150), [-600, -90]);
  assert.deepEqual(drawnRect(f, [90, 3020], [3950, 5004], 150), rect(0, 3000, 4000, 2000));
  let g = newFloor("1층");
  for (let i = 0; i < 6; i++) g = addRoom(g, ROOM_PRESETS[i], freeSpot(g, ROOM_PRESETS[i].w, ROOM_PRESETS[i].d)).floor;
  g.rooms.forEach((r, i) => g.rooms.slice(i + 1).forEach((o) => assert.ok(!inside(labelAt(o.poly), r.poly), `${r.name}·${o.name}`)));
});

test("가구는 벽 면에 붙는다", () => {
  const f = { ...two(), items: [{ id: "i", kind: "cab" as const, at: [2000, 600] as [number, number], w: 1800, d: 600, h: 2200, rot: 0 }] };
  assert.deepEqual(snapItem(f, "i", 0, -200, 150), [0, -175]); // 벽 두께 절반 125 + 깊이 절반 300
});

test("문이 열리는 네 방향이 모두 다르다", () => {
  const seen = [0, 1, 2, 3].map((k) => doorSwing([0, 0], [900, 0], k)).map((d) => `${d.hinge.map(Math.round)}/${d.open.map(Math.round)}`);
  assert.equal(new Set(seen).size, 4);
});

test("층 높이: 1층 바닥이 0이고 위아래로 쌓인다", () => {
  const p = addFloor(addFloor(newPlan(), false).plan, true).plan;
  assert.deepEqual(p.floors.map((f) => f.name), ["지하", "1층", "2층"]);
  assert.deepEqual(stack(p).map((l) => [l.z, l.bottom, l.top]), [[-2700, -3000, -300], [0, -300, 2400], [2700, 2400, 5100]]);
});

test("ㄱ자 집의 지붕은 두 채로 덮는다", () => {
  assert.equal(roofRects(two().rooms).length, 1);
  assert.equal(roofRects([room("a", 0, 0, 9000, 4000), room("b", 0, 4000, 4000, 5000)]).length, 2);
});

test("그림 파일을 저장했다 읽으면 그대로, 밑에 깐 도면은 빠진다", () => {
  const p = samplePlan();
  p.floors[0].trace = { x: 0, y: 0, k: 10, rot: 0, w: 100, h: 100, alpha: 0.5 };
  assert.ok(readPlan(p));
  const back = planFromFile(planToFile(p))!;
  assert.equal(back.floors[0].trace, undefined);
  assert.deepEqual(back.floors[1].rooms, p.floors[1].rooms);
  assert.equal(planFromFile("{}"), null);
  assert.equal(planFromFile("그림"), null);
  assert.equal(readPlan({ ...p, floors: [{ ...p.floors[0], rooms: [{ id: "x", name: "<b>", floor: "lava", poly: [] }] }] }), null);
});

test("보기 집의 문과 창은 모두 벽에 붙어 있다", () => {
  for (const f of samplePlan().floors) assert.equal(cutWalls(f).walls.reduce((n, w) => n + w.holes.length, 0), f.openings.length, f.name);
});

test("방 이름과 같은 공간의 제품을 찾는다", () => {
  const r = room("안방", 0, 0, 1, 1);
  assert.deepEqual(placesOf(r, "2층", ["2층 안방", "안방", "거실"]), ["2층 안방", "안방"]);
  assert.deepEqual(placesOf({ ...r, places: ["거실"] }, "2층", ["안방"]), ["거실"]);
});

test("밑에 깐 도면: 두 점의 길이를 맞추면 첫 점은 제자리, 둘째 점은 그 길이에 와요", () => {
  const t = { x: -1000, y: 500, k: 10, rot: 20, w: 400, h: 300, alpha: 0.6 };
  const on = (tr: typeof t, x: number, y: number) => place([x * tr.k, y * tr.k], [tr.x, tr.y], tr.rot);
  const a = on(t, 30, 40), b = on(t, 230, 40), next = turnTrace(t, a, levelDeg(a, b), 3600 / dist(a, b)) as typeof t;
  const a2 = on(next, 30, 40), b2 = on(next, 230, 40);
  assert.ok(dist(a, a2) < 0.01);
  assert.ok(Math.abs(dist(a2, b2) - 3600) < 0.01);
  assert.ok(Math.abs(a2[1] - b2[1]) < 0.01);
});

test("가구를 벽 가까이에 놓으면 벽 안쪽 면에 등이 붙어요", () => {
  const f = addRoom(newFloor("1층"), ROOM_PRESETS[0], rect(0, 0, 4000, 3000)).floor;
  const { floor, id } = addItem(f, "cab", [2000, 500], 2700), x = floor.items.find((i) => i.id === id)!;
  assert.equal(x.at[1] - x.d / 2, OUTER / 2);
});
