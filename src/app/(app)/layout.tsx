import { BottomNav, SideNav } from "@/components/AppNav";
import { getUser } from "@/lib/auth";
import { getMembership } from "@/lib/complex";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const m = user ? await getMembership(user.id) : null;
  return (
    <>
      <SideNav complex={Boolean(m)} />
      <div className="pb-28 pc:pb-16 pc:pl-60">
        <div className="app-page pc:px-4">{children}</div>
      </div>
      <BottomNav complex={Boolean(m)} />
    </>
  );
}
