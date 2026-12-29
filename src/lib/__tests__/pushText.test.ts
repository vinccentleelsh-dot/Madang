import test from "node:test";
import assert from "node:assert/strict";
import { eveningWeather, isPushEndpoint, isPushKeys, kindInfo, monthsToCheck, morningTasks, pushSupport } from "../pushText";

const calm = { tomorrowMin: 3, rainTomorrowMm: 0, windTomorrow: 4 };
const never = { on: null, level: null };

test("알림 서버 주소만 받는다", () => {
  for (const ok of [
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://web.push.apple.com/QABC",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAA",
    "https://wns2-sg2p.notify.windows.com/w/?token=BQ",
  ])
    assert.ok(isPushEndpoint(ok), ok);
  for (const bad of [
    "http://fcm.googleapis.com/fcm/send/a",
    "https://fcm.googleapis.com:8443/a",
    "https://fcm.googleapis.com.evil.test/a",
    "https://evilpush.apple.com/a",
    "https://169.254.169.254/latest",
    "https://a@fcm.googleapis.com/a",
    "그냥 글",
    null,
  ])
    assert.ok(!isPushEndpoint(bad), String(bad));
});

test("기기 열쇠 모양을 확인한다", () => {
  assert.ok(isPushKeys({ p256dh: "B".repeat(87), auth: "a".repeat(22) }));
  assert.ok(!isPushKeys({ p256dh: "B".repeat(87) }));
  assert.ok(!isPushKeys(null));
});

test("날씨가 괜찮으면 보내지 않는다", () => {
  assert.equal(eveningWeather(calm, never, "2026-12-29"), null);
  assert.equal(eveningWeather({ ...calm, tomorrowMin: -6.4 }, never, "2026-12-29"), null);
  assert.equal(eveningWeather({ tomorrowMin: null, rainTomorrowMm: null, windTomorrow: null }, never, "2026-12-29"), null);
});

test("한파: 처음, 더 추워질 때, 사흘 지났을 때만 보낸다", () => {
  const cold = { ...calm, tomorrowMin: -8 };
  const first = eveningWeather(cold, never, "2026-12-29");
  assert.equal(first?.title, "내일 새벽 영하 8도까지 내려가요");
  assert.equal(first?.coldLevel, 1);
  assert.equal(eveningWeather(cold, { on: "2026-12-28", level: 1 }, "2026-12-29"), null);
  assert.equal(eveningWeather({ ...calm, tomorrowMin: -12 }, { on: "2026-12-28", level: 1 }, "2026-12-29")?.coldLevel, 2);
  assert.equal(eveningWeather(cold, { on: "2026-12-28", level: 2 }, "2026-12-29"), null);
  assert.ok(eveningWeather(cold, { on: "2026-12-26", level: 1 }, "2026-12-29"));
});

test("비와 바람은 한파를 쉬는 날에도 보내고, 겹치면 한 알림에 모은다", () => {
  const w = { tomorrowMin: -9, rainTomorrowMm: 40, windTomorrow: 15 };
  const resting = eveningWeather(w, { on: "2026-12-28", level: 1 }, "2026-12-29");
  assert.equal(resting?.title, "내일 비가 많이 와요");
  assert.equal(resting?.coldLevel, null);
  assert.match(resting!.body, /내일 바람이 강해요\. /);
});

test("할 일: 오늘까지와 사흘 뒤까지만 모은다", () => {
  const t = (title: string, due: string, done = false) => ({ title, due, done });
  assert.equal(morningTasks([t("가", "2026-12-30"), t("나", "2026-12-28"), t("다", "2026-12-29", true)], "2026-12-29"), null);
  assert.deepEqual(morningTasks([t("가", "2027-01-01")], "2026-12-29"), { title: "사흘 뒤까지 할 일 1개", body: "가" });
  assert.deepEqual(morningTasks([t("가", "2026-12-29"), t("나", "2026-12-29"), t("다", "2026-12-29"), t("라", "2026-12-29"), t("마", "2027-01-01")], "2026-12-29"), {
    title: "오늘까지 할 일 4개",
    body: "가, 나, 다 외 1개. 사흘 뒤까지 할 일도 1개 있어요",
  });
});

test("사흘 뒤가 다음 달이면 그 달도 본다", () => {
  assert.deepEqual(monthsToCheck("2026-12-29"), [[2026, 12], [2027, 1]]);
  assert.deepEqual(monthsToCheck("2026-12-10"), [[2026, 12]]);
});

test("켤 수 있는 브라우저인지 가린다", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1";
  const env = { ua: iphone, touchPoints: 5, standalone: false, hasPush: false };
  assert.equal(pushSupport(env), "ios-install");
  assert.equal(pushSupport({ ...env, standalone: true }), "ios-old");
  assert.equal(pushSupport({ ...env, standalone: true, hasPush: true }), "ok");
  assert.equal(pushSupport({ ...env, ua: `${iphone} KAKAOTALK 26.1.0` }), "kakao");
  assert.equal(pushSupport({ ...env, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", touchPoints: 5 }), "ios-install");
  assert.equal(pushSupport({ ua: "Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile", touchPoints: 5, standalone: false, hasPush: true }), "ok");
  assert.equal(pushSupport({ ua: "Mozilla/5.0 (Windows NT 10.0)", touchPoints: 0, standalone: false, hasPush: false }), "none");
});

test("모르는 종류의 알림도 갈래가 있다", () => {
  assert.equal(kindInfo("complex").topic, "complex");
  assert.equal(kindInfo("새것").title, "마당");
});
