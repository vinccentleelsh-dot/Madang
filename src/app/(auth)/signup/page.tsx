import { connection } from "next/server";
import Link from "next/link";
import { AuthForm } from "../AuthForm";
import { OrDivider, SocialButtons } from "../SocialButtons";
import { Header } from "@/components/ui";
import { enabledProviders, safeNext } from "@/lib/oauth";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  await connection(); // 키를 넣고 다시 배포하지 않아도 버튼이 보이도록 요청 때 읽음
  const providers = enabledProviders();
  return (
    <>
      <Header title="1분 가입" back="/" />
      <main className="reveal space-y-5 p-5">
        <p className="text-[15px] text-mute">가입 뒤엔 집 주소와 형태만 고르면 바로 시작해요.</p>
        <SocialButtons providers={providers} next={next} />
        {providers.length > 0 && <OrDivider />}
        <AuthForm mode="signup" next={next} />
        <p className="text-center text-[13px] text-mute">
          가입하면 <Link href="/terms" className="underline">이용약관</Link>과 <Link href="/privacy" className="underline">개인정보처리방침</Link>에 동의하는 것으로 봐요.
        </p>
      </main>
    </>
  );
}
