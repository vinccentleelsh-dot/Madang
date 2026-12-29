/** 휴대폰·PC 알림의 내용과 규칙 (DB 없이 테스트, 브라우저와 함께 씀) */
import { degree } from "./headline";

export type PushKeys = { p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; href: string; tag?: string };

/** 받을 알림 갈래. 설정 화면의 순서이기도 해요 */
export const PUSH_TOPICS = [
  { key: "weather", label: "한파·폭우·강풍", hint: "내일 날씨가 거칠면 전날 저녁 5시대에 알려 드려요" },
  { key: "tasks", label: "집 관리 할 일", hint: "기한이 오늘이거나 사흘 남은 날 아침 8시대에 모아서 알려 드려요" },
  { key: "complex", label: "단지 소식", hint: "공지, 투표, 가입 요청과 승인" },
  { key: "neighbors", label: "이웃과 공구 나눔", hint: "내 글의 댓글, 대여 요청과 반납, 대화" },
] as const;
export type PushTopic = (typeof PUSH_TOPICS)[number]["key"];
export const isTopic = (v: string): v is PushTopic => PUSH_TOPICS.some((t) => t.key === v);

/** 알림 종류(notifications.kind) → 갈래와, 알림 위쪽에 굵게 나올 이름 */
const KINDS: Record<string, { topic: PushTopic; title: string }> = {
  weather: { topic: "weather", title: "날씨" },
  task: { topic: "tasks", title: "집 관리" },
  complex: { topic: "complex", title: "단지 소식" },
  rental: { topic: "neighbors", title: "공구 나눔" },
  chat: { topic: "neighbors", title: "새 대화" },
  comment: { topic: "neighbors", title: "새 댓글" },
};
export const kindInfo = (kind: string) => KINDS[kind] ?? { topic: "neighbors" as const, title: "마당" };

// ── 받는 주소 ───────────────────────────────────────────

const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // 크롬, 삼성 인터넷, 엣지(안드로이드)
  /^jmt17\.google\.com$/, // 크롬 일부 버전
  /(^|\.)push\.apple\.com$/, // 사파리, 아이폰 홈 화면
  /(^|\.)push\.services\.mozilla\.com$/, // 파이어폭스
  /(^|\.)notify\.windows\.com$/, // 엣지(윈도우)
];

/** 브라우저 회사의 알림 서버 주소만 받습니다. 아니면 서버가 아무 주소로나 요청을 보내게 됩니다. */
export function isPushEndpoint(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 1000) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

export const isPushKeys = (k: unknown): k is PushKeys => {
  const { p256dh, auth } = (k ?? {}) as Partial<PushKeys>;
  return typeof p256dh === "string" && /^[\w-]{87}=?$/.test(p256dh) && typeof auth === "string" && /^[\w-]{22}(==)?$/.test(auth);
};

// ── 날씨 알림 (전날 저녁) ─────────────────────────────────

type Forecast = { tomorrowMin: number | null; rainTomorrowMm: number | null; windTomorrow: number | null };
export type ColdMark = { on: string | null; level: number | null };

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** 한파가 이어질 때 같은 알림을 다시 보내기까지 두는 날 수 */
const COLD_REPEAT_DAYS = 3;

/**
 * 내일 날씨에서 보낼 알림을 고릅니다. 기준은 홈 화면 알림(lib/weather)의 '경고'와 같아요.
 * 추위는 며칠씩 이어지므로, 더 추워지거나 사흘이 지났을 때만 다시 보냅니다.
 */
export function eveningWeather(w: Forecast, cold: ColdMark, today: string): { title: string; body: string; coldLevel: number | null } | null {
  const parts: { title: string; body: string }[] = [];
  const min = w.tomorrowMin == null ? null : Math.round(w.tomorrowMin);
  const level = min == null ? 0 : min <= -10 ? 2 : min <= -7 ? 1 : 0;
  const fresh = !cold.on || daysBetween(cold.on, today) >= COLD_REPEAT_DAYS || level > (cold.level ?? 0);
  const sendCold = level > 0 && fresh;
  if (sendCold) {
    parts.push({
      title: `내일 새벽 ${degree(min!)}까지 내려가요`,
      body: level === 2 ? "실내 수도를 조금 틀어 두고 계량기함 보온을 확인하세요." : "오늘 저녁 바깥 수도의 물을 빼 두세요.",
    });
  }
  if ((w.rainTomorrowMm ?? 0) >= 30) parts.push({ title: "내일 비가 많이 와요", body: "마당 배수구와 우수관이 막히지 않았는지 확인하세요." });
  if ((w.windTomorrow ?? 0) >= 14) parts.push({ title: "내일 바람이 강해요", body: "화분과 파라솔처럼 날릴 물건을 묶어 두세요." });
  if (!parts.length) return null;
  const [first, ...rest] = parts;
  return { title: first.title, body: [first.body, ...rest.map((p) => `${p.title}. ${p.body}`)].join(" "), coldLevel: sendCold ? level : null };
}

// ── 할 일 알림 (아침) ────────────────────────────────────

type Due = { title: string; due: string; done: boolean };
const names = (list: Due[]) => list.slice(0, 3).map((t) => t.title).join(", ") + (list.length > 3 ? ` 외 ${list.length - 3}개` : "");

/** 기한이 오늘이거나 꼭 사흘 남은 일을 한 알림으로 모읍니다. 없으면 null */
export function morningTasks(items: Due[], today: string): { title: string; body: string } | null {
  const left = items.filter((t) => !t.done);
  const now = left.filter((t) => t.due === today);
  const soon = left.filter((t) => daysBetween(today, t.due) === 3);
  if (now.length) {
    return { title: `오늘까지 할 일 ${now.length}개`, body: names(now) + (soon.length ? `. 사흘 뒤까지 할 일도 ${soon.length}개 있어요` : "") };
  }
  if (soon.length) return { title: `사흘 뒤까지 할 일 ${soon.length}개`, body: names(soon) };
  return null;
}

/** 할 일을 살펴볼 달: 오늘이 든 달과, 사흘 뒤가 다음 달이면 그 달도 */
export function monthsToCheck(today: string): [number, number][] {
  const later = new Date(Date.parse(today) + 3 * 864e5).toISOString().slice(0, 10);
  return [...new Set([today.slice(0, 7), later.slice(0, 7)])].map((m) => m.split("-").map(Number) as [number, number]);
}

// ── 이 기기에서 켤 수 있는지 ────────────────────────────────

/** 아이패드는 자신을 맥이라고 알려서 손가락 터치로 가려요 */
export const isIos = (ua: string, touchPoints: number) => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);

export type PushSupport = "ok" | "kakao" | "inapp" | "ios-install" | "ios-old" | "none";

/**
 * 알림을 켤 수 있는 브라우저인지. 아이폰은 홈 화면에 추가해서 연 마당에서만 되고,
 * 카카오톡 같은 앱 안의 브라우저에서는 되지 않습니다.
 */
export function pushSupport(env: { ua: string; touchPoints: number; standalone: boolean; hasPush: boolean }): PushSupport {
  const { ua, touchPoints, standalone, hasPush } = env;
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\)/i.test(ua)) return "inapp";
  if (hasPush) return "ok";
  if (isIos(ua, touchPoints)) return standalone ? "ios-old" : "ios-install";
  return "none";
}
