import { getMemberships, currentOf, ROLES } from "@/lib/complex";
import { requireHome } from "@/lib/auth";
import { isUsable } from "@/lib/complexChoice";
import { cn } from "@/lib/util";
import { labelOf } from "@/lib/constants";
import { Badge, Header, PC_COL, PC_SPLIT } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { setHomeComplex, switchComplex } from "../actions";
import { FindComplex } from "../FindComplex";
import { JoinForm } from "../JoinForms";

export default async function MyComplexesPage() {
  const { user, home } = await requireHome();
  const all = await getMemberships(user.id);
  const here = await currentOf(all);
  const usable = all.filter(isUsable);
  return (
    <>
      <Header title="내 단지" back="/complex" />
      <main className={all.length > 0 ? PC_SPLIT : "p-4"}>
        {all.length > 0 && (
          <section className="space-y-2 not-last:mb-5 pc:not-last:mb-0">
            <ul className="card divide-y divide-line">
              {all.map((m) => (
                <li key={m.complex.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{m.complex.name}</p>
                    <p className="text-[13px] text-mute">
                      {m.complex.status !== "open" ? "운영자 확인을 기다려요" : m.member.status !== "approved" ? "가입 승인을 기다려요" : (m.member.title ?? labelOf(ROLES, m.member.role))}
                    </p>
                    {usable.length > 1 && isUsable(m) && m.complex.code !== home.complexCode && (
                      <form action={setHomeComplex.bind(null, m.complex.id)}><button className="mt-1 text-[13px] font-semibold text-moss-700">우리 집이 있는 단지로 정하기</button></form>
                    )}
                  </div>
                  {usable.length > 1 && m.complex.code === home.complexCode && <Badge>우리 집</Badge>}
                  {m.complex.id === here?.complex.id ? (
                    <span className="text-[13px] text-mute">보는 중</span>
                  ) : (
                    <form action={switchComplex.bind(null, m.complex.id, undefined)}><SubmitButton className="btn-sm">보기</SubmitButton></form>
                  )}
                </li>
              ))}
            </ul>
            {usable.length > 1 && <p className="px-1 text-[12px] text-mute">공구 나눔에서 &lsquo;우리 단지만&rsquo;으로 올린 공구는 우리 집이 있는 단지의 이웃에게만 보여요.</p>}
          </section>
        )}
        <div className={cn(PC_COL, "space-y-5")}>
        <h2 className="section-title">단지 추가</h2>
        <FindComplex homeAddress={home.address} />
        <details className="space-y-3">
          <summary className="cursor-pointer px-1 text-[14px] font-semibold text-moss-700">초대 코드를 받았어요</summary>
          <JoinForm />
        </details>
        </div>
      </main>
    </>
  );
}
