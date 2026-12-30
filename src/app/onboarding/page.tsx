import { redirect } from "next/navigation";
import { Header } from "@/components/ui";
import { getHome, requireUser } from "@/lib/auth";
import { safeNext } from "@/lib/oauth";
import { OnboardingForm } from "./OnboardingForm";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const user = await requireUser();
  if (await getHome(user.id)) redirect(next ?? "/home");
  return (
    <>
      <Header title="1분이면 시작해요" />
      <OnboardingForm next={next} />
    </>
  );
}
