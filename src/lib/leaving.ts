/** 회원 탈퇴 때 단지를 어떻게 정리할지 정하는 순수 함수들 (DB 없이 테스트) */

export type MemberLite = {
  userId: string;
  role: string; // leader | officer | member
  status: string; // pending | approved
  resident?: boolean;
  approvedAt?: Date | null;
  createdAt?: Date | null;
};

export type ComplexExit =
  | { kind: "none" } // 단지 회원이 아니거나, 남는 사람에게 영향 없음
  | { kind: "deleteComplex" } // 승인된 회원이 나 혼자 → 단지 자체를 정리
  | { kind: "handover"; successorUserId: string }; // 내가 유일한 대표 → 운영진(없으면 가장 먼저 승인된 세대)에게 대표를 넘김

const since = (m: MemberLite) => (m.approvedAt ?? m.createdAt ?? new Date(0)).getTime();

export function planComplexExit(meUserId: string, members: MemberLite[]): ComplexExit {
  const me = members.find((m) => m.userId === meUserId);
  if (!me || me.status !== "approved") return { kind: "none" };
  const others = members.filter((m) => m.userId !== meUserId && m.status === "approved");
  if (others.length === 0) return { kind: "deleteComplex" };
  if (me.role !== "leader") return { kind: "none" };
  if (others.some((m) => m.role === "leader")) return { kind: "none" };
  const byOrder = (a: MemberLite, b: MemberLite) => since(a) - since(b);
  const officers = others.filter((m) => m.role === "officer").sort(byOrder);
  const residents = others.filter((m) => m.resident !== false).sort(byOrder);
  const next = officers[0] ?? residents[0] ?? [...others].sort(byOrder)[0];
  return { kind: "handover", successorUserId: next.userId };
}

/** 단지에 남길 사진: 단지 자료·업체·장비(complex_items)와 장부 영수증(complex_ledger)에 쓰인 내 사진 */
export function imagesToKeep(myImageIds: string[], usedLists: (string[] | null | undefined)[]): string[] {
  const used = new Set(usedLists.flatMap((l) => l ?? []));
  return myImageIds.filter((id) => used.has(id));
}

/** 탈퇴 확인 문구 */
export const CONFIRM_WORD = "탈퇴";
export const isConfirmed = (typed: string | null | undefined) => (typed ?? "").replace(/\s+/g, "") === CONFIRM_WORD;
