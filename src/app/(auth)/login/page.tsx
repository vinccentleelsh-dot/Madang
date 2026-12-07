import { AuthForm } from "../AuthForm";
import { Header } from "@/components/ui";

export default function LoginPage() {
  return (
    <>
      <Header title="로그인" back="/" />
      <main className="p-5">
        <AuthForm mode="login" />
      </main>
    </>
  );
}
