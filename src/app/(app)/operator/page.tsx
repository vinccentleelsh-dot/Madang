import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { placeOf } from "@/lib/complexFind";
import { complexesAt } from "@/lib/complexSearch";
import { isOperator, needsApproval, operatorIds } from "@/lib/operator";
import { shortDate } from "@/lib/util";
import { CopyButton } from "@/components/CopyButton";
import { Empty, Header } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Building2 } from "lucide-react";
import { approveComplex, rejectComplex } from "./actions";

/** 마당 서비스 운영자 화면. 운영자가 정해지기 전에는 자기 번호만 보여 줍니다. */
export default async function OperatorPage() {
  const user = await requireUser();
  if (!needsApproval()) {
    return (
      <>
        <Header title="마당 운영자" back="/my" />
        <main className="reveal space-y-4 p-4">
          <Empty icon={Building2} title="지금은 승인할 일이 없어요">새 단지는 등록하면 바로 열려요. 운영자 번호도 등록하지 않아도 돼요.</Empty>
        </main>
      </>
    );
  }
  if (!operatorIds().length) {
    return (
      <>
        <Header title="마당 운영자" back="/my" />
        <main className="reveal space-y-4 p-4">
          <section className="card space-y-3 p-5">
            <p className="font-bold">아직 운영자가 정해지지 않았어요</p>
            <p className="text-[14px] text-mute">마당을 운영하는 분이라면 아래 번호를 서버 설정 OPERATOR_IDS에 넣어 주세요. 번호만으로는 로그인할 수 없어요.</p>
            <code className="block break-all rounded-xl bg-sand p-3 font-mono text-[13px]">{user.id}</code>
            <CopyButton text={user.id} label="내 번호 복사" />
          </section>
        </main>
      </>
    );
  }
  if (!isOperator(user.id)) notFound();

  const db = await getDb();
  const list = await db
    .select({ c: schema.complexes, nickname: schema.users.nickname, title: schema.complexMembers.title })
    .from(schema.complexes)
    .leftJoin(schema.users, eq(schema.users.id, schema.complexes.createdBy))
    .leftJoin(schema.complexMembers, eq(schema.complexMembers.complexId, schema.complexes.id))
    .where(eq(schema.complexes.status, "requested"))
    .orderBy(asc(schema.complexes.createdAt));
  // 이미 있는 단지를 또 신청한 것은 아닌지
  const same = await Promise.all(list.map(({ c }) => complexesAt(placeOf(c))));
  return (
    <>
      <Header title="새 단지 신청" back="/my" />
      <main className="reveal space-y-4 p-4">
        {list.length === 0 && <Empty icon={Building2} title="기다리는 신청이 없어요">누가 새 단지를 신청하면 알림이 오고, 여기에서 승인할 수 있어요.</Empty>}
        {list.map(({ c, nickname, title }, i) => (
          <section key={c.id} className="card space-y-3 p-5">
            <div>
              <h2 className="font-display text-[20px] font-extrabold">{c.name}</h2>
              <p className="text-[14px]">{c.address}{c.jibun && ` (지번 ${c.jibun})`}</p>
              <p className="text-[13px] text-mute">
                {[`${nickname ?? "이름 없음"}님${title ? ` (${title})` : ""}`, c.households > 0 && `입주 ${c.households}세대`, c.lots > 0 && `필지 ${c.lots}곳`, `${shortDate(c.createdAt)} 신청`].filter(Boolean).join(" · ")}
              </p>
            </div>
            {same[i].length > 0 && (
              <p className="rounded-xl bg-amber-50 p-3 text-[14px]">
                {same[i][0].match === "exact" ? "같은 주소에 이미 열린 단지가 있어요" : "가까이에 이미 열린 단지가 있어요"}: <b>{same[i].map((x) => x.name).join(", ")}</b>
              </p>
            )}
            <form action={approveComplex.bind(null, c.id)}><SubmitButton className="btn-primary w-full">승인하고 단지 열기</SubmitButton></form>
            <details>
              <summary className="cursor-pointer text-[13px] text-mute">승인하지 않기</summary>
              <form action={rejectComplex.bind(null, c.id)} className="mt-2 space-y-2">
                <input name="reason" className="input" maxLength={80} placeholder="신청한 분께 알릴 이유 (선택)" aria-label="승인하지 않는 이유" />
                <SubmitButton className="btn-ghost w-full">신청 돌려보내기</SubmitButton>
              </form>
            </details>
          </section>
        ))}
      </main>
    </>
  );
}
