// 건축물대장: 화면·서버 양쪽에서 쓰는 항목 정의와 값 다듬기 (순수 함수)
// 소유자·건축주처럼 사람에 관한 칸은 여기 없습니다. 읽지도 저장하지도 않습니다.
import type { STRUCTURES } from "./constants";
import { todayKST } from "./util";

export const REGISTER_FIELDS = [
  { key: "approvalDate", label: "사용승인일", kind: "date" },
  { key: "totalArea", label: "연면적", kind: "number", unit: "㎡" },
  { key: "mainStructure", label: "주구조", kind: "text" },
  { key: "roof", label: "지붕", kind: "text" },
  { key: "floorsUp", label: "지상 층수", kind: "int", unit: "층" },
  { key: "floorsDown", label: "지하 층수", kind: "int", unit: "층" },
  { key: "siteArea", label: "대지면적", kind: "number", unit: "㎡" },
  { key: "buildingArea", label: "건축면적", kind: "number", unit: "㎡" },
  { key: "coverage", label: "건폐율", kind: "number", unit: "%" },
  { key: "floorAreaRatio", label: "용적률", kind: "number", unit: "%" },
  { key: "height", label: "높이", kind: "number", unit: "m" },
  { key: "mainUse", label: "주용도", kind: "text" },
  { key: "zoning", label: "용도지역", kind: "text" },
  { key: "septic", label: "오수정화시설", kind: "text" },
  { key: "parking", label: "주차", kind: "int", unit: "대" },
  { key: "permitDate", label: "허가일", kind: "date" },
  { key: "startDate", label: "착공일", kind: "date" },
] as const;

export type RegisterKey = (typeof REGISTER_FIELDS)[number]["key"];
export type RegisterFloor = { building: string; floor: string; structure: string; use: string; area: string };
export type RegisterChange = { date: string; text: string };
/** AI가 읽은 값이자 화면에서 고치는 값. 못 읽은 칸은 빈 글자입니다. */
export type RegisterDraft = Record<RegisterKey, string> & { floors: RegisterFloor[]; changes: RegisterChange[] };
/** 저장하는 값 (homes.building). 빈 칸은 넣지 않습니다. */
export type Building = Partial<Record<RegisterKey, string>> & { floors?: RegisterFloor[] };

export const MAX_FLOORS = 40;
export const MAX_CHANGES = 30;

/** 사람·권리에 관한 변동은 집 기록이 아니므로 뺍니다 */
const PERSONAL = /소유(권|자)|명의|성명|주민|등기|압류|저당|상속|증여|매매|\d{6}\s*-\s*[\d*]/;

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const blank = (s: string) => /^[-–—.\s해당없음]*$/.test(s);

/** "1,024.50㎡", "지상 2층" → "1024.5", "2". 숫자가 없으면 빈 글자 */
export function numberText(s: string): string {
  const m = s.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/);
  if (!m) return "";
  const n = Number(m[0]);
  return Number.isFinite(n) && n < 1e7 ? String(n) : "";
}

/** "2019.5.14.", "2019년 5월 14일" → "2019-05-14". 달력에 없는 날이면 빈 글자 */
export function dateText(s: string): string {
  const m = s.match(/((?:19|20)\d{2})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})(?!\d)/) ?? s.match(/^\s*((?:19|20)\d{2})(\d{2})(\d{2})\s*$/);
  if (!m) return "";
  const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : "";
}

/** 밖에서 온 값(AI 답, 화면에서 보낸 값)을 정해진 모양으로 맞춥니다 */
export function tidyDraft(raw: unknown): RegisterDraft {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
  const out = {} as RegisterDraft;
  for (const f of REGISTER_FIELDS) {
    const s = clean(o[f.key], 80);
    if (f.kind === "date") out[f.key] = dateText(s);
    else if (f.kind === "number") out[f.key] = numberText(s);
    else if (f.kind === "int") out[f.key] = numberText(s).split(".")[0];
    else out[f.key] = blank(s) ? "" : s;
  }
  out.floors = list(o.floors)
    .map((x) => ({ building: clean(x.building, 20), floor: clean(x.floor, 20), structure: clean(x.structure, 40), use: clean(x.use, 60), area: numberText(clean(x.area, 20)) }))
    .filter((x) => x.floor && (x.use || x.area))
    .slice(0, MAX_FLOORS);
  const today = todayKST();
  out.changes = list(o.changes)
    .map((x) => ({ date: dateText(clean(x.date, 40)), text: clean(x.text, 200) }))
    .filter((x) => x.date && x.date <= today && x.text && !PERSONAL.test(x.text))
    .slice(0, MAX_CHANGES);
  return out;
}

export function draftOf(b: Building | null | undefined): RegisterDraft {
  return tidyDraft({ ...b, changes: [] });
}

export function buildingOf(d: RegisterDraft): Building {
  const b: Building = {};
  for (const f of REGISTER_FIELDS) if (d[f.key]) b[f.key] = d[f.key];
  if (d.floors.length) b.floors = d.floors;
  return b;
}

export function isEmptyDraft(d: RegisterDraft) {
  return REGISTER_FIELDS.every((f) => !d[f.key]) && d.floors.length === 0;
}

type Structure = (typeof STRUCTURES)[number]["value"];
/** 대장의 주구조 글자를 앱의 구조 선택지로 */
export function structureOf(s: string): Structure | null {
  if (/콘크리트/.test(s) && !/블록|벽돌/.test(s)) return "concrete";
  if (/철골|강구조|강파이프|스틸/.test(s)) return "steel";
  if (/벽돌|조적|블록|연와|석구조|석조/.test(s)) return "masonry";
  if (/목구조|목조|통나무|한옥/.test(s)) return "wood";
  return null;
}

/** 저장할 때 '내 집' 기본 정보에도 넣을 값. 대장에서 못 읽은 것은 건드리지 않습니다. */
export function homePatch(d: RegisterDraft): { builtYear?: number; areaM2?: number; structure?: Structure } {
  const structure = structureOf(d.mainStructure);
  return {
    ...(d.approvalDate && { builtYear: Number(d.approvalDate.slice(0, 4)) }),
    ...(d.totalArea && { areaM2: Number(d.totalArea) }),
    ...(structure && { structure }),
  };
}

/** 타임라인에 넣을 줄: 사용승인일과 변동사항 (날짜순) */
export function timelineOf(d: RegisterDraft): RegisterChange[] {
  const rows = [...d.changes];
  if (d.approvalDate && d.approvalDate <= todayKST() && !rows.some((r) => r.date === d.approvalDate && /사용\s*승인/.test(r.text)))
    rows.push({ date: d.approvalDate, text: "집 사용승인 (준공)" });
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

/** 도로명 주소끼리 길 이름·건물번호가 다르면 true. 비교할 수 없으면 false */
export function otherAddress(mine: string, theirs: string): boolean {
  const road = (s: string) => {
    const m = s.replace(/\(.*?\)/g, " ").match(/(\S*(?:로|길))\s*(\d+(?:-\d+)?)(?!\d*\s*(?:번)?길)/);
    return m ? `${m[1]} ${m[2]}` : null;
  };
  const a = road(mine);
  const b = road(theirs);
  return !!a && !!b && a !== b;
}

export function fieldText(f: (typeof REGISTER_FIELDS)[number], v: string) {
  return "unit" in f ? `${v}${f.unit}` : f.kind === "date" ? v.replaceAll("-", ".") : v;
}
