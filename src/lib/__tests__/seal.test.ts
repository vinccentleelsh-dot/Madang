import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { currentKid, emailKey, emailKeys, isSealed, isSealedBytes, keyCheck, seal, sealBytes, sealOn, tokenHash, unseal, unsealBytes } from "../seal";

const A = "a".repeat(43);
const B = "b".repeat(43);
beforeEach(() => void (process.env.DATA_KEY = A));

test("잠그면 읽을 수 없고, 같은 열쇠로 원래 값이 나온다", () => {
  for (const s of ["", "세종시 어딘가길 12", "1234000", "{\"a\":1}"]) {
    const box = seal(s);
    assert.ok(isSealed(box));
    if (s) assert.ok(!box.includes(s));
    assert.equal(unseal(box), s);
  }
  assert.notEqual(seal("같은 값"), seal("같은 값"));
});

test("사진도 잠그고 연다", () => {
  const img = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
  const box = sealBytes(img);
  assert.ok(isSealedBytes(box) && !box.includes(img));
  assert.deepEqual(unsealBytes(box), img);
  assert.deepEqual(unsealBytes(img), img);
});

test("열쇠가 없으면 평문으로 저장하고, 예전 평문은 그대로 읽는다", () => {
  assert.equal(unseal("예전 메모"), "예전 메모");
  process.env.DATA_KEY = "";
  assert.equal(sealOn(), false);
  assert.equal(currentKid(), null);
  assert.equal(seal("메모"), "메모");
  assert.equal(emailKey("a@b.kr"), null);
});

test("열쇠가 없거나 다르거나 값이 바뀌면 잠긴 글자를 내보내지 않고 오류를 낸다", () => {
  const box = seal("비밀");
  process.env.DATA_KEY = B;
  assert.throws(() => unseal(box), /열쇠가 없어요/);
  process.env.DATA_KEY = "";
  assert.throws(() => unseal(box), /열쇠가 없어요/);
  process.env.DATA_KEY = A;
  assert.throws(() => unseal(box.slice(0, 25) + (box[25] === "A" ? "B" : "A") + box.slice(26)));
  process.env.DATA_KEY = "짧은열쇠";
  assert.throws(() => seal("x"), /짧아요/);
});

test("새 열쇠로 바꿔도 옛 열쇠를 함께 두면 예전 값이 열리고 이메일도 찾는다", () => {
  const box = seal("옛 값");
  const idx = emailKey("a@b.kr")!;
  process.env.DATA_KEY = `${B},${A}`;
  assert.equal(unseal(box), "옛 값");
  assert.ok(seal("새 값").startsWith(`enc1.${keyCheck(B)}.`));
  assert.ok(emailKeys("a@b.kr").includes(idx));
});

test("링크 해시로는 링크를 알 수 없다", () => {
  assert.notEqual(tokenHash(tokenHash("t")), tokenHash("t"));
});
