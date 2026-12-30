import { test } from "node:test";
import assert from "node:assert/strict";
import { openedFiles } from "../openedFiles";

const file = (n: number) => new Uint8Array(n);

test("연 도면을 들고 있다가, 넘치면 오래전에 본 것부터 버려요", () => {
  const kept = openedFiles(10);
  const a = file(4);
  kept.keep("a", a);
  kept.keep("b", file(4));
  assert.equal(kept.get("a"), a); // a를 다시 봐서 b가 더 오래됨
  kept.keep("c", file(4));
  assert.equal(kept.get("b"), null);
  assert.equal(kept.get("a"), a);
  assert.equal(kept.get("c")?.length, 4);
});

test("너무 큰 도면은 안 들고 있고, 잠그면 모두 버려요", () => {
  const kept = openedFiles(10);
  kept.keep("a", file(4));
  kept.keep("big", file(11));
  assert.equal(kept.get("big"), null);
  assert.equal(kept.get("a")?.length, 4);
  kept.clear();
  assert.equal(kept.get("a"), null);
});
