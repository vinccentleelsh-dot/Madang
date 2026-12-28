import test from "node:test";
import assert from "node:assert/strict";
import { complexLink, isUsable, pickMembership, safeComplexPath } from "../complexChoice";

const m = (id: string, member = "approved", complex = "open") => ({ member: { status: member }, complex: { id, status: complex } });

test("고른 단지, 볼 수 있는 단지, 기다리는 단지 순서로 고른다", () => {
  const rows = [m("wait", "pending"), m("a"), m("b")];
  assert.equal(pickMembership(rows, "b")?.complex.id, "b");
  assert.equal(pickMembership(rows, "wait")?.complex.id, "wait");
  assert.equal(pickMembership(rows, undefined)?.complex.id, "a");
  assert.equal(pickMembership(rows, "나간 단지")?.complex.id, "a");
  assert.equal(pickMembership([m("wait", "pending")], undefined)?.complex.id, "wait");
  assert.equal(pickMembership([], "a"), null);
});

test("운영자가 열기 전이거나 가입 승인 전이면 내용을 볼 수 없다", () => {
  assert.equal(isUsable(m("a")), true);
  assert.equal(isUsable(m("a", "approved", "requested")), false);
  assert.equal(isUsable(m("a", "pending")), false);
  assert.equal(isUsable(null), false);
});

test("단지를 바꾼 뒤에는 단지 화면 안으로만 간다", () => {
  const to = "/complex/notices/1f2e-3d";
  assert.equal(safeComplexPath(to), to);
  assert.equal(new URL(complexLink("c1", to), "https://x.test").searchParams.get("to"), to);
  for (const bad of [undefined, "", "https://evil.test", "//evil.test", "/complex/../my", "/complex//evil.test", "/complexes", "/complex?x=1"]) assert.equal(safeComplexPath(bad), "/complex");
});
