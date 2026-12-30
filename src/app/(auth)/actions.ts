"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, destroySession, getHome, hashPassword, verifyPassword } from "@/lib/auth";
import { safeNext, withNext } from "@/lib/oauth";
import { clearHits, clientIp, hit } from "@/lib/rateLimit";
import { emailColumns, findUserByEmail } from "@/lib/userEmail";

const MIN = 60_000;

export type FormState = { error?: string } | undefined;

const SignUp = z.object({
  email: z.string().trim().toLowerCase().email("이메일 형식을 확인해 주세요"),
  password: z.string().min(8, "비밀번호는 8자 이상이에요"),
  nickname: z.string().trim().min(1, "이웃에게 보일 이름을 적어 주세요").max(20, "이름은 20자까지예요"),
});

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = SignUp.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, nickname } = parsed.data;
  if (!(await hit(`signup:${await clientIp()}`, 20, 60 * MIN))) return { error: "가입을 너무 여러 번 했어요. 1시간 뒤에 다시 해 주세요." };
  const db = await getDb();
  const exists = await findUserByEmail(email);
  if (exists) return { error: "이미 가입한 이메일이에요. 로그인해 주세요." };
  const [user] = await db
    .insert(schema.users)
    .values({ ...emailColumns(email), nickname, passwordHash: await hashPassword(password) })
    .returning();
  await createSession(user.id);
  redirect(withNext("/onboarding", String(fd.get("next") ?? "")));
}

/**
 * 비밀번호를 맞춰 보기 전에 먼저 셉니다. 맞으면 이 기기의 횟수는 지웁니다.
 * 계정 전체와 접속한 곳 전체도 넉넉하게 세어, 여러 곳에서 나눠 시도하거나 여러 계정을 훑는 것을 막습니다.
 */
async function tooMany(email: string, pair: string, ip: string): Promise<boolean> {
  const ok = await Promise.all([hit(pair, 5, 15 * MIN), hit(`login-email:${email}`, 50, 60 * MIN), hit(`login-ip:${ip}`, 60, 60 * MIN)]);
  return ok.includes(false);
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const ip = await clientIp();
  const pair = `login:${email}:${ip}`;
  if (await tooMany(email, pair, ip)) return { error: "로그인을 여러 번 시도해서 잠시 막아 뒀어요. 15분 뒤에 다시 해 주세요." };
  const user = await findUserByEmail(email);
  if (user && !user.passwordHash) {
    return { error: "구글이나 카카오로 로그인하는 계정이에요. 위의 버튼을 눌러 주세요." };
  }
  if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "이메일 또는 비밀번호가 맞지 않아요" };
  }
  await clearHits(pair);
  await createSession(user.id);
  const home = await getHome(user.id);
  const next = safeNext(String(fd.get("next") ?? ""));
  redirect(home ? (next ?? "/home") : withNext("/onboarding", next));
}

export async function logout() {
  await destroySession();
  redirect("/");
}
