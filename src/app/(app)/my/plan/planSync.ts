import { lockPlan, unlockPlan } from "@/lib/drawingCrypto";
import { refreshCopy } from "@/lib/houseCopy";
import { MAX_PLAN, readPlan, type HousePlan } from "@/lib/housePlan";

// 그림은 도면 열쇠로 이 기기에서 잠가 보내고, 받아서도 이 기기에서 풀어요.

export async function loadPart(key: CryptoKey, homeId: string, part: string) {
  const res = await fetch(`/api/plan/${part}`);
  if (res.status === 204) return null;
  if (!res.ok) throw new Error("load");
  const box = new Uint8Array(await res.arrayBuffer());
  return { data: await unlockPlan(key, homeId, part, box), rev: Number(res.headers.get("X-Rev")) };
}
export async function loadPlan(key: CryptoKey, homeId: string): Promise<{ plan: HousePlan | null; rev: number }> {
  const got = await loadPart(key, homeId, "plan");
  if (!got) return { plan: null, rev: 0 };
  const plan = readPlan(JSON.parse(new TextDecoder().decode(got.data)));
  if (!plan) throw new Error("shape");
  await refreshCopy({ homeId, plan, rev: got.rev });
  return { plan, rev: got.rev };
}

async function put(key: CryptoKey, homeId: string, part: string, rev: number, data: Uint8Array<ArrayBuffer>) {
  const body = await lockPlan(key, homeId, part, data);
  const res = await fetch(`/api/plan/${part}?rev=${rev}`, { method: "PUT", body, headers: { "Content-Type": "application/octet-stream" } });
  const out = (await res.json().catch(() => null)) as { rev?: number; error?: string } | null;
  return { status: res.status, rev: out?.rev, error: out?.error };
}
export async function saveTrace(key: CryptoKey, homeId: string, floorId: string, jpeg: Uint8Array<ArrayBuffer>) {
  const r = await put(key, homeId, `trace-${floorId}`, 0, jpeg);
  if (r.status !== 200) throw new Error(r.error ?? "도면을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.");
}
export const dropPart = (part: string) => fetch(`/api/plan/${part}`, { method: "DELETE" }).then((r) => r.ok, () => false);

export type SaveState = "saved" | "saving" | "failed" | "conflict" | "too-big";

/** 고칠 때마다 조금 기다렸다 저장해요. 저장하는 사이 또 고치면 끝난 뒤 한 번 더 */
export function createSaver(key: CryptoKey, homeId: string, rev: number, tell: (s: SaveState) => void) {
  let next: HousePlan | null = null, busy = false, stuck = false, tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function run() {
    clearTimeout(timer);
    if (busy || !next || stuck) return;
    const plan = next, text = JSON.stringify(plan);
    if (text.length > MAX_PLAN) return tell("too-big");
    busy = true;
    try {
      const r = await put(key, homeId, "plan", rev, new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>);
      if (r.status === 412) {
        stuck = true;
        tell("conflict");
      } else if (r.status !== 200 || !r.rev) throw new Error("save");
      else {
        rev = r.rev;
        void refreshCopy({ homeId, plan, rev });
        tries = 0;
        if (next === plan) {
          next = null;
          tell("saved");
        }
      }
    } catch {
      tell("failed");
      if (tries++ < 5) timer = setTimeout(run, 3000 * tries);
      return;
    } finally {
      busy = false;
    }
    if (next) void run();
  }
  return {
    save(plan: HousePlan) {
      next = plan;
      if (stuck) return;
      tell("saving");
      clearTimeout(timer);
      timer = setTimeout(run, 900);
    },
    /** 화면을 떠날 때, 다시 해 보기를 눌렀을 때 */
    flush: () => void run(),
    pending: () => next !== null,
    /** 다른 기기에서 고친 것 위에 지금 그림을 덮어써요 */
    async overwrite() {
      const got = await loadPart(key, homeId, "plan").catch(() => undefined);
      if (got === undefined) return tell("failed");
      rev = got?.rev ?? 0;
      stuck = false;
      tell("saving");
      void run();
    },
    stop: () => {
      next = null;
      clearTimeout(timer);
    },
  };
}
export type Saver = ReturnType<typeof createSaver>;
