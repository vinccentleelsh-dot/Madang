"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, destroySession, getHome, hashPassword, verifyPassword } from "@/lib/auth";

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
  const db = await getDb();
  const exists = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (exists.length) return { error: "이미 가입한 이메일이에요. 로그인해 주세요." };
  const [user] = await db
    .insert(schema.users)
    .values({ email, nickname, passwordHash: await hashPassword(password) })
    .returning();
  await createSession(user.id);
  redirect("/onboarding");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (user && !user.passwordHash) {
    return { error: "구글이나 카카오로 가입한 계정이에요. 위의 버튼으로 로그인해 주세요." };
  }
  if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "이메일 또는 비밀번호가 맞지 않아요" };
  }
  await createSession(user.id);
  const home = await getHome(user.id);
  redirect(home ? "/home" : "/onboarding");
}

export async function logout() {
  await destroySession();
  redirect("/");
}
