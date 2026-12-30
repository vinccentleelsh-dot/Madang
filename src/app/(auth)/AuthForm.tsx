"use client";

import Link from "next/link";
import { useActionState } from "react";
import { withNext } from "@/lib/oauth";
import { login, signup, type FormState } from "./actions";

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next?: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? login : signup, undefined);
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {mode === "signup" && (
        <div>
          <label className="label" htmlFor="nickname">이웃에게 보일 이름</label>
          <input id="nickname" name="nickname" className="input" placeholder="예: 흰둥이네" required maxLength={20} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">이메일</label>
        <input id="email" name="email" type="email" className="input" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">비밀번호{mode === "signup" && " (8자 이상)"}</label>
        <input
          id="password"
          name="password"
          type="password"
          className="input"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={mode === "signup" ? 8 : undefined}
          required
        />
      </div>
      {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "잠시만요…" : mode === "login" ? "로그인" : "가입하고 집 등록하기"}
      </button>
      <p className="text-center text-[14px] text-mute">
        {mode === "login" ? (
          <>처음이세요? <Link href={withNext("/signup", next)} className="font-semibold text-ink">1분 가입</Link></>
        ) : (
          <>이미 가입했어요 · <Link href={withNext("/login", next)} className="font-semibold text-ink">로그인</Link></>
        )}
      </p>
    </form>
  );
}
