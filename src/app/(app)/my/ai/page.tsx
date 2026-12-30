import { ConfirmButton } from "@/components/ConfirmButton";
import { CopyButton } from "@/components/CopyButton";
import { Empty, Header, Notice, PC_COL, PC_SPLIT } from "@/components/ui";
import { myConnections } from "@/lib/aiConnect";
import { GRANTS } from "@/lib/aiGrants";
import { connectOpenFor, mcpUrl } from "@/lib/aiOauth";
import { requireHome } from "@/lib/auth";
import { ago, cn, shortDate, siteBase } from "@/lib/util";
import { disconnectAi } from "./actions";

const STEPS: React.ReactNode[] = [
  <>PC에서 <a key="a" href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer" className="font-semibold underline">Claude의 커넥터 화면</a>을 열고 로그인해요.</>,
  "추가(+ Add)를 누르고 커스텀 커넥터 추가(Add custom connector)를 골라요.",
  "위에서 복사한 연결 주소를 붙여 넣고 계속(Continue)을 눌러요.",
  "이름을 마당으로 적고, 로그인 방식(Sign-in method)이 OAuth인지 본 뒤 추가(Add)를 눌러요. 다른 칸은 그대로 둬요.",
  "연결(Connect)을 누르면 마당이 열려요. 보여 줄 것을 고르고 연결하기를 눌러요.",
  "Claude 대화창 왼쪽 아래 +를 누르고 커넥터(Connectors)에서 마당을 켜요. 한 번 연결하면 휴대폰 앱에서도 쓸 수 있어요.",
];
const ASKS = ["거실 전구 뭐 샀었지? 같은 걸로 다시 사게 모델 알려 줘", "이번 달에 집에서 할 일 중에 급한 것부터 정리해 줘", "오늘 보일러 순환펌프 갈았어. 25만 원 들었다고 기록해 줘"];

export default async function MyAiPage() {
  const { user } = await requireHome();
  if (!connectOpenFor(user.id)) {
    return (
      <>
        <Header title="내 AI 연결" back="/my" />
        <main className="reveal space-y-4 p-4">
          <Empty art="chat" title="아직 준비 중이에요">내가 쓰는 AI에게 물어보면 마당 기록을 찾아 주는 기능이에요. 몇몇 계정에서 먼저 써 보고 있어요.</Empty>
          <section className="card space-y-3 p-5">
            <p className="font-bold">내 회원 번호</p>
            <p className="text-[14px] text-mute">마당을 운영하는 분이 먼저 써 볼 계정을 정할 때 쓰는 번호예요. 이 번호만으로는 로그인할 수 없어요.</p>
            <code className="block break-all rounded-xl bg-sand p-3 font-mono text-[13px]">{user.id}</code>
            <CopyButton text={user.id} label="번호 복사" className="btn-ghost w-full" />
          </section>
        </main>
      </>
    );
  }

  const { list, calls } = await myConnections(user.id);
  const address = mcpUrl(siteBase());
  return (
    <>
      <Header title="내 AI 연결" back="/my" />
      <main className={PC_SPLIT}>
        <div className={cn(PC_COL, "space-y-5")}>
          <section>
            <h2 className="section-title mb-2">연결된 AI</h2>
            {list.length === 0 ? (
              <Empty art="chat" title="아직 연결한 AI가 없어요">Claude에 연결하면, 물어볼 때마다 마당 기록을 찾아 답해 줘요.</Empty>
            ) : (
              <ul className="card divide-y divide-line">
                {list.map((c) => (
                  <li key={c.id} className="flex items-start gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{c.clientName}</p>
                      <p className="text-[13px] text-mute">{GRANTS.filter((g) => c.grants.includes(g.value)).map((g) => g.label).join(" · ")}</p>
                      <p className="text-[13px] text-mute">
                        {shortDate(c.createdAt)} 연결 · {c.lastUsedAt ? `${ago(c.lastUsedAt)} 사용` : "아직 쓰지 않음"}
                      </p>
                    </div>
                    <form action={disconnectAi.bind(null, c.id)}>
                      <ConfirmButton message={`${c.clientName} 연결을 끊을까요?\n이제 마당 기록을 볼 수 없고, 아래 사용 기록도 함께 지워져요.`} pendingText="끊는 중…">
                        연결 끊기
                      </ConfirmButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {list.length > 0 && <p className="mt-2 text-[13px] text-mute">보여 줄 것을 바꾸려면 연결을 끊고 Claude에서 다시 연결해 주세요.</p>}
          </section>

          {calls.length > 0 && (
            <section>
              <h2 className="section-title mb-2">AI가 최근에 한 일</h2>
              <ul className="card divide-y divide-line text-[14px]">
                {calls.map((x) => (
                  <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1 truncate">{x.what}</span>
                    <span className="shrink-0 text-[12px] text-mute">{x.client} · {ago(x.at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className={cn(PC_COL, "space-y-5")}>
          <section className="card space-y-3 p-5">
            <h2 className="font-bold">Claude에 연결하기</h2>
            <code className="block break-all rounded-xl bg-sand p-3 font-mono text-[13px]">{address}</code>
            <CopyButton text={address} label="연결 주소 복사" />
            <ol className="space-y-2.5 pt-1 text-[14px]">
              {STEPS.map((s, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-sand text-[12px] font-bold">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="card space-y-2 p-5">
            <h2 className="font-bold">이렇게 물어보세요</h2>
            <ul className="space-y-1.5 text-[14px] text-mute">
              {ASKS.map((a) => <li key={a}>&ldquo;{a}&rdquo;</li>)}
            </ul>
          </section>
          <Notice>도면, 집 주소, 이메일, 단지 세대 명단과 장부, 이웃과 나눈 글은 AI가 볼 수 없어요. AI는 기록을 더할 수만 있고 지우거나 고치지는 못해요.</Notice>
        </div>
      </main>
    </>
  );
}
