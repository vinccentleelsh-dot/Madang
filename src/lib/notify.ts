import "server-only";
import { after } from "next/server";
import { getDb, schema } from "@/db";
import { sendPush } from "@/lib/push";
import { kindInfo } from "@/lib/pushText";

/** 알림 화면에 남기고, 켜 둔 기기로도 보냅니다. 기기로 보내기는 화면 응답을 붙잡지 않게 그 뒤에 합니다. */
export async function notify(userId: string, kind: string, title: string, href?: string) {
  const db = await getDb();
  await db.insert(schema.notifications).values({ userId, kind, title, href });
  pushLater(userId, kind, title, href);
}

/** 알림 화면에는 이미 남긴 것을 기기로만 보냅니다 */
export function pushLater(userId: string, kind: string, text: string, href?: string) {
  after(() => sendPush(userId, kind, { title: kindInfo(kind).title, body: text, href: href ?? "/notifications" }).catch((e) => console.error("알림을 보내지 못했어요", kind, e)));
}
