/** 단지를 여러 개 쓸 때 지금 보는 단지를 고르는 순수 함수들 (DB 없이 테스트, 브라우저와 함께 씀) */

/** 지금 보는 단지 id를 담는 쿠키. 화면 고르기용일 뿐이고, 볼 권한은 서버가 회원 정보로 다시 확인합니다. */
export const COMPLEX_COOKIE = "madang_complex";
export const COMPLEX_COOKIE_AGE = 60 * 60 * 24 * 365;

/** 한 사람이 들어갈 수 있는 단지 수와, 한꺼번에 기다릴 수 있는 새 단지 신청 수 */
export const MAX_COMPLEXES = 10;
export const MAX_REQUESTS = 3;

type Lite = { member: { status: string }; complex: { id: string; status: string } };

/** 운영자가 연 단지에 승인까지 받은 상태. 이때만 단지 내용을 볼 수 있습니다. */
export const isUsable = (m: Lite | null | undefined): boolean => Boolean(m && m.member.status === "approved" && m.complex.status === "open");

/** 고른 단지 → 볼 수 있는 첫 단지 → 기다리는 중인 첫 단지 순서로 고릅니다. */
export function pickMembership<T extends Lite>(rows: T[], chosenId: string | undefined): T | null {
  return rows.find((r) => r.complex.id === chosenId) ?? rows.find(isUsable) ?? rows[0] ?? null;
}

/** 알림에서 단지를 바꾼 뒤 갈 곳. 단지 화면 안의 주소만 받습니다. */
export const safeComplexPath = (to: string | undefined): string => (to && /^\/complex(\/[A-Za-z0-9-]+)*$/.test(to) ? to : "/complex");

/** 그 단지로 바꾼 뒤 여는 주소 (알림용) */
export const complexLink = (complexId: string, to: string) => `/complex/go?${new URLSearchParams({ c: complexId, to })}`;
