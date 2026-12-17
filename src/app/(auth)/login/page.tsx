import { AuthForm } from "../AuthForm";
import { OrDivider, SocialButtons } from "../SocialButtons";
import { Header } from "@/components/ui";
import { LOGIN_ERRORS, enabledProviders } from "@/lib/oauth";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const providers = enabledProviders();
  return (
    <>
      <Header title="로그인" back="/" />
      <main className="reveal space-y-5 p-5">
        {error && LOGIN_ERRORS[error] && <p className="rounded-xl bg-sand px-4 py-3 text-[14px] text-warn">{LOGIN_ERRORS[error]}</p>}
        <SocialButtons providers={providers} verb="로그인" />
        {providers.length > 0 && <OrDivider />}
        <AuthForm mode="login" />
      </main>
    </>
  );
}
