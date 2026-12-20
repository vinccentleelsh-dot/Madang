import { test } from "node:test";
import assert from "node:assert/strict";
import { cachedUntilRejected, needsMigration } from "../cachedPromise";

test("실패한 초기화는 기억하지 않고 다음 호출 때 다시 시도", async () => {
  let slot: Promise<number> | undefined;
  let calls = 0;
  const run = () =>
    cachedUntilRejected(
      () => slot,
      (p) => (slot = p),
      async () => {
        calls++;
        if (calls === 1) throw new Error("statement timeout");
        return 42;
      },
    );
  await assert.rejects(run(), /statement timeout/);
  assert.equal(slot, undefined);
  assert.equal(await run(), 42);
  assert.equal(await run(), 42);
  assert.equal(calls, 2);
});

test("동시에 부르면 초기화는 한 번만", async () => {
  let slot: Promise<string> | undefined;
  let calls = 0;
  const run = () => cachedUntilRejected(() => slot, (p) => (slot = p), async () => (calls++, "ok"));
  const [a, b] = await Promise.all([run(), run()]);
  assert.equal(a, "ok");
  assert.equal(b, "ok");
  assert.equal(calls, 1);
});

test("마이그레이션 필요 여부", () => {
  assert.equal(needsMigration(null, 100), true);
  assert.equal(needsMigration(undefined, 100), true);
  assert.equal(needsMigration(NaN, 100), true);
  assert.equal(needsMigration(99, 100), true);
  assert.equal(needsMigration(100, 100), false);
  assert.equal(needsMigration(101, 100), false);
});
