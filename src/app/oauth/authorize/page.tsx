import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Header, Empty, Notice } from "@/components/ui";
import { findClient } from "@/lib/aiConnect";
import { backTo, connectOpenFor, isLoopback, redirectAllowed, requestError, type AuthParams } from "@/lib/aiOauth";
import { getHome, getUser } from "@/lib/auth";
import { withNext } from "@/lib/oauth";
import { siteBase } from "@/lib/util";
import { ConsentForm } from "./ConsentForm";

export const metadata: Metadata = { title: "AI 연결 · 마당", robots: { index: false } };

/** AI 앱이 "이 사람의 마당을 봐도 되나요?" 하고 보내는 화면. 볼 수 있는 것을 이용자가 고릅니다. */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = Object.fromEntries(Object.entries(await searchParams).filter(([, v]) => typeof v === "string")) as AuthParams;
  const base = siteBase();
  const client = await findClient(p.client_id);
  // 누구인지 모르는 앱에는 오류도 돌려보내지 않고 여기서 멈춥니다
  if (!client || !p.redirect_uri || !redirectAllowed(client, p.redirect_uri)) {
    return (
      <Shell>
        <Empty art="shield" title="확인되지 않은 앱이에요" action={{ href: "/home", label: "마당으로" }}>
          지금은 Claude만 연결할 수 있어요. 다른 곳에서 받은 링크라면 닫아 주세요.
        </Empty>
      </Shell>
    );
  }
  const bad = requestError(base, p);
  if (bad) redirect(backTo(base, p.redirect_uri, p.state, { error: bad }));

  const here = `/oauth/authorize?${new URLSearchParams(p as Record<string, string>)}`;
  const user = await getUser();
  if (!user) redirect(withNext("/login", here));
  const home = await getHome(user.id);
  if (!home) redirect(withNext("/onboarding", here));

  if (!connectOpenFor(user.id)) {
    return (
      <Shell>
        <Empty art="shield" title="아직 준비 중이에요" action={{ href: "/home", label: "마당으로" }}>
          AI 연결은 몇몇 계정에서 먼저 써 보고 있어요. 모두에게 열리면 알려 드릴게요.
        </Empty>
      </Shell>
    );
  }

  return (
    <Shell>
      <div>
        <h2 className="font-display text-[24px] font-extrabold leading-snug">{client.name}에게 내 마당을 보여 줄까요?</h2>
        <p className="mt-2 text-[15px] text-mute">
          {user.nickname}님의 &lsquo;{home.name}&rsquo;이에요. {client.name}가 볼 수 있는 것을 골라 주세요.
        </p>
      </div>
      <ConsentForm params={p as Record<string, string>} clientName={client.name} />
      <Notice>
        도면, 집 주소, 이메일, 단지 세대 명단과 장부, 이웃과 나눈 글은 보여 주지 않아요. 고른 내용은 {client.name} 대화에 들어가고, 그 뒤에는 {client.name}의
        개인정보 규칙을 따라요. 연결은 내 집 &gt; 내 AI 연결에서 언제든 끊을 수 있어요.
      </Notice>
      <p className="text-center text-[13px] text-mute">
        {isLoopback(p.redirect_uri) ? "허락하면 이 컴퓨터에서 실행 중인 프로그램으로 돌아가요." : `허락한 뒤 돌아갈 곳: ${new URL(p.redirect_uri).host}`}
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pc:mx-auto pc:max-w-[560px] pc:pb-16">
      <Header title="AI 연결" />
      <main className="reveal space-y-5 p-5">{children}</main>
    </div>
  );
}
