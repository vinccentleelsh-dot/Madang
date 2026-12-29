// 브라우저에서 이 기기의 알림을 켜고 끄는 일
import { pushPublicKey, removePushDevice, savePushDevice } from "@/app/(app)/notifications/actions";
import { pushSupport } from "@/lib/pushText";

/** 이 기기에서 알림을 켠 사람. 다른 사람이 로그인하면 앞사람의 알림을 끄는 데 씁니다 */
const OWNER = "madang-push";

const store = {
  get: () => {
    try {
      return localStorage.getItem(OWNER);
    } catch {
      return null;
    }
  },
  set: (v: string | null) => {
    try {
      if (v) localStorage.setItem(OWNER, v);
      else localStorage.removeItem(OWNER);
    } catch {
      // 저장을 막아 둔 브라우저: 다음에 열 때 다시 켜면 돼요
    }
  },
};

export const detectSupport = () =>
  pushSupport({
    ua: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    standalone: matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true,
    hasPush: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
  });

const bytes = (b64url: string) => Uint8Array.from(atob(b64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

async function subscribe(): Promise<PushSubscription> {
  const [key] = await Promise.all([pushPublicKey(), navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })]);
  const reg = await navigator.serviceWorker.ready;
  const want = bytes(key);
  const now = await reg.pushManager.getSubscription();
  if (now && sameKey(now.options.applicationServerKey, want)) return now;
  await now?.unsubscribe();
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
}

export const currentSubscription = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;

/** 켜기. 허락 창은 단추를 누른 바로 그때 띄워야 해서 가장 먼저 묻습니다. */
export async function turnOn(userId: string): Promise<"on" | "denied" | "dismissed" | "failed"> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "dismissed";
  const sub = await subscribe();
  if (!(await savePushDevice(sub.toJSON()))) {
    await sub.unsubscribe();
    return "failed";
  }
  store.set(userId);
  return "on";
}

export async function turnOff() {
  const sub = await currentSubscription();
  store.set(null);
  if (!sub) return;
  await removePushDevice(sub.endpoint);
  await sub.unsubscribe();
}

/**
 * 켜 둔 기기인지 확인하고, 켜 뒀으면 서버에 다시 알립니다 (다시 로그인했거나 받는 주소가 바뀌었을 때를 위해).
 * 앞사람이 켜 둔 기기면 끕니다. 지금 켜져 있으면 true
 */
export async function resume(userId: string): Promise<boolean> {
  const owner = store.get();
  if (!owner || detectSupport() !== "ok") return false;
  if (owner !== userId) {
    store.set(null);
    await (await currentSubscription())?.unsubscribe();
    return false;
  }
  if (Notification.permission !== "granted") return false;
  return savePushDevice((await subscribe()).toJSON());
}

export const isOwner = (userId: string) => store.get() === userId;
