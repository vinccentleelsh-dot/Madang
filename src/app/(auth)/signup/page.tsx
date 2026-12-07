import { AuthForm } from "../AuthForm";
import { Header } from "@/components/ui";

export default function SignupPage() {
  return (
    <>
      <Header title="1분 가입" back="/" />
      <main className="space-y-5 p-5">
        <p className="text-[15px] text-mute">가입 뒤엔 집 주소와 형태만 고르면 바로 시작해요.</p>
        <AuthForm mode="signup" />
      </main>
    </>
  );
}
