/**
 * 구글·카카오 로그인 (OAuth 2.0 인가 코드 방식).
 * 외부 라이브러리 없이 주소 만들기 → 코드 교환 → 프로필 읽기만 합니다.
 * 이 파일은 순수 함수만 두어 테스트할 수 있게 하고, 계정 연결은 socialAuth.ts에서 합니다.
 */

/** 로그인하러 나갔다 돌아올 때까지 state·PKCE 값을 담는 쿠키 */
export const OAUTH_COOKIE = "madang_oauth";

export const PROVIDERS = ["google", "kakao"] as const;
export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_LABEL: Record<Provider, string> = { google: "구글", kakao: "카카오" };

export function isProvider(v: string): v is Provider {
  return (PROVIDERS as readonly string[]).includes(v);
}

type Env = Record<string, string | undefined>;

export type ProviderConfig = { clientId: string; clientSecret?: string };

/** 키가 없으면 null: 그 버튼은 화면에 나오지 않습니다. */
export function providerConfig(p: Provider, env: Env = process.env): ProviderConfig | null {
  if (p === "google") {
    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }
  // 카카오는 주소 검색에 쓰는 REST API 키를 그대로 씁니다. 로그인 전용 키를 따로 줄 수도 있어요.
  const clientId = (env.KAKAO_LOGIN_KEY || env.KAKAO_REST_KEY)?.trim();
  if (!clientId) return null;
  const clientSecret = env.KAKAO_CLIENT_SECRET?.trim() || undefined;
  return { clientId, clientSecret };
}

export function enabledProviders(env: Env = process.env): Provider[] {
  // 카카오 REST 키는 주소 검색용으로 이미 있을 수 있으니, 로그인은 KAKAO_LOGIN=on 일 때만 켭니다.
  return PROVIDERS.filter((p) => providerConfig(p, env) && (p !== "kakao" || kakaoLoginOn(env)));
}

function kakaoLoginOn(env: Env) {
  return Boolean(env.KAKAO_LOGIN_KEY?.trim() || env.KAKAO_CLIENT_SECRET?.trim() || env.KAKAO_LOGIN === "on");
}

export function callbackUrl(origin: string, p: Provider) {
  return `${origin.replace(/\/$/, "")}/auth/${p}/callback`;
}

export function authorizeUrl(
  p: Provider,
  cfg: ProviderConfig,
  o: { redirectUri: string; state: string; codeChallenge?: string; scope?: string },
): string {
  if (p === "google") {
    const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    u.search = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: o.redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state: o.state,
      prompt: "select_account",
      ...(o.codeChallenge ? { code_challenge: o.codeChallenge, code_challenge_method: "S256" } : {}),
    }).toString();
    return u.toString();
  }
  const u = new URL("https://kauth.kakao.com/oauth/authorize");
  u.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: o.redirectUri,
    response_type: "code",
    state: o.state,
    // 로그인에는 비워 둡니다. 이미 동의한 항목이면 카카오가 묻지 않고 바로 돌려보냅니다.
    ...(o.scope ? { scope: o.scope } : {}),
  }).toString();
  return u.toString();
}

export const TOKEN_URL: Record<Provider, string> = {
  google: "https://oauth2.googleapis.com/token",
  kakao: "https://kauth.kakao.com/oauth/token",
};

export const PROFILE_URL: Record<Provider, string> = {
  google: "https://openidconnect.googleapis.com/v1/userinfo",
  kakao: "https://kapi.kakao.com/v2/user/me",
};

export function tokenRequestBody(
  p: Provider,
  cfg: ProviderConfig,
  o: { code: string; redirectUri: string; codeVerifier?: string },
): URLSearchParams {
  const b = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: cfg.clientId,
    redirect_uri: o.redirectUri,
    code: o.code,
  });
  if (cfg.clientSecret) b.set("client_secret", cfg.clientSecret);
  if (p === "google" && o.codeVerifier) b.set("code_verifier", o.codeVerifier);
  return b;
}

