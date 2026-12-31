import type { HousePlan } from "./housePlan";

// '암호 없이 보기'를 켠 기기에만 남기는 집 모형. 브라우저 안(IndexedDB)에만 두고 서버로는 보내지 않아요.
// 도면 열쇠가 아니라 다 푼 모형만 남겨서, 도면은 이 기기에서도 암호로만 열려요.

export type HouseCopy = { homeId: string; plan: HousePlan; rev: number };
const STORE = "house";

function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    try {
      const open = indexedDB.open("madang", 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "homeId" });
      open.onerror = () => done(null);
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction(STORE, mode), req = act(tx.objectStore(STORE));
        const end = (v: T | null) => {
          db.close();
          done(v);
        };
        tx.oncomplete = () => end(req.result ?? null);
        tx.onerror = tx.onabort = () => end(null);
      };
    } catch {
      done(null); // 저장을 막아 둔 브라우저: 암호를 넣고 보면 돼요
    }
  });
}

export const readCopy = (homeId: string) => run<HouseCopy | undefined>("readonly", (s) => s.get(homeId)).then((c) => c ?? null);
/** 남겼으면 true */
export const saveCopy = async (c: HouseCopy) => (await run("readwrite", (s) => s.put(c))) !== null;
export const dropCopies = () => run("readwrite", (s) => s.clear());
/** 이 기기에 남긴 것이 있을 때만 새 그림으로 바꿔요 */
export async function refreshCopy(c: HouseCopy) {
  if (await readCopy(c.homeId)) await saveCopy(c);
}
