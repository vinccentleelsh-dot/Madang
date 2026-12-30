import { unlockPart } from "@/lib/drawingCrypto";
import { LOCK_OVERHEAD, PART_SIZE, partCount, type LockedDrawing } from "@/lib/drawings";

/** 잠긴 도면을 받아 이 기기에서 풀어요 */
export async function download(key: CryptoKey, d: Pick<LockedDrawing, "id" | "size">, onRatio: (r: number) => void = () => {}) {
  const parts = partCount(d.size);
  const res = await fetch(`/api/drawings/${d.id}`);
  if (!res.ok || !res.body) throw new Error("도면을 받지 못했어요. 잠시 뒤 다시 열어 주세요.");
  const all = new Uint8Array(d.size + parts * LOCK_OVERHEAD);
  let got = 0;
  for (const reader = res.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > all.length) throw new Error("도면 파일이 온전하지 않아요.");
    all.set(value, got);
    got += value.length;
    onRatio(got / all.length);
  }
  if (got !== all.length) throw new Error("도면을 받다가 끊겼어요. 다시 열어 주세요.");
  const step = PART_SIZE + LOCK_OVERHEAD;
  const plain = new Uint8Array(d.size);
  for (let n = 0; n < parts; n++) plain.set(await unlockPart(key, d.id, n, parts, all.subarray(n * step, (n + 1) * step)), n * PART_SIZE);
  return plain;
}
