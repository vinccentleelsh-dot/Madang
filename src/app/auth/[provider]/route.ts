import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { OAUTH_COOKIE, authorizeUrl, callbackUrl, enabledProviders, isProvider, providerConfig, safeNext } from "@/lib/oauth";

/** /auth/google, /auth/kakao → 각 서비스의 로그인 화면으로 보냅니다. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) redirect("/login");
  const cfg = providerConfig(provider);
  if (!cfg || !enabledProviders().includes(provider)) redirect("/login?error=off");

  const state = randomBytes(16).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const next = safeNext(req.nextUrl.searchParams.get("next"));

  (await cookies()).set(OAUTH_COOKIE, JSON.stringify({ p: provider, s: state, v: verifier, n: next }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/auth",
    maxAge: 600,
  });

  redirect(
    authorizeUrl(provider, cfg, {
      redirectUri: callbackUrl(req.nextUrl.origin, provider),
      state,
      codeChallenge: provider === "google" ? challenge : undefined,
    }),
  );
}
