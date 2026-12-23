export function cn(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(" ");
}

/** 한국 시간 기준 오늘 날짜 (YYYY-MM-DD) */
export function todayKST(d = new Date()) {
  return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
}
export function nowKST() {
  const t = new Date(Date.now() + 9 * 3600e3);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

/** 검색어가 칸들 중 하나에 들어 있는지. 잠근 칸은 SQL로 찾을 수 없어 읽어 온 뒤 거릅니다. */
export function hasText(q: string, ...cols: (string | null | undefined)[]) {
  const s = q.trim().toLowerCase();
  return cols.some((c) => c?.toLowerCase().includes(s));
}

export function won(n: number | null | undefined) {
  if (n == null) return "";
  return n.toLocaleString("ko-KR") + "원";
}

export function shortDate(d: string | Date | null | undefined) {
  if (!d) return "";
  const s = typeof d === "string" ? d : todayKST(d);
  const [y, m, day] = s.slice(0, 10).split("-").map(Number);
  const { year } = nowKST();
  return y === year ? `${m}월 ${day}일` : `${y}.${m}.${day}`;
}

export function ago(d: Date | string) {
  const t = typeof d === "string" ? new Date(d) : d;
  const s = (Date.now() - t.getTime()) / 1000;
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`;
  return shortDate(t);
}

export function distanceKm(a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }) {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** 저장할 좌표를 약 1km 단위로 줄입니다. 날씨와 이웃 범위에는 충분하고, 집 위치는 드러나지 않습니다. */
export function roughPos<T extends { lat: number; lng: number }>(p: T): { lat: number; lng: number } {
  const r = (n: number) => Math.round(n * 100) / 100;
  return { lat: r(p.lat), lng: r(p.lng) };
}

export function distLabel(km: number | null) {
  if (km == null) return "같은 동네";
  if (km < 1) return "1km 안"; // 좌표를 약 1km 단위로만 저장해서 더 자세히는 알 수 없음
  return `약 ${Math.round(km)}km`;
}

export function imgSrc(id: string | null | undefined) {
  return id ? `/api/images/${id}` : null;
}

export function str(fd: FormData, k: string) {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
}
export function optStr(fd: FormData, k: string) {
  const v = str(fd, k);
  return v === "" ? null : v;
}
export function optInt(fd: FormData, k: string) {
  const v = str(fd, k).replace(/[^\d]/g, "");
  return v === "" ? null : Number(v);
}

/** 소수점이 있는 숫자 (면적 등) */
export function optNum(fd: FormData, k: string) {
  const m = str(fd, k).replace(/,/g, "").match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** 오늘부터 n일 뒤 날짜 (YYYY-MM-DD, 한국 시간) */
export function daysFromToday(n: number) {
  return todayKST(new Date(Date.now() + n * 864e5));
}

/** 밖으로 보내는 링크 앞에 붙일 서비스 주소 (끝 빗금 없음) */
export function siteBase(env: Record<string, string | undefined> = process.env) {
  const url = env.APP_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return url.replace(/\/$/, "");
}
