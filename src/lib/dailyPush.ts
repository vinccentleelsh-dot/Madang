import "server-only";
import { and, asc, eq, exists, isNull, ne, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "@/lib/auth";
import { sendPush } from "@/lib/push";
import { eveningWeather, monthsToCheck, morningTasks } from "@/lib/pushText";
import { tasksForMonth } from "@/lib/tasks";
import { getWeather, type Weather } from "@/lib/weather";
import { todayKST } from "@/lib/util";

// 날마다 정해진 시각에 보내는 알림. Vercel Cron이 부릅니다 (vercel.json, src/app/api/cron).
// 같은 날 여러 번 불려도 사람마다 한 번만 갑니다.

type Prefs = typeof schema.pushPrefs.$inferSelect;
type Target = { home: Home; prefs: Prefs };
type Result = { people: number; sent: number; failed: number };

/** 알림을 켠 기기가 있는 사람과 그 집. 받을 알림 줄이 없으면 만들어 둡니다. */
async function targets(): Promise<Target[]> {
  const db = await getDb();
  const homes = await db
    .select()
    .from(schema.homes)
    .where(exists(db.select({ id: schema.pushSubscriptions.id }).from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, schema.homes.ownerId))))
    .orderBy(asc(schema.homes.createdAt));
  const byOwner = new Map<string, Home>();
  for (const h of homes) if (!byOwner.has(h.ownerId)) byOwner.set(h.ownerId, h);
  if (!byOwner.size) return [];
  await db.insert(schema.pushPrefs).values([...byOwner.keys()].map((userId) => ({ userId }))).onConflictDoNothing();
  const prefs = await db.select().from(schema.pushPrefs);
  return prefs.flatMap((p) => {
    const home = byOwner.get(p.userId);
    return home ? [{ home, prefs: p }] : [];
  });
}

/** 한 사람에서 오류가 나도 나머지는 보내고, DB를 혼자 다 쓰지 않게 셋씩 처리합니다. */
async function each(list: Target[], work: (t: Target) => Promise<number>): Promise<Result> {
  const r: Result = { people: 0, sent: 0, failed: 0 };
  const queue = [...list];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        try {
          const n = await work(t);
          if (n) r.people++;
          r.sent += n;
        } catch (e) {
          r.failed++;
          console.error("날마다 보내는 알림 오류", e);
        }
      }
    }),
  );
  return r;
}

/** 오늘 몫을 먼저 차지한 쪽만 보냅니다 */
async function claim(userId: string, col: "weatherOn" | "tasksOn", today: string, extra: Partial<Prefs> = {}) {
  const db = await getDb();
  const c = schema.pushPrefs[col];
  const rows = await db
    .update(schema.pushPrefs)
    .set({ [col]: today, ...extra })
    .where(and(eq(schema.pushPrefs.userId, userId), or(isNull(c), ne(c, today))))
    .returning({ id: schema.pushPrefs.userId });
  return rows.length > 0;
}

async function deliver(userId: string, kind: "weather" | "task", m: { title: string; body: string }, href: string) {
  const db = await getDb();
  await db.insert(schema.notifications).values({ userId, kind, title: `${m.title}. ${m.body}`, href });
  return sendPush(userId, kind, { title: m.title, body: m.body, href, tag: kind });
}

/** 저녁: 내일 한파·폭우·강풍 */
export async function sendEveningWeather(today = todayKST()): Promise<Result> {
  const list = (await targets()).filter((t) => t.prefs.weather && t.prefs.weatherOn !== today);
  // 같은 동네(약 1km)는 예보를 한 번만 물어요
  const asked = new Map<string, Promise<Weather | null>>();
  return each(list, async ({ home, prefs }) => {
    const spot = `${home.lat},${home.lng}`;
    if (!asked.has(spot)) asked.set(spot, getWeather(home.lat, home.lng, { fresh: true }));
    const w = await asked.get(spot)!;
    const m = w && eveningWeather(w, { on: prefs.coldOn, level: prefs.coldLevel }, today);
    if (!m) return 0;
    if (!(await claim(prefs.userId, "weatherOn", today, m.coldLevel ? { coldOn: today, coldLevel: m.coldLevel } : {}))) return 0;
    return deliver(prefs.userId, "weather", m, "/home");
  });
}

/** 아침: 기한이 오늘이거나 사흘 남은 할 일 */
export async function sendMorningTasks(today = todayKST()): Promise<Result> {
  const list = (await targets()).filter((t) => t.prefs.tasks && t.prefs.tasksOn !== today);
  return each(list, async ({ home, prefs }) => {
    const items = (await Promise.all(monthsToCheck(today).map(([y, m]) => tasksForMonth(home, y, m)))).flat();
    const m = morningTasks(items, today);
    if (!m || !(await claim(prefs.userId, "tasksOn", today))) return 0;
    return deliver(prefs.userId, "task", m, "/care");
  });
}
