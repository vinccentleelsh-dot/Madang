/** 홈 배너의 큰 글. 날씨가 급하면 날씨를, 아니면 이번 달 할 일을 말해요. (DB 없이 테스트) */

type W = { temp: number | null; sky: string; todayMin: number | null; tomorrowMin: number | null; rainTomorrowMm: number | null; windMax: number | null };

/** 영하 3도, 12도 */
export const degree = (t: number) => {
  const n = Math.round(t);
  return n < 0 ? `영하 ${-n}도` : `${n}도`;
};

/** 두 줄짜리 제목. 날씨 기준은 lib/weather의 알림과 같아요 */
export function homeHeadline(w: W | null, month: number, left: number): [string, string] {
  if (w) {
    const min = Math.min(w.todayMin ?? 99, w.tomorrowMin ?? 99);
    if (min <= -7) return ["많이 추워져요.", "수도를 살펴보세요"];
    if ((w.rainTomorrowMm ?? 0) >= 30) return ["내일 비가 많이 와요.", "배수구를 살펴보세요"];
    if ((w.windMax ?? 0) >= 14) return ["바람이 강해요.", "날릴 물건을 묶어 두세요"];
    if (min <= 0) return ["영하로 내려가요.", "바깥 수도를 살펴보세요"];
  }
  return left > 0 ? [`${month}월 할 일이`, `${left}개 남았어요`] : ["이번 달 할 일을", "모두 마쳤어요"];
}

/** 배너 위쪽 작은 글: 지금 기온, 그리고 자리가 넓을 때 붙이는 하늘과 내일 새벽 */
export function weatherLine(w: W | null): { now: string; more: string } | null {
  if (!w || w.temp == null) return null;
  return { now: `지금 ${degree(w.temp)}`, more: [w.sky, w.tomorrowMin != null && `내일 새벽 ${degree(w.tomorrowMin)}`].filter(Boolean).join(", ") };
}

/** 할 일 오른쪽의 작은 표시. 이레보다 멀면 비워 둬요 */
export function dueTag(due: string, today: string): { text: string; urgent: boolean } | null {
  const d = Math.round((Date.parse(due) - Date.parse(today)) / 864e5);
  if (d < 0) return { text: "지남", urgent: true };
  if (d === 0) return { text: "오늘", urgent: true };
  if (d <= 7) return { text: `D-${d}`, urgent: d <= 3 };
  return null;
}
