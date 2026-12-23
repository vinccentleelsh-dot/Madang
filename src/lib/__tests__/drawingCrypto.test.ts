import { test } from "node:test";
import assert from "node:assert/strict";
import { changePassphrase, createVault, fromBase64, lockInfo, lockPart, openVault, passphraseProblem, toBase64, unlockInfo, unlockPart } from "../drawingCrypto";
import { LOCK_OVERHEAD, type DrawingInfo } from "../drawings";

const PASS = "마당에 감나무 한 그루";
const info: DrawingInfo = { title: "1층 평면도", kind: "plan", stage: "built", memo: "주방 콘센트는 30cm 왼쪽", fileName: "1층 평면도.pdf" };

test("도면 암호와 복구 코드 어느 쪽으로도 열리고, 틀리면 안 열려요", async () => {
  const { vault, key, recoveryCode } = await createVault(PASS);
  const box = await lockInfo(key, "a", info);
  assert.deepEqual(await unlockInfo((await openVault(vault, PASS))!, "a", box), info);
  assert.deepEqual(await unlockInfo((await openVault(vault, ` ${PASS.normalize("NFD")} `))!, "a", box), info); // 맥에서 친 한글
  assert.equal(await openVault(vault, "마당에 감나무 두 그루"), null);

  assert.match(recoveryCode, /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.equal(await changePassphrase(vault, "recovery", "0000-0000-0000-0000-0000-0000", "새 도면 암호입니다"), null);
  // 소문자로, 0 대신 o, 1 대신 l로 적어도 알아봐요
  const typed = recoveryCode.toLowerCase().replaceAll("0", "o").replaceAll("1", "l").replaceAll("-", " ");
  const r = (await changePassphrase(vault, "recovery", typed, "새 도면 암호입니다"))!;
  const next = { ...vault, byPassphrase: r.byPassphrase };
  assert.deepEqual(await unlockInfo((await openVault(next, "새 도면 암호입니다"))!, "a", box), info);
  assert.equal(await openVault(next, PASS), null);
});

test("서버에 가는 값에는 읽을 수 있는 내용이 없어요", async () => {
  const { vault, key, recoveryCode } = await createVault(PASS);
  const sent = JSON.stringify(vault) + Buffer.from(fromBase64(await lockInfo(key, "a", info))).toString("utf8");
  for (const secret of [PASS, recoveryCode, recoveryCode.replaceAll("-", ""), info.title, info.memo!, info.fileName]) assert.ok(!sent.includes(secret));
  assert.equal(key.extractable, false);
});

test("조각을 고치거나 순서·도면을 바꾸면 안 열려요", async () => {
  const { key } = await createVault(PASS);
  const plain = crypto.getRandomValues(new Uint8Array(5000));
  const box = await lockPart(key, "a", 0, 2, plain.buffer);
  assert.equal(box.length, plain.length + LOCK_OVERHEAD);
  assert.deepEqual(await unlockPart(key, "a", 0, 2, box), plain);
  await assert.rejects(unlockPart(key, "a", 1, 2, box));
  await assert.rejects(unlockPart(key, "a", 0, 1, box));
  await assert.rejects(unlockPart(key, "b", 0, 2, box));
  const bad = box.slice();
  bad[100] ^= 1;
  await assert.rejects(unlockPart(key, "a", 0, 2, bad));
});

test("약한 도면 암호는 막아요", () => {
  assert.equal(passphraseProblem(PASS), null);
  assert.ok(passphraseProblem("짧은암호"));
  assert.ok(passphraseProblem("010-1234-5678"));
  assert.ok(passphraseProblem("aaaaaaaaaaaa"));
});

test("base64 왕복", () => {
  const b = crypto.getRandomValues(new Uint8Array(65_000));
  assert.deepEqual(fromBase64(toBase64(b)), b);
});
