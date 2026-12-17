import { test } from "node:test";
import assert from "node:assert/strict";
import { authorizeUrl, callbackUrl, cleanName, enabledProviders, parseProfile, providerConfig, safeNext, tokenRequestBody } from "../oauth";

test("키가 있는 서비스만 켜짐, 카카오는 주소용 REST 키만으로는 안 켜짐", () => {
  assert.deepEqual(enabledProviders({}), []);
  assert.deepEqual(enabledProviders({ GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s" }), ["google"]);
  assert.deepEqual(enabledProviders({ GOOGLE_CLIENT_ID: "g" }), []);
  assert.deepEqual(enabledProviders({ KAKAO_REST_KEY: "k" }), []);
  assert.deepEqual(enabledProviders({ KAKAO_REST_KEY: "k", KAKAO_CLIENT_SECRET: "x" }), ["kakao"]);
  assert.deepEqual(enabledProviders({ KAKAO_REST_KEY: "k", KAKAO_LOGIN: "on" }), ["kakao"]);
  assert.deepEqual(providerConfig("kakao", { KAKAO_REST_KEY: "k", KAKAO_LOGIN_KEY: "l" }), { clientId: "l", clientSecret: undefined });
});

test("인가 주소", () => {
  const redirectUri = callbackUrl("https://madang.app/", "google");
  assert.equal(redirectUri, "https://madang.app/auth/google/callback");
  const g = new URL(authorizeUrl("google", { clientId: "cid", clientSecret: "s" }, { redirectUri, state: "st", codeChallenge: "ch" }));
  assert.equal(g.host, "accounts.google.com");
  assert.equal(g.searchParams.get("redirect_uri"), redirectUri);
  assert.equal(g.searchParams.get("scope"), "openid email profile");
  assert.equal(g.searchParams.get("code_challenge_method"), "S256");
  const k = new URL(authorizeUrl("kakao", { clientId: "rk" }, { redirectUri: "https://x/auth/kakao/callback", state: "st" }));
  assert.equal(k.origin + k.pathname, "https://kauth.kakao.com/oauth/authorize");
  assert.equal(k.searchParams.get("client_id"), "rk");
  assert.equal(k.searchParams.get("state"), "st");
});

test("토큰 요청 본문", () => {
  const b = tokenRequestBody("kakao", { clientId: "rk", clientSecret: "sec" }, { code: "c", redirectUri: "r", codeVerifier: "v" });
  assert.equal(b.get("client_secret"), "sec");
  assert.equal(b.get("code_verifier"), null);
  const g = tokenRequestBody("google", { clientId: "g", clientSecret: "s" }, { code: "c", redirectUri: "r", codeVerifier: "v" });
  assert.equal(g.get("code_verifier"), "v");
  assert.equal(g.get("grant_type"), "authorization_code");
});

test("구글 프로필: 확인된 이메일만", () => {
  assert.deepEqual(parseProfile("google", { sub: "1", email: "A@B.com", email_verified: true, name: "흰둥" }), {
    provider: "google", id: "1", email: "a@b.com", name: "흰둥",
  });
  assert.equal(parseProfile("google", { sub: "1", email: "a@b.com", email_verified: false })?.email, null);
  assert.equal(parseProfile("google", { email: "a@b.com" }), null);
});

test("카카오 프로필: 숫자 id, 이메일 없을 수 있음", () => {
  assert.deepEqual(parseProfile("kakao", { id: 4012345678, kakao_account: { profile: { nickname: "흰둥가든" } } }), {
    provider: "kakao", id: "4012345678", email: null, name: "흰둥가든",
  });
  const withMail = parseProfile("kakao", {
    id: 1,
    kakao_account: { email: "x@kakao.com", is_email_valid: true, is_email_verified: true },
    properties: { nickname: "닉" },
  });
  assert.equal(withMail?.email, "x@kakao.com");
  assert.equal(withMail?.name, "닉");
  assert.equal(parseProfile("kakao", { id: 1, kakao_account: { email: "x@kakao.com", is_email_valid: true, is_email_verified: false } })?.email, null);
});

test("이름 정리와 돌아갈 경로", () => {
  assert.equal(cleanName("  김   마당 "), "김 마당");
  assert.equal(cleanName(""), null);
  assert.equal([...(cleanName("가".repeat(30)) ?? "")].length, 20);
  assert.equal(safeNext("/complex"), "/complex");
  assert.equal(safeNext("//evil.com"), null);
  assert.equal(safeNext("https://evil.com"), null);
  assert.equal(safeNext("/\\evil.com"), null);
});
