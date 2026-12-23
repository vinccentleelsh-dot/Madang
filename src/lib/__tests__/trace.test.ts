import { test } from "node:test";
import assert from "node:assert/strict";
import { TimeoutError, recorder, withTimeout } from "../trace";

test("제한 시간을 넘기면 TimeoutError", async () => {
  const never = new Promise<number>(() => {});
  await assert.rejects(withTimeout(never, 20, "단지 화면"), (e: Error) => e instanceof TimeoutError && /단지 화면/.test(e.message));
  assert.equal(await withTimeout(Promise.resolve(3), 1000, "x"), 3);
});

test("recorder는 단계 시간·행 수·오류를 남김", async () => {
  const { steps, trace } = recorder(30);
  assert.deepEqual(await trace("rows", Promise.resolve([1, 2])), [1, 2]);
  await assert.rejects(trace("stuck", new Promise(() => {})));
  await assert.rejects(trace("bad", Promise.reject(Object.assign(new Error("x"), { code: "42703" }))));
  assert.deepEqual(steps.map((s) => [s.name, s.rows, s.error]), [["rows", 2, undefined], ["stuck", undefined, "TimeoutError"], ["bad", undefined, "42703"]]);
});
