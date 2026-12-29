"use server";

import { getDb, schema } from "@/db";
import { getSessionId, requireUser } from "@/lib/auth";
import { removeDevice, saveDevice, sendTest, vapidPublicKey } from "@/lib/push";
import { isPushEndpoint, isPushKeys, isTopic } from "@/lib/pushText";

export async function pushPublicKey() {
  await requireUser();
  return vapidPublicKey();
}

/** 이 기기로 받기. 켤 때와, 켜 둔 기기로 다시 들어왔을 때 부릅니다. */
export async function savePushDevice(sub: { endpoint?: unknown; keys?: unknown }): Promise<boolean> {
  const user = await requireUser();
  const session = await getSessionId();
  if (!session || !isPushEndpoint(sub?.endpoint) || !isPushKeys(sub.keys)) return false;
  const { p256dh, auth } = sub.keys;
  await saveDevice(user.id, session, sub.endpoint, { p256dh, auth });
  return true;
}

export async function removePushDevice(endpoint: string) {
  const user = await requireUser();
  if (typeof endpoint === "string") await removeDevice(user.id, endpoint);
}

export async function sendTestPush(endpoint: string): Promise<boolean> {
  const user = await requireUser();
  if (typeof endpoint !== "string") return false;
  return sendTest(user.id, endpoint, { title: "알림이 잘 와요", body: "한파와 할 일, 단지 소식을 이렇게 알려 드릴게요.", href: "/notifications/settings", tag: "test" });
}

export async function setPushTopic(topic: string, on: boolean) {
  const user = await requireUser();
  if (!isTopic(topic) || typeof on !== "boolean") return;
  const db = await getDb();
  await db
    .insert(schema.pushPrefs)
    .values({ userId: user.id, [topic]: on })
    .onConflictDoUpdate({ target: schema.pushPrefs.userId, set: { [topic]: on } });
}
