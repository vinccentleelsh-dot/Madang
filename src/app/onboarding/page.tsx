import { redirect } from "next/navigation";
import { Header } from "@/components/ui";
import { getHome, requireUser } from "@/lib/auth";
import { OnboardingForm } from "./OnboardingForm";

export default async function OnboardingPage() {
  const user = await requireUser();
  if (await getHome(user.id)) redirect("/home");
  return (
    <>
      <Header title="1분이면 시작해요" />
      <OnboardingForm />
    </>
  );
}
