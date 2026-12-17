// 정원 사진 기록: 브라우저·서버 양쪽에서 쓰는 순수 함수들

export type SpotPhoto = { id: string; imageId: string; takenOn: string; memo: string | null };

/**
 * JPEG의 EXIF에서 찍은 날짜(DateTimeOriginal, 없으면 DateTime)를 YYYY-MM-DD로 읽습니다.
 * 예전 사진을 앨범에서 올릴 때 날짜를 자동으로 채우려고 씁니다. 못 읽으면 null.
 */
export function exifDate(buf: ArrayBuffer): string | null {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let p = 2;
  while (p + 4 <= v.byteLength) {
    if (v.getUint8(p) !== 0xff) return null;
    const marker = v.getUint8(p + 1);
    const len = v.getUint16(p + 2);
    if (marker === 0xda || marker === 0xd9) return null; // 이미지 데이터 시작: EXIF 없음
    if (marker === 0xe1 && p + 10 <= v.byteLength && v.getUint32(p + 4) === 0x45786966 && v.getUint16(p + 8) === 0) {
      return readTiffDate(v, p + 10, Math.min(v.byteLength, p + 2 + len));
    }
    p += 2 + len;
  }
  return null;
}

function readTiffDate(v: DataView, t: number, end: number): string | null {
  if (t + 8 > end) return null;
  const le = v.getUint16(t) === 0x4949;
  const u16 = (o: number) => v.getUint16(o, le);
  const u32 = (o: number) => v.getUint32(o, le);
  const ascii = (off: number, n: number) => {
    let s = "";
    for (let i = 0; i < n && off + i < end; i++) {
      const c = v.getUint8(off + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const scan = (ifd: number) => {
    const out = new Map<number, number>(); // tag → 값 위치(또는 값)
    if (ifd + 2 > end) return out;
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (e + 12 > end) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const count = u32(e + 4);
      if (type === 2) out.set(tag, count > 4 ? t + u32(e + 8) : e + 8); // ASCII
      else if (type === 4) out.set(tag, u32(e + 8)); // LONG
    }
    return out;
  };
  const ifd0 = scan(t + u32(t + 4));
  let raw: string | null = null;
  const exifPtr = ifd0.get(0x8769);
  if (exifPtr != null) {
    const off = scan(t + exifPtr).get(0x9003);
    if (off != null) raw = ascii(off, 20);
  }
  if (!raw) {
    const off = ifd0.get(0x0132);
    if (off != null) raw = ascii(off, 20);
  }
  const m = raw?.match(/^(\d{4}):(\d{2}):(\d{2})/);
  if (!m || m[1] === "0000") return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

const yearOf = (d: string) => Number(d.slice(0, 4));

/** 날짜 차이(연도 무시, 일 단위). 3월 1일과 2월 28일처럼 해를 넘는 거리도 짧게 셉니다. */
export function seasonGap(a: string, b: string) {
  const doy = (d: string) => {
    const [, m, day] = d.split("-").map(Number);
    return Math.round((Date.UTC(2001, m - 1, day) - Date.UTC(2001, 0, 1)) / 864e5);
  };
  const g = Math.abs(doy(a) - doy(b));
  return Math.min(g, 365 - g);
}

/** 연도별로 묶기 (최근 연도 먼저, 연도 안은 날짜순) */
export function groupByYear<T extends { takenOn: string }>(photos: T[]) {
  const map = new Map<number, T[]>();
  for (const p of [...photos].sort((a, b) => a.takenOn.localeCompare(b.takenOn))) {
    const y = yearOf(p.takenOn);
    map.set(y, [...(map.get(y) ?? []), p]);
  }
  return [...map.entries()].sort((a, b) => b[0] - a[0]).map(([year, items]) => ({ year, items }));
}

/**
 * 처음 비교할 두 장: 가장 최근 사진과, 그보다 앞선 해 가운데
 * 가장 오래된 해에서 계절이 가장 가까운 사진. 해가 하나뿐이면 그 안의 첫 사진.
 */
export function defaultPair<T extends { takenOn: string }>(photos: T[]): [T, T] | null {
  if (photos.length < 2) return null;
  const sorted = [...photos].sort((a, b) => a.takenOn.localeCompare(b.takenOn));
  const after = sorted[sorted.length - 1];
  const earlier = sorted.filter((p) => yearOf(p.takenOn) < yearOf(after.takenOn));
  if (earlier.length === 0) return [sorted[0], after];
  const firstYear = yearOf(earlier[0].takenOn);
  const pool = earlier.filter((p) => yearOf(p.takenOn) === firstYear);
  const before = pool.reduce((best, p) => (seasonGap(p.takenOn, after.takenOn) < seasonGap(best.takenOn, after.takenOn) ? p : best));
  return [before, after];
}

/** 넘겨 보기용: 해마다 한 장씩 (기준 날짜와 계절이 가장 가까운 사진), 오래된 해부터 */
export function onePerYear<T extends { takenOn: string }>(photos: T[], ref?: string) {
  const anchor = ref ?? [...photos].sort((a, b) => b.takenOn.localeCompare(a.takenOn))[0]?.takenOn;
  if (!anchor) return [];
  return groupByYear(photos)
    .reverse()
    .map(({ items }) => items.reduce((best, p) => (seasonGap(p.takenOn, anchor) < seasonGap(best.takenOn, anchor) ? p : best)));
}

/**
 * 올해 찍을 달 알림: 가장 최근 지난해에 사진을 찍은 달이면 알림을 띄우고,
 * 올해 그 무렵(앞뒤 한 달)에 이미 찍었으면 완료로 봅니다. 그 달이 아니면 null.
 */
export function photoReminder(takenOns: string[], year: number, month: number): { done: boolean } | null {
  const past = takenOns.filter((d) => yearOf(d) < year);
  if (past.length === 0) return null;
  const lastYear = Math.max(...past.map(yearOf));
  const months = new Set(past.filter((d) => yearOf(d) === lastYear).map((d) => Number(d.slice(5, 7))));
  if (!months.has(month)) return null;
  const near = (a: number) => Math.min(Math.abs(a - month), 12 - Math.abs(a - month)) <= 1;
  return { done: takenOns.some((d) => yearOf(d) === year && near(Number(d.slice(5, 7)))) };
}
