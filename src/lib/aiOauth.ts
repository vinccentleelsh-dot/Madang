// 개인 AI 연결의 규칙만 모은 순수 함수들 (DB 없이 테스트). 저장과 확인은 aiConnect.ts가 맡습니다.
// OAuth 2.1 + PKCE. AI 앱의 신원은 앱이 공개한 문서(client_id가 곧 문서 주소)로 확인합니다.
import { createHash, timingSafeEqual } from "node:crypto";

export const SCOPE = "madang";
export const mcpUrl = (base: string) => `${base}/mcp`;
export const resourceMetadataUrl = (base: string) => `${base}/.well-known/oauth-protected-resource/mcp`;

export const resourceMetadata = (base: string) => ({
  resource: mcpUrl(base),
  authorization_servers: [base],
  scopes_supported: [SCOPE],
  bearer_methods_supported: ["header"],
  resource_name: "마당",
});

export const serverMetadata = (base: string) => ({
  issuer: base,
  authorization_endpoint: `${base}/oauth/authorize`,
  token_endpoint: `${base}/oauth/token`,
  revocation_endpoint: `${base}/oauth/revoke`,
  scopes_supported: [SCOPE, "offline_access"],
  response_types_supported: ["code"],
  response_modes_supported: ["query"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  token_endpoint_auth_methods_supported: ["none"],
  revocation_endpoint_auth_methods_supported: ["none"],
  code_challenge_methods_supported: ["S256"],
  client_id_metadata_document_supported: true,
  authorization_response_iss_parameter_supported: true,
});

// ── AI 앱 확인 ──────────────────────────────────────────
export type AiClient = { id: string; name: string; redirectUris: string[] };

/**
 * 연결을 받아 주는 AI 앱의 문서 주소. 아무 주소나 받으면 서버가 남의 주소를 대신 열게 되므로 정해 둔 곳만 엽니다.
 * 문서를 못 읽을 때는 2026-12-30에 확인한 아래 값을 씁니다.
 */
export const KNOWN_CLIENTS: AiClient[] = [
  { id: "https://claude.ai/oauth/mcp-oauth-client-metadata", name: "Claude", redirectUris: ["https://claude.ai/api/mcp/auth_callback"] },
  { id: "https://claude.ai/oauth/claude-code-client-metadata", name: "Claude Code", redirectUris: ["http://localhost/callback", "http://127.0.0.1/callback"] },
];

/** 앱이 공개한 문서에서 쓸 것만 꺼냅니다. 주소가 다르거나 모양이 틀리면 null */
export function parseClient(id: string, doc: unknown): AiClient | null {
  const d = (doc ?? {}) as Record<string, unknown>;
  if (d.client_id !== id) return null;
  const uris = Array.isArray(d.redirect_uris) ? d.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  const name = typeof d.client_name === "string" ? d.client_name.trim().slice(0, 40) : "";
  return uris.length && name ? { id, name, redirectUris: uris } : null;
}

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
const urlOf = (s: string) => (URL.canParse(s) ? new URL(s) : null);
export const isLoopback = (uri: string) => {
  const u = urlOf(uri);
  return Boolean(u && u.protocol === "http:" && LOOPBACK.includes(u.hostname));
};

/** 돌아갈 주소는 글자까지 똑같아야 합니다. 내 컴퓨터 안의 앱(localhost)만 포트가 달라도 됩니다 (RFC 8252). */
export function redirectAllowed(client: AiClient, uri: string): boolean {
  if (client.redirectUris.includes(uri)) return true;
  if (!isLoopback(uri)) return false;
  const u = new URL(uri);
  if (u.username || u.password || u.hash) return false;
  return client.redirectUris.some((r) => {
    const x = isLoopback(r) ? new URL(r) : null;
    return x && x.hostname === u.hostname && x.pathname === u.pathname && x.search === u.search;
  });
}

// ── 허락 요청 ───────────────────────────────────────────
export type AuthParams = Record<string, string | undefined>;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

/** 이 서버의 연결 주소를 가리키는지. 비어 있으면 연결 주소가 하나뿐이라 그것으로 봅니다. */
export const resourceOk = (base: string, resource: string | undefined | null) => !resource || resource.replace(/\/$/, "") === mcpUrl(base);

/** 앱과 돌아갈 주소를 확인한 뒤에 봅니다. 문제가 있으면 앱에 돌려줄 오류 이름 */
export function requestError(base: string, p: AuthParams): string | null {
  if (p.response_type !== "code") return "unsupported_response_type";
  if (p.code_challenge_method !== "S256" || !CHALLENGE.test(p.code_challenge ?? "")) return "invalid_request";
  if (!resourceOk(base, p.resource)) return "invalid_target";
  return null;
}

export function backTo(base: string, redirectUri: string, state: string | undefined, out: Record<string, string>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries({ ...out, ...(state ? { state } : {}), iss: base })) u.searchParams.set(k, v);
  return u.toString();
}

/** 허락을 받아 간 앱이 맞는지: 처음에 보낸 값(challenge)의 원본(verifier)을 가지고 있어야 합니다. */
export function pkceOk(verifier: string, challenge: string): boolean {
  if (!VERIFIER.test(verifier)) return false;
  const a = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ── 출입증 갱신 ─────────────────────────────────────────
export const REUSE_GRACE_MS = 60_000;

/**
 * 갱신용 출입증은 한 번 쓰면 새것으로 바뀝니다. 응답이 끊겨 바로 다시 보낸 것은 받아 주고,
 * 한참 뒤에 옛것이 또 오면 누가 훔쳐 쓴 것으로 보고 연결을 끊습니다.
 */
export function refreshPlan(t: { expiresAt: Date; usedAt: Date | null }, now = new Date()): "ok" | "expired" | "stolen" {
  if (t.usedAt && now.getTime() - t.usedAt.getTime() > REUSE_GRACE_MS) return "stolen";
  return t.expiresAt <= now ? "expired" : "ok";
}

/** AI_CONNECT: all이면 모두, 아니면 적힌 회원 번호만 */
export function connectOpenFor(userId: string, value = process.env.AI_CONNECT): boolean {
  const ids = (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return ids.includes("all") || ids.includes(userId);
}
