import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createSession, getHome, getUser } from "@/lib/auth";
import { OAUTH_COOKIE, callbackUrl, isProvider, providerConfig } from "@/lib/oauth";
import { fetchProfile, signInWithProfile } from "@/lib/socialAuth";

type Saved = { p: string; s: string; v: string; n: string | null };

/** 구글·카카오에서 돌아오는 곳. 코드 → 프로필 → 마당 계정 연결 → 세션 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) redirect("/login");
  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.delete({ name: OAUTH_COOKIE, path: "/auth" });

  const current = await getUser();
  const fail = (code: string) => (current ? `/my?error=${code}` : `/login?error=${code}`);

  if (q.get("error")) redirect(fail("cancel"));

  let saved: Saved | null = null;
  try {
    saved = raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    saved = null;
  }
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
  if (!(await getHome(result.userId))) redirect("/onboarding");
  redirect(saved.n ?? "/home");
}
