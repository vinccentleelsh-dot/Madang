import { test } from "node:test";
import assert from "node:assert/strict";
import { cardMessage, memoBody, memoResult } from "../kakaoMessage";
import { authorizeUrl } from "../oauth";
import { siteBase } from "../util";

test("메시지 글: 두 개까지 이름, 나머지는 개수", () => {
  assert.equal(
    cardMessage({ homeName: "우리집", productNames: ["보일러", "주방 수전", "외벽 페인트", "현관등"], until: "12월 29일" }),
    "우리집 수리·점검용 정보\n보일러, 주방 수전 외 2개\n12월 29일까지 볼 수 있어요.",
  );
  assert.equal(cardMessage({ homeName: "우리집", productNames: [], until: "12월 29일" }), "우리집 수리·점검용 정보\n12월 29일까지 볼 수 있어요.");
  assert.ok([...cardMessage({ homeName: "가".repeat(300), productNames: ["나".repeat(300), "다".repeat(300)], until: "12월 29일" })].length <= 200);
});

test("나에게 보내기 요청 본문", () => {
  const t = JSON.parse(memoBody("글", "https://x.app/card/a").get("template_object")!);
  assert.equal(t.object_type, "text");
  assert.deepEqual(t.link, { web_url: "https://x.app/card/a", mobile_web_url: "https://x.app/card/a" });
});

test("카카오 응답 해석", () => {
  assert.equal(memoResult(200, { result_code: 0 }), "sent");
  assert.equal(memoResult(200, {}), "failed");
  assert.equal(memoResult(200, null), "failed");
  assert.equal(memoResult(403, { code: -402 }), "scope");
  assert.equal(memoResult(403, { code: -3 }), "failed");
  assert.equal(memoResult(401, { code: -401 }), "failed");
});

test("메시지 동의는 보낼 때만 요청", () => {
  const o = { redirectUri: "https://x/auth/kakao/callback", state: "s" };
  assert.equal(new URL(authorizeUrl("kakao", { clientId: "k" }, o)).searchParams.get("scope"), null);
  assert.equal(new URL(authorizeUrl("kakao", { clientId: "k" }, { ...o, scope: "talk_message" })).searchParams.get("scope"), "talk_message");
});

test("서비스 주소", () => {
  assert.equal(siteBase({ APP_URL: "https://a.app/" }), "https://a.app");
  assert.equal(siteBase({ VERCEL_PROJECT_PRODUCTION_URL: "b.vercel.app" }), "https://b.vercel.app");
  assert.equal(siteBase({}), "");
});
