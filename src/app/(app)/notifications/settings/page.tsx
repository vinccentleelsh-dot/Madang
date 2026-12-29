import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { Header } from "@/components/ui";
import { PUSH_TOPICS } from "@/lib/pushText";
import { DevicePush } from "./DevicePush";
import { TopicSwitch } from "./TopicSwitch";

export default async function PushSettingsPage() {
  const user = await requireUser();
  const db = await getDb();
  const [prefs] = await db.select().from(schema.pushPrefs).where(eq(schema.pushPrefs.userId, user.id)).limit(1);
  return (
    <>
      <Header title="알림 설정" back="/notifications" />
      <main className="space-y-8 p-4">
        <DevicePush userId={user.id} />
        <section>
          <h2 className="section-title mb-2">받을 알림</h2>
          <ul className="card divide-y divide-line">
            {PUSH_TOPICS.map((t) => (
              <li key={t.key}>
                <TopicSwitch topic={t.key} label={t.label} hint={t.hint} on={prefs ? prefs[t.key] : true} />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-mute">여기서 고른 것은 알림을 켠 모든 기기에 함께 적용돼요.</p>
        </section>
      </main>
    </>
  );
}