/** 서비스가 알려 준 사람 정보. 이메일은 '확인된' 것만 담습니다. */
export type SocialProfile = {
  provider: Provider;
  id: string;
  email: string | null;
  name: string | null;
};

export function parseProfile(p: Provider, raw: unknown): SocialProfile | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (p === "google") {
    const sub = typeof r.sub === "string" ? r.sub : null;
    if (!sub) return null;
    const verified = r.email_verified === true || r.email_verified === "true";
    const email = verified && typeof r.email === "string" ? r.email.trim().toLowerCase() : null;
    const name = typeof r.name === "string" ? r.name : typeof r.given_name === "string" ? r.given_name : null;
    return { provider: p, id: sub, email, name: cleanName(name) };
  }
  const id = typeof r.id === "number" || typeof r.id === "string" ? String(r.id) : null;
  if (!id) return null;
  const acc = (r.kakao_account ?? {}) as Record<string, unknown>;
  const prof = (acc.profile ?? {}) as Record<string, unknown>;
  const props = (r.properties ?? {}) as Record<string, unknown>;
  const email =
    acc.is_email_valid === true && acc.is_email_verified === true && typeof acc.email === "string"
      ? acc.email.trim().toLowerCase()
      : null;
  const name = typeof prof.nickname === "string" ? prof.nickname : typeof props.nickname === "string" ? props.nickname : null;
  return { provider: p, id, email, name: cleanName(name) };
}

/** 가입 때 쓰는 이웃 이름: 앞뒤 공백 정리, 20자까지 */
export function cleanName(name: string | null | undefined): string | null {
  const n = (name ?? "").replace(/\s+/g, " ").trim();
  return n ? [...n].slice(0, 20).join("") : null;
}

/** 로그인 뒤 돌아갈 곳은 우리 사이트 안 경로만 허용합니다. */
export function safeNext(next: string | null | undefined): string | null {
  // 브라우저는 주소 속 줄바꿈·탭을 빼고 읽어서, "/\t/evil.com"도 밖으로 나갑니다
  if (!next || next.length > 1500 || !/^\/(?![/\\])[^\u0000-\u001f\\]*$/.test(next)) return null;
  return next;
}

/** 돌아갈 곳을 붙인 주소 */
export const withNext = (path: string, next: string | null | undefined) => {
  const n = safeNext(next);
  return n ? `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(n)}` : path;
};

/**
 * 확인된 이메일이 이미 있는 계정과 같을 때 어떻게 할지.
 * 비밀번호 가입은 이메일이 본인 것인지 확인하지 않으므로, 남이 미리 만들어 둔 계정일 수 있습니다.
 * - link: 이메일을 확인하고 만든 계정이라 그대로 잇기
 * - claim: 이메일 주인이 넘겨받기. 예전 비밀번호와 로그인, AI 연결을 끊습니다
 * - refuse: 다른 소셜 계정까지 붙어 있으면 누구 것인지 알 수 없어, 그 계정으로 로그인해서 연결하게 합니다
 */
export const sameEmailPlan = (o: { hasPassword: boolean; otherLinks: number }): "link" | "claim" | "refuse" =>
  !o.hasPassword ? "link" : o.otherLinks === 0 ? "claim" : "refuse";

export const LOGIN_ERRORS: Record<string, string> = {
  cancel: "로그인을 취소했어요.",
  state: "로그인 시간이 지났어요. 다시 눌러 주세요.",
  failed: "로그인 중 문제가 생겼어요. 잠시 뒤 다시 해 주세요.",
  off: "이 로그인은 아직 준비 중이에요.",
  exists: "같은 이메일로 만든 계정이 이미 있어요. 쓰던 방법으로 로그인한 뒤 내 집 > 로그인 방법에서 연결해 주세요.",
  taken: "이 계정은 이미 다른 마당 계정에 연결되어 있어요.",
};
