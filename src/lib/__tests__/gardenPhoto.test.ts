import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultPair, exifDate, groupByYear, onePerYear, photoReminder, seasonGap } from "../gardenPhoto";

/** EXIF(DateTimeOriginal)만 든 아주 작은 JPEG 머리 */
function jpegWithExif(date: string, le = true) {
  const tiff = new Uint8Array(64);
  const v = new DataView(tiff.buffer);
  tiff.set(le ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  v.setUint16(2, 42, le);
  v.setUint32(4, 8, le);
  v.setUint16(8, 1, le); // IFD0: 항목 1개
  v.setUint16(10, 0x8769, le);
  v.setUint16(12, 4, le);
  v.setUint32(14, 1, le);
  v.setUint32(18, 26, le); // Exif IFD 위치
  v.setUint16(26, 1, le);
  v.setUint16(28, 0x9003, le);
  v.setUint16(30, 2, le);
  v.setUint32(32, 20, le);
  v.setUint32(36, 44, le);
  for (let i = 0; i < date.length; i++) tiff[44 + i] = date.charCodeAt(i);
  const app1Len = 2 + 6 + tiff.length;
  const out = new Uint8Array(2 + 2 + app1Len + 2);
  out.set([0xff, 0xd8, 0xff, 0xe1, app1Len >> 8, app1Len & 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0], 0);
  out.set(tiff, 12);
  out.set([0xff, 0xd9], 12 + tiff.length);
  return out.buffer;
}

test("EXIF 찍은 날짜 읽기", () => {
  assert.equal(exifDate(jpegWithExif("2023:05:03 10:00:00")), "2023-05-03");
  assert.equal(exifDate(jpegWithExif("2021:10:30 07:12:00", false)), "2021-10-30");
  assert.equal(exifDate(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer), null);
  assert.equal(exifDate(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer), null);
});

test("계절 거리는 해를 넘어도 짧게", () => {
  assert.equal(seasonGap("2024-05-03", "2026-05-03"), 0);
  assert.equal(seasonGap("2024-12-30", "2025-01-02"), 3);
});

const P = (takenOn: string) => ({ id: takenOn, takenOn });

test("연도별 묶기와 기본 비교 쌍", () => {
  const ps = [P("2026-05-02"), P("2024-10-20"), P("2024-05-10"), P("2025-05-01")];
  assert.deepEqual(groupByYear(ps).map((g) => [g.year, g.items.map((i) => i.id)]), [
    [2026, ["2026-05-02"]],
    [2025, ["2025-05-01"]],
    [2024, ["2024-05-10", "2024-10-20"]],
  ]);
  assert.deepEqual(defaultPair(ps)?.map((p) => p.id), ["2024-05-10", "2026-05-02"]);
  assert.deepEqual(defaultPair([P("2026-03-01"), P("2026-06-01")])?.map((p) => p.id), ["2026-03-01", "2026-06-01"]);
  assert.equal(defaultPair([P("2026-03-01")]), null);
  assert.deepEqual(onePerYear(ps).map((p) => p.id), ["2024-05-10", "2025-05-01", "2026-05-02"]);
});

test("올해 찍을 달 알림", () => {
  const d = ["2025-05-01", "2025-10-03"];
  assert.deepEqual(photoReminder(d, 2026, 5), { done: false });
  assert.deepEqual(photoReminder(d, 2026, 10), { done: false });
  assert.equal(photoReminder(d, 2026, 6), null);
  assert.deepEqual(photoReminder([...d, "2026-04-20"], 2026, 5), { done: true });
  assert.equal(photoReminder(["2026-04-20"], 2026, 4), null);
  assert.deepEqual(photoReminder(["2024-12-20", "2025-01-05"], 2025, 12), { done: true });
  assert.deepEqual(photoReminder(["2023-05-01"], 2026, 5), { done: false });
});
