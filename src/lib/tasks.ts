import "server-only";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "@/lib/auth";
import { SEASON_TASKS, type SeasonTask } from "@/content/season";
import { CARE_LABEL, SPECIES } from "@/content/plants";
import { photoReminder } from "@/lib/gardenPhoto";

export type TaskItem = {
  key: string;
  title: string;
  note: string;
  due: string; // YYYY-MM-DD
  source: "season" | "plant" | "custom" | "photo";
  area: string;
  done: boolean;
  href?: string; // 누르면 바로 갈 곳 (예: 사진 찍기)
};

const pad = (n: number) => String(n).padStart(2, "0");
const ym = (y: number, m: number) => `${y}-${pad(m)}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const prevMonth = (y: number, m: number) => (m === 1 ? [y - 1, 12] : [y, m - 1]) as [number, number];

function applies(t: SeasonTask, home: Home) {
  if (!t.only) return true;
  return Boolean(t.only.houseType?.includes(home.houseType) || t.only.structure?.includes(home.structure));
}

function dueOf(y: number, m: number, when?: "early" | "mid" | "late") {
  const d = when === "early" ? 10 : when === "mid" ? 20 : lastDay(y, m);
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** 해당 월의 할 일 (계절 + 식물 + 직접 추가) */
export async function tasksForMonth(home: Home, year: number, month: number): Promise<TaskItem[]> {
  const db = await getDb();
  const doneRows = await db.select({ k: schema.taskDone.taskKey }).from(schema.taskDone).where(eq(schema.taskDone.homeId, home.id));
  const done = new Set(doneRows.map((r) => r.k));
  const items: TaskItem[] = [];

  for (const t of SEASON_TASKS) {
    if (!t.months.includes(month) || !applies(t, home)) continue;
    let isDone = done.has(`s:${t.key}:${ym(year, month)}`);
    if (!isDone && !t.repeat) {
      // 연속된 달(최대 2달 전)에 이미 했으면 완료로 봄
      let [y, m] = [year, month];
      for (let i = 0; i < 2; i++) {
        [y, m] = prevMonth(y, m);
        if (!t.months.includes(m)) break;
        if (done.has(`s:${t.key}:${ym(y, m)}`)) isDone = true;
      }
    }
    items.push({ key: `s:${t.key}:${ym(year, month)}`, title: t.title, note: t.note, due: dueOf(year, month, t.when), source: "season", area: t.area, done: isDone });
  }

  const plants = await db.select().from(schema.plants).where(eq(schema.plants.homeId, home.id));
  for (const p of plants) {
    const sp = SPECIES.find((s) => s.key === p.speciesKey);
    if (!sp) continue;
    for (const [m, kind, desc] of sp.care) {
      if (m !== month) continue;
      const key = `p:${p.id}:${kind}:${ym(year, month)}`;
      items.push({ key, title: `${p.name} ${CARE_LABEL[kind]}`, note: desc + (p.location ? ` · ${p.location}` : ""), due: dueOf(year, month), source: "plant", area: "garden", done: done.has(key) });
    }
  }

  // 정원 사진 기록: 지난해 이 무렵 찍은 자리를 올해도 찍도록
  const spots = await db.select().from(schema.gardenSpots).where(eq(schema.gardenSpots.homeId, home.id));
  if (spots.length) {
    const shots = await db
      .select({ spotId: schema.gardenPhotos.spotId, takenOn: schema.gardenPhotos.takenOn })
      .from(schema.gardenPhotos)
      .where(eq(schema.gardenPhotos.homeId, home.id));
    for (const s of spots) {
      const r = photoReminder(shots.filter((x) => x.spotId === s.id).map((x) => x.takenOn), year, month);
      if (!r) continue;
      const key = `g:${s.id}:${ym(year, month)}`;
      items.push({
        key,
        title: `${s.name} 올해 사진 찍기`,
        note: "예전 이맘때 찍은 자리예요. 같은 각도로 찍어 비교해 보세요",
        due: dueOf(year, month),
        source: "photo",
        area: "garden",
        done: r.done || done.has(key),
        href: `/my/garden/spots/${s.id}/shoot`,
      });
    }
  }

  const from = `${ym(year, month)}-01`;
  const to = `${ym(year, month)}-${pad(lastDay(year, month))}`;
  const custom = await db
    .select()
    .from(schema.customTasks)
    .where(and(eq(schema.customTasks.homeId, home.id), gte(schema.customTasks.dueDate, from), lte(schema.customTasks.dueDate, to)));
  for (const c of custom) {
    const key = `c:${c.id}`;
    items.push({ key, title: c.title, note: c.note ?? "직접 추가한 할 일", due: c.dueDate, source: "custom", area: "etc", done: done.has(key) });
  }

  return items.sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due));
}

/** 홈에 보일 할 일: 지난 것·이번 주 마감 먼저, 그다음 이번 달 남은 일 */
export function upcoming(items: TaskItem[], today: string) {
  const end = new Date(Date.parse(today) + 7 * 864e5).toISOString().slice(0, 10);
  return items.filter((t) => !t.done).sort((a, b) => Number(a.due > end) - Number(b.due > end) || a.due.localeCompare(b.due));
}
