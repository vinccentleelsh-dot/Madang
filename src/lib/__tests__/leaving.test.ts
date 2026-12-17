import { test } from "node:test";
import assert from "node:assert/strict";
import { imagesToKeep, isConfirmed, planComplexExit, type MemberLite } from "../leaving";

const d = (s: string) => new Date(s);
const m = (userId: string, role: string, status = "approved", at = "2026-01-01", resident = true): MemberLite => ({
  userId, role, status, resident, approvedAt: status === "approved" ? d(at) : null, createdAt: d(at),
});

test("단지 회원이 아니면 할 일 없음", () => {
  assert.deepEqual(planComplexExit("me", []), { kind: "none" });
  assert.deepEqual(planComplexExit("me", [m("a", "leader")]), { kind: "none" });
});

test("가입 요청 중이면 요청만 사라짐", () => {
  assert.deepEqual(planComplexExit("me", [m("me", "member", "pending"), m("a", "leader")]), { kind: "none" });
});

test("승인된 회원이 나 혼자면 단지를 정리", () => {
  assert.deepEqual(planComplexExit("me", [m("me", "leader"), m("p", "member", "pending")]), { kind: "deleteComplex" });
});

test("일반 회원·운영진은 그냥 나감", () => {
  assert.deepEqual(planComplexExit("me", [m("me", "member"), m("a", "leader")]), { kind: "none" });
  assert.deepEqual(planComplexExit("me", [m("me", "officer"), m("a", "member")]), { kind: "none" });
});

test("다른 대표가 있으면 넘길 필요 없음", () => {
  assert.deepEqual(planComplexExit("me", [m("me", "leader"), m("a", "leader"), m("b", "officer")]), { kind: "none" });
});

test("유일한 대표면 가장 먼저 승인된 운영진에게", () => {
  const r = planComplexExit("me", [
    m("me", "leader", "approved", "2025-01-01"),
    m("x", "member", "approved", "2025-02-01"),
    m("o2", "officer", "approved", "2025-06-01"),
    m("o1", "officer", "approved", "2025-03-01"),
  ]);
  assert.deepEqual(r, { kind: "handover", successorUserId: "o1" });
});

test("운영진이 없으면 가장 먼저 승인된 입주 세대에게", () => {
  const r = planComplexExit("me", [
    m("me", "leader"),
    m("owner", "member", "approved", "2025-01-01", false),
    m("b", "member", "approved", "2025-05-01"),
    m("a", "member", "approved", "2025-04-01"),
    m("p", "member", "pending", "2024-01-01"),
  ]);
  assert.deepEqual(r, { kind: "handover", successorUserId: "a" });
});

test("미입주 소유자만 남으면 그분에게", () => {
  assert.deepEqual(planComplexExit("me", [m("me", "leader"), m("owner", "member", "approved", "2025-01-01", false)]), {
    kind: "handover",
    successorUserId: "owner",
  });
});

test("단지 자료·영수증에 쓰인 사진만 남김", () => {
  assert.deepEqual(imagesToKeep(["a", "b", "c"], [["b"], null, ["c", "z"]]), ["b", "c"]);
  assert.deepEqual(imagesToKeep([], [["b"]]), []);
});

test("확인 문구", () => {
  assert.equal(isConfirmed("탈퇴"), true);
  assert.equal(isConfirmed(" 탈 퇴 "), true);
  assert.equal(isConfirmed("탈퇴함"), false);
  assert.equal(isConfirmed(undefined), false);
});
