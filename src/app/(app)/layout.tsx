import { BottomNav, TopNav } from "@/components/AppNav";
import { PushSync } from "@/components/PushSync";
import { getSessionId, getUser } from "@/lib/auth";
import { getMembership } from "@/lib/complex";
import { unreadNotifications } from "@/lib/unread";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const [m, unread] = user ? await Promise.all([getMembership(user.id), unreadNotifications(user.id)]) : [null, { count: 0, latest: null }];
  const session = user && (await getSessionId());
  return (
    <>
      {user && session && <PushSync userId={user.id} session={session.slice(0, 12)} />}
      <TopNav complex={Boolean(m)} unread={unread} />
      <div className="pb-24">
        <div className="app-page pc:px-4">{children}</div>
      </div>
      <BottomNav complex={Boolean(m)} />
    </>
  );
}
