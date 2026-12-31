// 식물별 기록장: 브라우저·서버 양쪽에서 쓰는 순수 함수들
import { CARE_LABEL, SPECIES, type CareKind } from "@/content/plants";

export type LogKind = CareKind | "note";

/** 기록 갈래. 자주 하는 일부터 */
export const LOG_KINDS: { key: LogKind; label: string }[] = [
  ...(["water", "prune", "fertilize", "pest", "winter", "mow", "harvest", "plant"] as const).map((key) => ({ key, label: CARE_LABEL[key] })),
  { key: "note", label: "사진·메모" },
];
export const logLabel = (kind: string) => LOG_KINDS.find((k) => k.key === kind)?.label ?? "기록";
export const isLogKind = (v: string): v is LogKind => LOG_KINDS.some((k) => k.key === v);

/** 달력에 있는 날짜(YYYY-MM-DD)인지 */
export function isDay(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 심은 때를 아는 만큼만 저장: 해만, 해와 달, 날까지. 해가 없거나 앞날이거나 없는 날짜면 null */
export function plantedOn(y: number | null, m: number | null, d: number | null, today: string): string | null {
  if (!y || y < 1900) return null;
  if (m != null && (m < 1 || m > 12)) return null;
  const v = m == null ? `${y}` : d == null ? `${y}-${pad(m)}` : `${y}-${pad(m)}-${pad(d)}`;
  if (v.length === 10 && !isDay(v)) return null;
  return v > today.slice(0, v.length) ? null : v;
}

/** 예: 2021년 4월 · 6년째 */
export function plantedText(v: string, today: string) {
  const [y, m, d] = v.split("-").map(Number);
  const nth = Number(today.slice(0, 4)) - y + 1;
  return `${y}년${m ? ` ${m}월` : ""}${d ? ` ${d}일` : ""} · ${nth}년째`;
}

/** 며칠 전에 했는지. 두 달이 넘으면 날짜로 */
export function sinceText(date: string, today: string) {
  const n = Math.round((Date.parse(today) - Date.parse(date)) / 864e5);
  if (n <= 0) return "오늘";
  if (n === 1) return "어제";
  if (n < 60) return `${n}일 전`;
  const [y, m, d] = date.split("-").map(Number);
  return today.startsWith(`${y}-`) ? `${m}월 ${d}일` : `${y}.${m}.${d}`;
}

/** 갈래마다 마지막으로 한 날 (LOG_KINDS 순서, 사진·메모는 빼고) */
export function lastByKind(logs: { kind: string; date: string }[]) {
  return LOG_KINDS.flatMap(({ key, label }) => {
    if (key === "note") return [];
    const last = logs.reduce<string | null>((a, l) => (l.kind === key && (!a || l.date > a) ? l.date : a), null);
    return last ? [{ key, label, date: last }] : [];
  });
}

/** 해마다 묶기 (최근 것 먼저). logs는 최근 것부터 온 순서를 지킵니다 */
export function logsByYear<T extends { date: string }>(logs: T[]) {
  const map = new Map<string, T[]>();
  for (const l of logs) map.set(l.date.slice(0, 4), [...(map.get(l.date.slice(0, 4)) ?? []), l]);
  return [...map].map(([year, items]) => ({ year, items }));
}

/** 할 일 key가 식물 할 일이면 풀어 줍니다. 만드는 곳은 src/lib/tasks.ts */
export const plantTaskKey = (plantId: string, kind: string, month: string) => `p:${plantId}:${kind}:${month}`;
export function parsePlantTask(key: string) {
  const m = key.match(/^p:([^:]+):([a-z]+):(\d{4}-\d{2})$/);
  return m && isLogKind(m[2]) ? { plantId: m[1], kind: m[2], month: m[3] } : null;
}

/** 이 기록이 그 달의 할 일과 맞으면 할 일 key */
export function taskForLog(p: { id: string; speciesKey: string | null }, kind: string, date: string) {
  const care = SPECIES.find((s) => s.key === p.speciesKey)?.care;
  return care?.some(([m, k]) => k === kind && m === Number(date.slice(5, 7))) ? plantTaskKey(p.id, kind, date.slice(0, 7)) : null;
}

/** 여러 식물 한 번에 적기: 한 줄에 하나, 쉼표로 이름·위치·수량·심은 때(해, 달, 날 중 아는 만큼). 예: 배롱나무, 앞마당, 1주, 2021년 3월 */
const PLANTED = /^(\d{4})(?:\s*년|\s*[-./])?(?:\s*(\d{1,2})(?:\s*월|\s*[-./])?(?:\s*(\d{1,2})\s*일?)?)?\.?$/;
export function parsePlantLines(text: string, today: string) {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const parts = line.split(/[,，\t]/).map((s) => s.trim()).filter(Boolean);
      const i = parts.findIndex((s, n) => n > 0 && PLANTED.test(s));
      const [y, m, d] = i > 0 ? PLANTED.exec(parts[i])!.slice(1).map((v) => (v ? Number(v) : null)) : [null, null, null];
      const planted = plantedOn(y, m, d, today);
      const q = parts.findIndex((s, n) => n > 0 && n !== i && /^\d+(\.\d+)?\s*(주|그루|포기|송이|개|본|구|평|㎡|m2)$/.test(s));
      const rest = parts.filter((_, n) => n !== i && n !== q);
      return { name: (rest[0] ?? "").slice(0, 40), location: rest.slice(1).join(" ").slice(0, 60) || null, quantity: q > 0 ? parts[q].slice(0, 20) : null, plantedOn: planted };
    })
    .filter((p) => p.name)
    .slice(0, 60);
}
