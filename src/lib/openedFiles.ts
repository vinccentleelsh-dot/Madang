/** 푼 도면을 메모리에 얼마나 들고 있을지. 휴대폰에서 탭이 꺼지지 않을 만큼만 */
export const MAX_KEPT = 60 * 1024 * 1024;

/** 한 번 푼 도면을 다시 받지 않게 잠깐 들고 있어요. 넘치면 오래전에 본 것부터 버려요. */
export function openedFiles(max = MAX_KEPT) {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  return {
    get(id: string) {
      const f = files.get(id);
      if (f) {
        files.delete(id);
        files.set(id, f); // 방금 본 것을 맨 뒤로
      }
      return f ?? null;
    },
    keep(id: string, file: Uint8Array<ArrayBuffer>) {
      files.delete(id);
      if (file.length > max) return;
      files.set(id, file);
      let total = 0;
      for (const f of files.values()) total += f.length;
      for (const [old, f] of files) {
        if (total <= max) break;
        files.delete(old);
        total -= f.length;
      }
    },
    clear: () => files.clear(),
  };
}
