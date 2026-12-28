import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { fundBalances, fundName, requireMember, unitLabel } from "@/lib/complex";
import { Header, Notice, RADIO_CHIP } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { PhotoPicker } from "@/components/PhotoPicker";
import { CopyText } from "@/components/CopyText";
import { cn, imgSrc, nowKST, shortDate, todayKST, won } from "@/lib/util";
import { addLedger, deleteLedger, setDue } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CreditCard } from "lucide-react";

export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ year?: string; fund?: string }> }) {
  const { complex, member, officer } = await requireMember();
  const sp = await searchParams;
  const year = Number(sp.year) || nowKST().year;
  const fundFilter = complex.funds.some((f) => f.key === sp.fund) ? sp.fund : undefined;
  const db = await getDb();
  const [balances, entries, monthly, units, dues] = await Promise.all([
    fundBalances(complex),
    db.select().from(schema.complexLedger)
      .where(and(eq(schema.complexLedger.complexId, complex.id), sql`extract(year from ${schema.complexLedger.date}) = ${year}`, fundFilter ? eq(schema.complexLedger.fundKey, fundFilter) : undefined))
      .orderBy(desc(schema.complexLedger.date), desc(schema.complexLedger.createdAt)).limit(300),
    db.select({
      m: sql<number>`extract(month from ${schema.complexLedger.date})::int`,
      inSum: sql<number>`coalesce(sum(case when ${schema.complexLedger.kind} = 'in' then ${schema.complexLedger.amount} end), 0)::int`,
      outSum: sql<number>`coalesce(sum(case when ${schema.complexLedger.kind} = 'out' then ${schema.complexLedger.amount} end), 0)::int`,
    }).from(schema.complexLedger)
      .where(and(eq(schema.complexLedger.complexId, complex.id), sql`extract(year from ${schema.complexLedger.date}) = ${year}`, fundFilter ? eq(schema.complexLedger.fundKey, fundFilter) : undefined))
      .groupBy(sql`1`).orderBy(sql`1`),
    db.select().from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complex.id)).orderBy(asc(sql`nullif(regexp_replace(${schema.complexUnits.lotNo}, '[^0-9]', '', 'g'), '')::int`), asc(schema.complexUnits.lotNo)),
    db.select().from(schema.complexDues).where(and(eq(schema.complexDues.complexId, complex.id), eq(schema.complexDues.year, year))),
  ]);
  const paid = new Map(dues.filter((d) => d.paidAt).map((d) => [d.unitId, d]));
  const myUnit = units.find((u) => u.id === member.unitId);
  const myDue = myUnit ? dues.find((d) => d.unitId === myUnit.id) : undefined;
  const occ = units.filter((u) => u.occupied);
  const empty = units.filter((u) => !u.occupied);
  const unpaid = (list: typeof units) => list.filter((u) => !paid.has(u.id)).length;

  return (
    <>
      <Header title="관리비 장부" back="/complex" />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] pc:grid-rows-[auto_auto_1fr] pc:gap-x-8 pc:gap-y-5 pc:space-y-0">
        <div className="pc:col-span-2">
        <Notice>앱은 돈을 보내거나 보관하지 않아요. 통장에서 오간 돈을 영수증과 함께 기록해 모두가 같이 봐요.</Notice>
        </div>

        {/* PC에서는 오른쪽 칸: 잔액, 납부 안내, 납부 현황 */}
        <div className="space-y-5 pc:col-start-2 pc:row-start-2">
        <section className="grid grid-cols-2 gap-2">
          {balances.map((f) => (
            <a key={f.key} href={`?year=${year}${fundFilter === f.key ? "" : `&fund=${f.key}`}`} className={cn("card p-3", fundFilter === f.key && "ring-2 ring-moss-500")}>
              <p className="text-[13px] text-mute">{f.name}</p>
              <p className="text-[19px] font-extrabold">{won(f.balance)}</p>
            </a>
          ))}
        </section>

        <section id="guide" className="card space-y-3 p-4">
          <h3 className="flex items-center gap-1.5 font-bold"><CreditCard size={17} strokeWidth={1.8} className="text-moss-600" aria-hidden />관리비 납부 안내</h3>
          {complex.feeGuide ? <p className="whitespace-pre-wrap text-[16px] leading-relaxed">{complex.feeGuide}</p> : <p className="text-[14px] text-mute">운영진이 단지 설정에서 금액·기한을 적으면 여기 보여요.</p>}
          {complex.accounts.map((a) => (
            <div key={a.number} className="flex items-center gap-2 rounded-xl bg-sand p-3">
              <div className="flex-1">
                <p className="text-[13px] text-mute">{a.label}</p>
                <p className="font-mono text-[16px] font-bold">{a.bank} {a.number}</p>
                <p className="text-[13px] text-mute">예금주 {a.holder}</p>
              </div>
              <CopyText text={a.number} label="계좌 복사" />
            </div>
          ))}
          {myUnit && (
            <p className={cn("rounded-xl p-3 text-[15px] font-semibold", myDue?.paidAt ? "bg-moss-50 text-moss-700" : "bg-amber-50 text-amber-800")}>
              {unitLabel(myUnit)} {year}년: {myDue?.paidAt ? `${shortDate(myDue.paidAt)} 납부 확인${myDue.amount ? ` (${won(myDue.amount)})` : ""}` : "아직 납부 확인 전"}
            </p>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex items-end justify-between">
            <h3 className="section-title">{year}년 관리비 납부</h3>
            <span className="text-[13px]">
              <a href={`?year=${year - 1}`} className="text-moss-700">‹ {year - 1}</a>{" "}
              {year < nowKST().year && <a href={`?year=${year + 1}`} className="text-moss-700">{year + 1} ›</a>}
            </span>
          </div>
          {units.length === 0 ? (
            <p className="card p-4 text-[14px] text-mute">세대·주소 찾기에 필지를 먼저 등록하면 납부 현황을 기록할 수 있어요.</p>
          ) : (
            <p className="card p-4 text-[15px]">
              입주 {occ.length}필지 중 미납 <b>{unpaid(occ)}</b> · 미입주 {empty.length}필지 중 미납 <b>{unpaid(empty)}</b>
              <span className="mt-1 block text-[12px] text-mute">어느 필지가 미납인지는 운영진만 봐요. 본인 필지는 위 납부 안내에서 확인할 수 있어요.</span>
            </p>
          )}
          {officer && units.length > 0 && (
            <details className="card p-4">
              <summary className="cursor-pointer font-semibold">필지별 납부 기록 (운영진)</summary>
              <ul className="mt-3 divide-y divide-line">
                {units.map((u) => {
                  const d = dues.find((x) => x.unitId === u.id);
                  return (
                    <li key={u.id} className="py-2">
                      <form action={setDue.bind(null, u.id, year)} className="flex flex-wrap items-center gap-2 text-[14px]">
                        <span className="w-28 shrink-0 font-semibold">{unitLabel(u)}{!u.occupied && <span className="block text-[11px] font-normal text-mute">미입주{!u.contactKnown && " · 연락처 없음"}</span>}</span>
                        <select name="paid" defaultValue={d?.paidAt ? "yes" : "no"} className="rounded-lg border border-line bg-white px-2 py-1.5">
                          <option value="no">미납</option>
                          <option value="yes">납부</option>
                        </select>
                        <input name="amount" inputMode="numeric" defaultValue={d?.amount ?? ""} placeholder="금액" className="w-24 rounded-lg border border-line px-2 py-1.5" />
                        <input type="date" name="paidAt" defaultValue={d?.paidAt ?? ""} className="w-36 rounded-lg border border-line px-2 py-1.5" />
                        <button className="text-[13px] font-semibold text-moss-700">저장</button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </section>

        </div>

        {/* PC에서는 왼쪽 넓은 칸 */}
        <div className="space-y-5 pc:col-start-1 pc:row-span-2 pc:row-start-2">
        {monthly.length > 0 && (
          <section className="space-y-2">
            <h3 className="section-title">{year}년 월별 {fundFilter && `· ${fundName(complex, fundFilter)}`}</h3>
            <table className="card w-full overflow-hidden text-[14px]">
              <thead><tr className="border-b border-line text-mute"><th className="p-2.5 text-left">월</th><th className="p-2.5 text-right">들어온 돈</th><th className="p-2.5 text-right">나간 돈</th></tr></thead>
              <tbody>
                {monthly.map((r) => (
                  <tr key={r.m} className="border-b border-line last:border-0"><td className="p-2.5">{r.m}월</td><td className="p-2.5 text-right">{r.inSum ? won(r.inSum) : "-"}</td><td className="p-2.5 text-right">{r.outSum ? won(r.outSum) : "-"}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="section-title">내역</h3>
          {entries.length === 0 && <p className="card p-4 text-[14px] text-mute">{year}년 기록이 없어요.</p>}
          {entries.map((e) => (
            <div key={e.id} className="card space-y-1 p-4">
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <p className="text-[12px] text-mute">{shortDate(e.date)} · {fundName(complex, e.fundKey)}</p>
                  <p className="font-semibold">{e.title}</p>
                </div>
                <p className={cn("font-bold", e.kind === "in" ? "text-moss-700" : "text-ink")}>{e.kind === "in" ? "+" : "-"}{won(e.amount)}</p>
              </div>
              {e.memo && <p className="line-clamp-3 whitespace-pre-wrap text-[13px] text-mute">{e.memo}</p>}
              {e.imageIds.length > 0 && (
                <div className="flex gap-2">
                  {e.imageIds.map((i) => (
                    <a key={i} href={imgSrc(i)!} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imgSrc(i)!} alt="영수증" className="size-16 rounded-lg object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {e.imageIds.length === 0 && e.kind === "out" && <p className="text-[12px] text-sun">영수증 사진 없음</p>}
              {officer && <form action={deleteLedger.bind(null, e.id)} className="text-right"><ConfirmButton className="text-[12px] text-mute underline" message={"이 장부 항목을 지울까요?\n월별 합계에서도 빠지고 되돌릴 수 없어요."}>지우기</ConfirmButton></form>}
            </div>
          ))}
        </section>

        </div>

        {officer && (
          <section className="card space-y-3 self-start p-4 pc:col-start-2">
            <h3 className="font-bold">기록 추가 (운영진)</h3>
            <form action={addLedger} className="space-y-3">
              <div className="flex gap-2">
                <label className={RADIO_CHIP}><input type="radio" name="kind" value="out" defaultChecked className="sr-only" />나간 돈</label>
                <label className={RADIO_CHIP}><input type="radio" name="kind" value="in" className="sr-only" />들어온 돈 · 이월 잔액</label>
              </div>
              <div className="flex flex-wrap gap-2">
                {complex.funds.map((f, i) => (
                  <label key={f.key} className={RADIO_CHIP}><input type="radio" name="fundKey" value={f.key} defaultChecked={i === 0} className="sr-only" />{f.name}</label>
                ))}
              </div>
              <input name="title" className="input" placeholder="무엇 (예: 크린넷 수리, 2026년 관리비 입금)" required />
              <div className="grid grid-cols-2 gap-2">
                <input name="amount" inputMode="numeric" className="input" placeholder="금액 (원)" required />
                <input type="date" name="date" className="input" defaultValue={todayKST()} />
              </div>
              <input name="memo" className="input" placeholder="메모 (업체, 결정한 회의)" />
              <PhotoPicker name="imageIds" label="영수증 사진" max={4} />
              <SubmitButton>기록</SubmitButton>
            </form>
          </section>
        )}
      </main>
    </>
  );
}
