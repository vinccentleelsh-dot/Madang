// AI 연결 도구가 쓰는 순수 함수들 (DB 없이 테스트)

/** 낱말이 모두 들어 있는지. 낱말마다 다른 칸에 있어도 됩니다. */
export function filterText(query: string | undefined, ...cols: (string | null | undefined)[]): boolean {
  const all = cols.filter(Boolean).join("\n").toLowerCase();
  return (query ?? "").toLowerCase().split(/\s+/).filter(Boolean).every((w) => all.includes(w));
}

/** 할 일 key 끝에 붙은 달 (예: s:hose:2026-12) */
export function monthOfKey(key: string): [number, number] | null {
  const m = /^[spg]:.+:(20\d{2})-(0[1-9]|1[0-2])$/.exec(key);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
