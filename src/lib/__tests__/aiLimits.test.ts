import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_LIMITS, overLimit } from "../aiLimits";

test("AI 하루 횟수: 사용자 한도, 실패 반복, 서비스 전체 한도", () => {
  const max = AI_LIMITS.register;
  assert.equal(overLimit("register", { ok: max - 1, tries: max - 1, everyone: 20 }), null);
  assert.equal(overLimit("register", { ok: max, tries: max, everyone: 20 }), "user");
  assert.equal(overLimit("register", { ok: 0, tries: max, everyone: 20 }), null); // 실패는 횟수에서 빠짐
  assert.equal(overLimit("register", { ok: 0, tries: max * 2, everyone: 20 }), "user");
  assert.equal(overLimit("sheet", { ok: 0, tries: 0, everyone: 5 }, 5), "service");
});
