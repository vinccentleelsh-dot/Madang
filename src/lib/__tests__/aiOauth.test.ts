import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { KNOWN_CLIENTS, backTo, connectOpenFor, parseClient, pkceOk, redirectAllowed, refreshPlan, requestError, resourceOk, serverMetadata } from "../aiOauth";
import { grantError, pickGrants } from "../aiGrants";
import { filterText, monthOfKey } from "../aiToolText";
import { sameEmailPlan, safeNext, withNext } from "../oauth";

const BASE = "https://madang.test";
const [web, code] = KNOWN_CLIENTS;
const good = { response_type: "code", code_challenge_method: "S256", code_challenge: "a".repeat(43), resource: `${BASE}/mcp` };

test("돌아갈 주소는 똑같아야 하고, 내 컴퓨터 안의 앱만 포트가 달라도 된다", () => {
  assert.ok(redirectAllowed(web, "https://claude.ai/api/mcp/auth_callback"));
  for (const u of ["https://claude.ai/api/mcp/auth_callback/", "https://claude.ai.evil.com/api/mcp/auth_callback", "https://evil.com/", "http://localhost:3000/callback", ""]) assert.equal(redirectAllowed(web, u), false, u);
  assert.ok(redirectAllowed(code, "http://localhost:51234/callback"));
  assert.ok(redirectAllowed(code, "http://127.0.0.1:9/callback"));
  for (const u of ["http://localhost:51234/other", "https://localhost:1/callback", "http://localhost.evil.com/callback", "http://a@localhost:1/callback", "http://localhost:1/callback?x=1", "javascript:alert(1)"]) assert.equal(redirectAllowed(code, u), false, u);
});

test("앱 문서는 자기 주소가 적혀 있어야 받는다", () => {
  const doc = { client_id: web.id, client_name: "Claude", redirect_uris: ["https://claude.ai/cb"] };
  assert.deepEqual(parseClient(web.id, doc), { id: web.id, name: "Claude", redirectUris: ["https://claude.ai/cb"] });
  assert.equal(parseClient(web.id, { ...doc, client_id: "https://evil.com" }), null);
  assert.equal(parseClient(web.id, { ...doc, redirect_uris: "x" }), null);
  assert.equal(parseClient(web.id, null), null);
});

test("허락 요청은 PKCE와 이 서버의 연결 주소가 있어야 한다", () => {
  assert.equal(requestError(BASE, good), null);
  assert.equal(requestError(BASE, { ...good, code_challenge_method: "plain" }), "invalid_request");
  assert.equal(requestError(BASE, { ...good, code_challenge: undefined }), "invalid_request");
  assert.equal(requestError(BASE, { ...good, response_type: "token" }), "unsupported_response_type");
  assert.equal(requestError(BASE, { ...good, resource: "https://other.test/mcp" }), "invalid_target");
  assert.ok(resourceOk(BASE, `${BASE}/mcp/`));
  const u = new URL(backTo(BASE, "http://localhost:1/callback", "s&t=1", { code: "c" }));
  assert.deepEqual(Object.fromEntries(u.searchParams), { code: "c", state: "s&t=1", iss: BASE });
});

test("PKCE 원본이 맞아야 출입증을 준다", () => {
  const v = "v".repeat(43);
  const c = createHash("sha256").update(v).digest("base64url");
  assert.ok(pkceOk(v, c));
  assert.equal(pkceOk("w".repeat(43), c), false);
  assert.equal(pkceOk("", c), false);
});

test("Claude가 요구하는 문서 내용", () => {
  const m = serverMetadata(BASE);
  assert.equal(m.client_id_metadata_document_supported, true);
  assert.ok(m.token_endpoint_auth_methods_supported.includes("none"));
  assert.deepEqual(m.code_challenge_methods_supported, ["S256"]);
});

test("갱신용 출입증: 바로 다시 온 것은 받고, 한참 뒤에 다시 쓰면 훔친 것으로 본다", () => {
  const now = new Date("2027-01-01T00:00:00Z");
  const ago = (s: number) => new Date(now.getTime() - s * 1000);
  const later = new Date(now.getTime() + 1000);
  assert.equal(refreshPlan({ expiresAt: later, usedAt: null }, now), "ok");
  assert.equal(refreshPlan({ expiresAt: later, usedAt: ago(30) }, now), "ok");
  assert.equal(refreshPlan({ expiresAt: later, usedAt: ago(90) }, now), "stolen");
  assert.equal(refreshPlan({ expiresAt: ago(1), usedAt: null }, now), "expired");
});

test("정한 계정에만 열린다", () => {
  assert.equal(connectOpenFor("u1", ""), false);
  assert.equal(connectOpenFor("u1", "u2, u1"), true);
  assert.equal(connectOpenFor("u1", "u11"), false);
  assert.equal(connectOpenFor("u1", "all"), true);
});

test("허락 종류", () => {
  assert.deepEqual(pickGrants(["write", "admin", "products"]), ["products", "write"]);
  assert.equal(grantError(["products", "write"]), null);
  assert.ok(grantError(["write"]));
  assert.ok(grantError([]));
  assert.ok(grantError(["price", "tasks"]));
});

test("찾는 낱말과 할 일의 달", () => {
  assert.ok(filterText("거실 LED", "led 라인등", null, "거실"));
  assert.equal(filterText("거실 LED", "led 라인등", "주방"), false);
  assert.ok(filterText(undefined));
  assert.deepEqual(monthOfKey("p:abc:prune:2026-12"), [2026, 12]);
  assert.equal(monthOfKey("c:abc"), null);
});

test("같은 이메일의 비밀번호 계정은 이메일 주인이 넘겨받는다", () => {
  assert.equal(sameEmailPlan({ hasPassword: false, otherLinks: 1 }), "link");
  assert.equal(sameEmailPlan({ hasPassword: true, otherLinks: 0 }), "claim");
  assert.equal(sameEmailPlan({ hasPassword: true, otherLinks: 1 }), "refuse");
});

test("로그인 뒤 돌아갈 곳", () => {
  assert.equal(safeNext("/\t/evil.com"), null);
  assert.equal(safeNext("/a\\b"), null);
  assert.equal(safeNext("/" + "a".repeat(1500)), null);
  const long = "/oauth/authorize?client_id=" + encodeURIComponent(web.id) + "&state=" + "x".repeat(400);
  assert.equal(safeNext(long), long);
  assert.equal(new URLSearchParams(withNext("/login", long).split("?")[1]).get("next"), long);
  assert.equal(withNext("/login", "//evil.com"), "/login");
});
