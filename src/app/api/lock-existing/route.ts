import { sealOn } from "@/lib/seal";
import { lockExisting } from "@/lib/lockExisting";

export const maxDuration = 60;

/**
 * 열쇠를 등록하기 전에 저장된 기록을 잠급니다.
 * 열쇠를 잃으면 되돌릴 수 없으므로, 운영자가 열쇠를 따로 보관했다는 뜻으로 DATA_KEY_SAVED=yes를 넣어야만 움직입니다.
 * 내용은 돌려주지 않고 남은 수만 알려 줍니다. 0이 될 때까지 다시 부르면 됩니다.
 */
export async function POST() {
  if (process.env.DATA_KEY_SAVED?.trim() !== "yes" || !sealOn()) return Response.json({ error: "not ready" }, { status: 409 });
  try {
    return Response.json({ remaining: await lockExisting() });
  } catch (e) {
    console.error("[lock]", e instanceof Error ? e.message : e);
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
