import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { STAGES, approvedMembers, fundBalances, fundName, requireMember } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { Badge, Header, Notice, PC_COL, PC_SPLIT, RADIO_CHIP } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { PhotoPicker } from "@/components/PhotoPicker";
import { cn, shortDate, todayKST, won } from "@/lib/util";
import { addQuote, castVote, chooseQuote, completeAgenda, decideAgenda, deleteQuote, openVote, setStage, updateAgendaBudget } from "../../actions";
import { BudgetFields } from "../BudgetFields";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Calculator, ScrollText, ThumbsDown, ThumbsUp, Vote } from "lucide-react";

export default async function AgendaPage({ params }: { params: Promise<{ id: string }> }) {
  const { home, complex, member, officer } = await requireMember();
  const { id } = await params;
  const db = await getDb();
  const [a] = await db.select().from(schema.complexAgendas).where(and(eq(schema.complexAgendas.id, id), eq(schema.complexAgendas.complexId, complex.id))).limit(1);
  if (!a) notFound();
  const [quotes, votes, balances, voters] = await Promise.all([
    db.select().from(schema.complexQuotes).where(eq(schema.complexQuotes.agendaId, id)).orderBy(asc(schema.complexQuotes.amount)),
    db.select().from(schema.complexVotes).where(eq(schema.complexVotes.agendaId, id)),
    fundBalances(complex),
    approvedMembers(complex.id, { residentsOnly: a.payers === "households" }),
  ]);

  // 예산 계산
  const shares = a.payers === "lots" ? complex.lots : complex.households;
  const shareLabel = a.payers === "lots" ? "필지" : "세대";
  const fund = balances.find((f) => f.key === a.fundKey);
  const cost = a.finalAmount ?? a.budget;
  const after = fund && cost != null ? fund.balance - cost : null;
  const perShare = cost && shares ? Math.ceil(cost / shares / 100) * 100 : null;
  const shortPerShare = after != null && after < 0 && shares ? Math.ceil(-after / shares / 100) * 100 : null;

  // 견적 비교: 모든 견적의 포함 항목을 모아 표로
  const items = [...new Set(quotes.flatMap((q) => q.includes.split(",").map((s) => s.trim()).filter(Boolean)))];
  const eligibleHomes = new Set(voters.map((v) => v.m.homeId));
  const yes = votes.filter((v) => v.choice === "yes").length;
  const no = votes.length - yes;
  const mine = votes.find((v) => v.homeId === home.id)?.choice;
  const canVote = a.stage === "voting" && (a.payers !== "households" || member.resident);

  return (
    <>
      <Header title="안건" back="/complex/agendas" />
      <main className={PC_SPLIT}>
        <div className={cn(PC_COL, "space-y-4")}>
        <article className="space-y-2">
          <Badge>{labelOf(STAGES, a.stage)}</Badge>
          <h2 className="text-[22px] font-display font-semibold leading-snug">{a.title}</h2>
          {a.body && <p className="whitespace-pre-wrap text-[16px] leading-relaxed">{a.body}</p>}
        </article>

        {(a.decidedAt || a.stage === "done") && (
          <section className="card space-y-1 bg-moss-50 p-4 ring-1 ring-moss-200">
            <p className="flex items-center gap-1.5 font-bold"><ScrollText size={17} strokeWidth={1.8} aria-hidden />결정 기록 · {shortDate(a.decidedAt)}</p>
            {a.votesYes != null && <p className="text-[15px]">찬성 {a.votesYes} · 반대 {a.votesNo ?? 0}</p>}
            <p className="whitespace-pre-wrap text-[15px]">{a.decision}</p>
            {a.stage === "done" && (
              <p className="text-[14px] text-mute">
                완료 · {a.finalAmount ? won(a.finalAmount) : "금액 미기록"}{a.vendor && ` · ${a.vendor}`}{a.warrantyUntil && ` · 보증 ${shortDate(a.warrantyUntil)}까지`}
              </p>
            )}
          </section>
        )}

        <section className="card space-y-2 p-4">
          <h3 className="flex items-center gap-1.5 font-bold"><Calculator size={17} strokeWidth={1.8} className="text-moss-600" aria-hidden />돈 계산</h3>
          {cost == null ? (
            <p className="text-[14px] text-mute">아직 금액이 없어요. 견적을 받으면 자동으로 계산해요.</p>
          ) : (
            <dl className="space-y-1.5 text-[15px]">
              <Row k={a.finalAmount ? "최종 금액" : "예상 비용"} v={won(cost)} strong />
              <Row k="어느 돈에서" v={a.fundKey ? fundName(complex, a.fundKey) : "미정"} />
              {fund && <Row k="지금 잔액 (장부 기준)" v={won(fund.balance)} />}
              {after != null && <Row k="쓰고 나면" v={won(after)} warn={after < 0} />}
              {perShare != null && <Row k={`${shareLabel}당 나누면`} v={`약 ${won(perShare)} (${shares}${shareLabel})`} />}
              {shortPerShare != null && <Row k={`모자라는 돈을 ${shareLabel}당`} v={`약 ${won(shortPerShare)} 더 내야 해요`} warn />}
            </dl>
          )}
          {!shares && <p className="text-[12px] text-mute">단지 설정에 입주 세대 수·전체 필지 수를 적으면 {shareLabel}당 금액이 나와요.</p>}
          {fund && fund.entries === 0 && <p className="text-[12px] text-mute">장부에 아직 기록이 없어 잔액이 0원으로 보여요. 관리비 장부에 이월 잔액을 넣어 주세요.</p>}
        </section>

        <section className="space-y-2">
          <h3 className="section-title">견적 비교 {quotes.length > 0 && `(${quotes.length}곳)`}</h3>
          {quotes.length > 0 && (
            <div className="card overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="border-b border-line text-left text-mute">
                    <th className="p-3 font-semibold">항목</th>
                    {quotes.map((q) => <th key={q.id} className={cn("p-3 font-semibold", q.chosen && "text-moss-700")}>{q.vendor}{q.chosen && " (선택)"}</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-line">
                    <td className="p-3 text-mute">금액</td>
                    {quotes.map((q) => <td key={q.id} className="p-3 font-bold">{won(q.amount)}</td>)}
                  </tr>
                  {items.map((it) => (
                    <tr key={it} className="border-b border-line">
                      <td className="p-3">{it}</td>
                      {quotes.map((q) => {
                        const has = q.includes.split(",").map((s) => s.trim()).includes(it);
                        return <td key={q.id} className={cn("p-3", !has && "font-bold text-warn")}>{has ? "포함" : "빠짐"}</td>;
                      })}
                    </tr>
                  ))}
                  {quotes.some((q) => q.note) && (
                    <tr>
                      <td className="p-3 text-mute">메모</td>
                      {quotes.map((q) => <td key={q.id} className="p-3 text-[13px] text-mute">{q.note}</td>)}
                    </tr>
                  )}
                  {officer && (
                    <tr>
                      <td />
                      {quotes.map((q) => (
                        <td key={q.id} className="space-y-1 p-3">
                          {!q.chosen && <form action={chooseQuote.bind(null, id, q.id)}><button className="text-[13px] font-semibold text-moss-700 underline">이 업체로</button></form>}
                          <form action={deleteQuote.bind(null, id, q.id)}><ConfirmButton className="text-[12px] text-mute underline" message="이 견적을 지울까요? 되돌릴 수 없어요.">지우기</ConfirmButton></form>
                        </td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {items.length > 0 && quotes.length > 1 && <p className="text-[12px] text-mute">&lsquo;빠짐&rsquo;은 그 업체 견적에 없는 항목이에요. 계약 전에 꼭 물어보세요.</p>}
          {officer && ["proposed", "quotes", "voting"].includes(a.stage) && (
            <details className="card p-4">
              <summary className="cursor-pointer font-semibold">+ 견적 추가</summary>
              <form action={addQuote.bind(null, id)} className="mt-3 space-y-3">
                <input name="vendor" className="input" placeholder="업체 이름" required />
                <input name="amount" inputMode="numeric" className="input" placeholder="금액 (원, VAT 포함)" required />
                <input name="includes" className="input" placeholder="포함 항목, 쉼표로 (철거, 기초, 도장, 폐기물)" />
                <input name="note" className="input" placeholder="메모 (보증 1년, 7월 단가 인상 예정)" />
                <SubmitButton className="btn-soft w-full">견적 추가</SubmitButton>
              </form>
            </details>
          )}
        </section>

        </div>

        {/* PC에서는 오른쪽 칸 */}
        <div className={cn(PC_COL, "space-y-4")}>
        <section className="card space-y-3 p-4">
          <h3 className="flex items-center gap-1.5 font-bold"><Vote size={17} strokeWidth={1.8} className="text-moss-600" aria-hidden />투표 · {a.payers === "lots" ? "필지(소유자)당" : "입주 세대당"} 한 표</h3>
          {a.stage === "voting" || votes.length > 0 ? (
            <p className="text-[15px]">찬성 {yes} · 반대 {no} · {eligibleHomes.size}{shareLabel === "필지" ? "곳" : "세대"} 중 {votes.length} 참여</p>
          ) : (
            <p className="text-[14px] text-mute">아직 투표 전이에요.</p>
          )}
          {canVote && (
            <div className="grid grid-cols-2 gap-2">
              <form action={castVote.bind(null, id, "yes")}><button className={cn("w-full", mine === "yes" ? "btn-primary" : "btn-ghost")}><ThumbsUp size={17} strokeWidth={1.9} aria-hidden />찬성</button></form>
              <form action={castVote.bind(null, id, "no")}><button className={cn("w-full", mine === "no" ? "btn-primary" : "btn-ghost")}><ThumbsDown size={17} strokeWidth={1.9} aria-hidden />반대</button></form>
            </div>
          )}
          {canVote && <p className="text-[12px] text-mute">{mine ? "우리 세대 투표가 들어갔어요. 마감 전에는 바꿀 수 있어요." : "세대 안에서 의견을 모아 한 분이 눌러 주세요."}</p>}
          {a.stage === "voting" && !canVote && <p className="text-[13px] text-mute">이 안건은 입주 세대가 나누어 내는 돈이라 입주 세대만 투표해요.</p>}
          {officer && ["proposed", "quotes"].includes(a.stage) && (
            <form action={openVote.bind(null, id)}><SubmitButton className="btn-primary w-full">투표 열기 (대상 세대에 알림)</SubmitButton></form>
          )}
          {officer && ["proposed", "quotes", "voting"].includes(a.stage) && (
            <details className="border-t border-line pt-3">
              <summary className="cursor-pointer text-[14px] font-semibold">{a.stage === "voting" ? "투표 마치고 결정 기록하기" : "회의에서 정했어요 (결정 기록)"}</summary>
              <form action={decideAgenda.bind(null, id)} className="mt-3 space-y-3">
                <div className="flex gap-2">
                  <label className={RADIO_CHIP}><input type="radio" name="result" value="approve" defaultChecked className="sr-only" />진행</label>
                  <label className={RADIO_CHIP}><input type="radio" name="result" value="reject" className="sr-only" />하지 않음</label>
                </div>
                <textarea name="decision" className="input min-h-20" placeholder="결정 내용 (예: 1,000만원 안으로 진행, 조합 600 + 입주민 400)" />
                <input type="date" name="decidedAt" className="input" defaultValue={todayKST()} />
                <SubmitButton className="btn-primary w-full">결정 기록 (회원에게 알림)</SubmitButton>
              </form>
            </details>
          )}
        </section>

        {officer && ["decided", "doing"].includes(a.stage) && (
          <section className="card space-y-3 p-4">
            <h3 className="font-bold">진행 · 완료</h3>
            {a.stage === "decided" && <form action={setStage.bind(null, id, "doing")}><button className="btn-ghost w-full">공사·구매 시작 (진행 중으로)</button></form>}
            <form action={completeAgenda.bind(null, id)} className="space-y-3">
              <input name="finalAmount" inputMode="numeric" className="input" placeholder="최종 금액 (추가 비용 포함)" defaultValue={a.budget ?? ""} />
              <input name="vendor" className="input" placeholder="업체" defaultValue={a.vendor ?? ""} />
              <label className="block text-[13px] text-mute">보증 만료일<input type="date" name="warrantyUntil" className="input mt-1" /></label>
              <label className="block text-[13px] text-mute">완료한 날<input type="date" name="date" className="input mt-1" defaultValue={todayKST()} /></label>
              <PhotoPicker name="imageIds" label="영수증·완료 사진" max={4} />
              <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="toLedger" defaultChecked className="size-5" />장부에 지출로 기록</label>
              <SubmitButton>완료로 기록</SubmitButton>
              <p className="text-[12px] text-mute">업체 이름을 적으면 업체 수첩에 한 일·금액·보증 만료가 남고, 만료 30일 전에 단지 첫 화면에 보여요.</p>
            </form>
          </section>
        )}

        {officer && a.stage !== "done" && (
          <details className="card p-4">
            <summary className="cursor-pointer text-[14px] font-semibold">금액·예산 고치기</summary>
            <form action={updateAgendaBudget.bind(null, id)} className="mt-3 space-y-3">
              <textarea name="body" className="input min-h-24" defaultValue={a.body} />
              <BudgetFields funds={complex.funds} fundKey={a.fundKey} payers={a.payers} budget={a.budget} />
              <SubmitButton className="btn-soft w-full">저장</SubmitButton>
            </form>
            {a.stage !== "rejected" && <form action={setStage.bind(null, id, "rejected")} className="mt-3 text-right"><button className="text-[13px] text-mute underline">하지 않기로 (보류)</button></form>}
          </details>
        )}
        {!officer && a.stage === "proposed" && <Notice>운영진이 견적을 받고 투표를 열면 알림으로 알려 드려요.</Notice>}
        </div>
      </main>
    </>
  );
}

function Row({ k, v, strong, warn }: { k: string; v: string; strong?: boolean; warn?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-mute">{k}</dt>
      <dd className={cn(strong && "font-bold", warn && "font-bold text-warn")}>{v}</dd>
    </div>
  );
}
