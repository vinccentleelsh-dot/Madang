import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PROFILE_URL, TOKEN_URL, sameEmailPlan, tokenRequestBody, parseProfile, type Provider, type ProviderConfig, type SocialProfile } from "./oauth";
import { emailColumns, findUserByEmail } from "./userEmail";

type CodeInput = { code: string; redirectUri: string; codeVerifier?: string };

/** 인가 코드를 액세스 토큰으로 바꿉니다. 토큰은 저장하지 않고 그 요청에서만 씁니다. 실패하면 null. */
export async function exchangeCode(p: Provider, cfg: ProviderConfig, o: CodeInput): Promise<string | null> {
  const tokenRes = await fetch(TOKEN_URL[p], {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: tokenRequestBody(p, cfg, o),
    cache: "no-store",
  });
  if (!tokenRes.ok) {
    console.error(`[oauth] ${p} token ${tokenRes.status}`, (await tokenRes.text()).slice(0, 300));
    return null;
  }
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  return access_token ?? null;
}

/** 인가 코드를 토큰으로 바꾸고 프로필을 읽습니다. 실패하면 null. */
export async function fetchProfile(p: Provider, cfg: ProviderConfig, o: CodeInput): Promise<SocialProfile | null> {
  const access_token = await exchangeCode(p, cfg, o);
  if (!access_token) return null;
  const profRes = await fetch(PROFILE_URL[p], {
    headers: { Authorization: `Bearer ${access_token}` },
    cache: "no-store",
  });
  if (!profRes.ok) {
    console.error(`[oauth] ${p} profile ${profRes.status}`);
    return null;
  }
  return parseProfile(p, await profRes.json());
}

export type SignInResult = { userId: string; isNew: boolean } | { error: "taken" | "exists" };

/**
 * 소셜 계정으로 들어온 사람을 마당 사용자와 잇습니다.
 * 1) 이미 연결된 계정이면 그 사용자
 * 2) 로그인한 채로 '연결하기'를 눌렀으면 지금 사용자에 연결
 * 3) 확인된 이메일이 기존 가입자와 같으면 그 사용자에 연결 (비밀번호 가입이면 이메일 주인이 넘겨받음, sameEmailPlan)
 * 4) 아니면 새로 가입
 */
export async function signInWithProfile(profile: SocialProfile, currentUserId: string | null): Promise<SignInResult> {
  const db = await getDb();
  const [linked] = await db
    .select({ userId: schema.oauthAccounts.userId })
    .from(schema.oauthAccounts)
    .where(and(eq(schema.oauthAccounts.provider, profile.provider), eq(schema.oauthAccounts.providerUserId, profile.id)))
    .limit(1);
  if (linked) {
    if (currentUserId && linked.userId !== currentUserId) return { error: "taken" };
    return { userId: linked.userId, isNew: false };
  }

  const link = (userId: string) =>
    db.insert(schema.oauthAccounts).values({ userId, provider: profile.provider, providerUserId: profile.id });

  if (currentUserId) {
    await link(currentUserId);
    return { userId: currentUserId, isNew: false };
  }

  if (profile.email) {
    const same = await findUserByEmail(profile.email);
    if (same) {
      const others = await db.select({ id: schema.oauthAccounts.id }).from(schema.oauthAccounts).where(eq(schema.oauthAccounts.userId, same.id));
      const plan = sameEmailPlan({ hasPassword: Boolean(same.passwordHash), otherLinks: others.length });
      if (plan === "refuse") return { error: "exists" };
      if (plan === "claim") {
        await db.update(schema.users).set({ passwordHash: null }).where(eq(schema.users.id, same.id));
        await db.delete(schema.sessions).where(eq(schema.sessions.userId, same.id));
        await db.delete(schema.aiCodes).where(eq(schema.aiCodes.userId, same.id));
        await db.delete(schema.aiConnections).where(eq(schema.aiConnections.userId, same.id));
      }
      await link(same.id);
      return { userId: same.id, isNew: false };
    }
  }

  const [user] = await db
    .insert(schema.users)
    .values({ ...emailColumns(profile.email), nickname: profile.name ?? "마당 이웃", passwordHash: null })
    .returning({ id: schema.users.id });
  await link(user.id);
  return { userId: user.id, isNew: true };
}

export async function linkedProviders(userId: string): Promise<Provider[]> {
  const db = await getDb();
  const rows = await db
    .select({ provider: schema.oauthAccounts.provider })
    .from(schema.oauthAccounts)
    .where(eq(schema.oauthAccounts.userId, userId));
  return rows.map((r) => r.provider as Provider);
}
