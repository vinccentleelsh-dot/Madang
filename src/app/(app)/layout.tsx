import { BottomNav } from "@/components/BottomNav";
import { getUser } from "@/lib/auth";
import { getMembership } from "@/lib/complex";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const m = user ? await getMembership(user.id) : null;
  return (
    <>
      <div className="pb-24">{children}</div>
      <BottomNav complex={Boolean(m)} />
    </>
  );
}
