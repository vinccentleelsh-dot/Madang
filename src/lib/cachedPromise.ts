/**
 * 성공한 결과만 기억하는 지연 초기화.
 * 실패한 Promise를 그대로 기억하면 그 서버 인스턴스가 살아 있는 동안
 * 모든 요청이 같은 오류로 바로 실패하므로, 실패하면 비워 두고 다음 호출 때 다시 시도합니다.
 */
export function cachedUntilRejected<T>(
  get: () => Promise<T> | undefined,
  set: (p: Promise<T> | undefined) => void,
  make: () => Promise<T>,
): Promise<T> {
  const existing = get();
  if (existing) return existing;
  const p = make().catch((e) => {
    if (get() === p) set(undefined);
    throw e;
  });
  set(p);
  return p;
}

/** DB에 기록된 마지막 마이그레이션 시각이 저장소의 마지막 마이그레이션보다 앞서면 true. */
export function needsMigration(lastAppliedMillis: number | null | undefined, latestJournalMillis: number): boolean {
  if (lastAppliedMillis == null || !Number.isFinite(lastAppliedMillis)) return true;
  return lastAppliedMillis < latestJournalMillis;
}
