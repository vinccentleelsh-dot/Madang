/** AI 읽기 종류별로 한 사람이 하루(최근 24시간)에 쓸 수 있는 횟수 */
export const AI_LIMITS = {
  sheet: 60, // 엑셀은 표를 40줄씩 나눠 읽어서 한 번 올릴 때 여러 번 불러요
  register: 10,
} as const;
export type AiKind = keyof typeof AI_LIMITS;

export const DEFAULT_DAILY_CAP = 500;

/**
 * 이번 호출을 해도 되는지. 숫자는 모두 최근 24시간, 이번 호출은 빼고 셉니다.
 * 실패한 호출은 사용자 횟수에서 빼지만 비용은 들 수 있어, 시도 횟수는 두 배까지만 허용합니다.
 */
export function overLimit(kind: AiKind, used: { ok: number; tries: number; everyone: number }, cap = DEFAULT_DAILY_CAP): "user" | "service" | null {
  if (used.ok >= AI_LIMITS[kind] || used.tries >= AI_LIMITS[kind] * 2) return "user";
  return used.everyone >= cap ? "service" : null;
}
