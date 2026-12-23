import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMember, unitLabel } from "@/lib/complex";
import { Badge, Empty, Header, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addUnits, deleteUnit, updateUnit } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { MapPinned, SearchX } from "lucide-react";
import { SearchField } from "@/components/SearchField";

const digits = (s: string) => s.replace(/[^0-9]/g, "");

export default async function UnitsPage({ searchParams }: { searchParams: Promise<{ q?: string; edit?: string }> }) {
  const { complex, officer } = await requireMember();
  const { q = "", edit = "" } = await searchParams;
  const db = await getDb();
  const units = await db
    .select({ u: schema.complexUnits, members: sql<number>`(select count(*)::int from ${schema.complexMembers} m where m.unit_id = ${schema.complexUnits.id} and m.status = 'approved')` })
    .from(schema.complexUnits)
    .where(eq(schema.complexUnits.complexId, complex.id))
    .orderBy(asc(sql`nullif(regexp_replace(${schema.complexUnits.lotNo}, '[^0-9]', '', 'g'), '')::int`), asc(schema.complexUnits.lotNo));
  // 택배 주소처럼 어떤 형태로 넣어도 찾게: 숫자만 비교도 함께
  const qn = q.replace(/\s+/g, "");
  const list = q
    ? units.filter(({ u }) => {
        const hay = [u.lotNo + "번지", u.jibun, u.road, u.alias].join(" ").replace(/\s+/g, "");
        return hay.includes(qn) || (digits(qn).length >= 2 && [u.lotNo, u.jibun, u.road].some((x) => digits(x) && (digits(x) === digits(qn) || digits(x).endsWith(digits(qn)))));
      })
    : units;

  return (
    <>
      <Header title="세대·주소 찾기" back="/complex" />
      <main className="reveal space-y-4 p-4">
        <form><SearchField defaultValue={q} placeholder="번지·지번·도로명·○○네 아무거나 (택배 주소 확인)" /></form>
        <p className="text-[12px] text-mute">우리 단지는 주소를 번지, 지번(499-○○), 도로명(○○길 6), 별명으로 섞어 불러요. 어느 걸 넣어도 같은 집이 나와요.</p>
        {units.length === 0 ? (
          <Empty icon={MapPinned} title="아직 등록한 필지가 없어요">{officer ? "아래에서 한 번에 붙여 넣어 등록하세요." : "운영진이 필지를 등록하면 보여요."}</Empty>
        ) : list.length === 0 ? (
          <Empty icon={SearchX} title="맞는 집이 없어요">단지 밖 주소일 수 있어요.</Empty>
        ) : (
          <ul className="card divide-y divide-line">
            {list.map(({ u, members }) => (
              <li key={u.id} className="px-4 py-3">
                {edit === u.id && officer ? (
                  <form action={updateUnit.bind(null, u.id)} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input name="lotNo" defaultValue={u.lotNo} className="input" placeholder="번지" />
                      <input name="jibun" defaultValue={u.jibun} className="input" placeholder="지번" />
                      <input name="road" defaultValue={u.road} className="input" placeholder="도로명" />
                      <input name="alias" defaultValue={u.alias} className="input" placeholder="별명" />
                    </div>
                    <input name="memo" defaultValue={u.memo ?? ""} className="input" placeholder="메모 (운영진만)" />
                    <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="occupied" defaultChecked={u.occupied} className="size-5" />입주함</label>
                    <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="contactKnown" defaultChecked={u.contactKnown} className="size-5" />소유자 연락처 있음</label>
                    <div className="flex gap-2"><SubmitButton className="btn-primary flex-1">저장</SubmitButton><a href="?" className="btn-ghost">취소</a></div>
                  </form>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <p className="font-semibold">{unitLabel(u)}</p>
                      <p className="text-[13px] text-mute">{[u.jibun && `지번 ${u.jibun}`, u.road].filter(Boolean).join(" · ") || "-"}</p>
                    </div>
                    {!u.occupied && <Badge className="bg-sand text-mute">미입주</Badge>}
                    {officer && !u.contactKnown && <Badge className="bg-amber-100 text-amber-800">연락처 없음</Badge>}
                    {members > 0 && <Badge>앱 가입</Badge>}
                    {officer && <a href={`?edit=${u.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="text-[13px] text-moss-700 underline">고치기</a>}
                  </div>
                )}
                {edit === u.id && officer && <form action={deleteUnit.bind(null, u.id)} className="mt-2 text-right"><ConfirmButton className="text-[12px] text-mute underline" message="이 필지를 지울까요? 되돌릴 수 없어요.">이 필지 지우기</ConfirmButton></form>}
              </li>
            ))}
          </ul>
        )}
        {officer && (
          <details className="card p-4" open={units.length === 0}>
            <summary className="cursor-pointer font-semibold">+ 필지 한 번에 등록 (운영진)</summary>
            <form action={addUnits} className="mt-3 space-y-3">
              <Notice>한 줄에 한 필지씩, 쉼표로 나눠 붙여 넣으세요.<br />번지, 지번, 도로명, 별명, 입주/미입주<br />예: 33, 499-15, 밀마루2길 6, 초록이네, 입주</Notice>
              <textarea name="lines" className="input min-h-40 font-mono text-[13px]" placeholder={"1, 499-1, 밀마루1길 1, 첫번째집, 입주\n4, 499-4, , , 미입주"} />
              <SubmitButton className="btn-soft w-full">등록</SubmitButton>
            </form>
            <Link href="/complex/import/sheet" className="mt-3 block text-[14px] font-semibold text-moss-700">엑셀 파일로 넣기 ›</Link>
          </details>
        )}
      </main>
    </>
  );
}
