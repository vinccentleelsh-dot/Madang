import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createSession, getHome, getUser, requireHome } from "@/lib/auth";
import { OAUTH_COOKIE, callbackUrl, isProvider, providerConfig, withNext } from "@/lib/oauth";
import { sendMemo, type MemoResult } from "@/lib/kakaoMessage";
import { openCard } from "@/lib/shareCard";
import { exchangeCode, fetchProfile, signInWithProfile } from "@/lib/socialAuth";

type Saved = { p: string; s: string; v: string; n: string | null; c?: string | null };

/** 구글·카카오에서 돌아오는 곳. 코드 → 프로필 → 마당 계정 연결 → 세션 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) redirect("/login");
  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.delete({ name: OAUTH_COOKIE, path: "/auth" });

  let saved: Saved | null = null;
  try {
    saved = raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    saved = null;
  }
  if (provider === "kakao" && saved?.c) return sendCard(req, saved, saved.c);

  const current = await getUser();
  const fail = (code: string) => (current ? `/my?error=${code}` : `/login?error=${code}`);

  if (q.get("error")) redirect(fail("cancel"));
  const code = q.get("code");
  if (!saved || saved.p !== provider || !code || q.get("state") !== saved.s) redirect(fail("state"));

  const cfg = providerConfig(provider);
  if (!cfg) redirect(fail("off"));

  let result: Awaited<ReturnType<typeof signInWithProfile>> | null = null;
  try {
    const profile = await fetchProfile(provider, cfg, {
      code,
      redirectUri: callbackUrl(req.nextUrl.origin, provider),
      codeVerifier: saved.v,
    });
    if (profile) result = await signInWithProfile(profile, current?.id ?? null);
  } catch (e) {
    console.error(`[oauth] ${provider} callback`, e instanceof Error ? e.message : e);
  }
  if (!result) redirect(fail("failed"));
  if ("error" in result) redirect(fail(result.error));

  if (current) redirect(`/my?linked=${provider}`);
  await createSession(result.userId);
  if (!(await getHome(result.userId))) redirect(withNext("/onboarding", saved.n));
  redirect(saved.n ?? "/home");
}

/** '나에게 보내기' 동의를 받고 돌아온 경우: 로그인·계정 연결은 건드리지 않고 메시지만 보냅니다. */
async function sendCard(req: NextRequest, saved: Saved, token: string): Promise<never> {
  const q = req.nextUrl.searchParams;
  const done = (r: MemoResult | "cancel" | "state") => `/my/card?token=${encodeURIComponent(token)}&kakao=${r}`;
  const { home } = await requireHome();
  if (saved.p !== "kakao" || q.get("state") !== saved.s) redirect(done("state"));
  if (q.get("error")) redirect(done("cancel"));
  const code = q.get("code");
  const cfg = providerConfig("kakao");
  const open = await openCard(home, token);
  if (!code || !cfg || !open) redirect(done("failed"));

  let result: MemoResult = "failed";
  try {
    const access = await exchangeCode("kakao", cfg, { code, redirectUri: callbackUrl(req.nextUrl.origin, "kakao") });
    if (access) result = await sendMemo(access, open.message, open.url);
  } catch (e) {
    console.error("[kakao] memo", e instanceof Error ? e.message : e);
  }
  redirect(done(result));
}
