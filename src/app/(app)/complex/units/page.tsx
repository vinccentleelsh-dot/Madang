import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMember, unitLabel } from "@/lib/complex";
import { Badge, Empty, Header, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addUnits, confirmMyUnit, deleteUnit, updateUnit } from "../actions";
import { ComplexMap } from "@/components/ComplexMap";
import { ConfirmButton } from "@/components/ConfirmButton";
import { cn } from "@/lib/util";
import { MapPinned, SearchX } from "lucide-react";
import { SearchField } from "@/components/SearchField";

const digits = (s: string) => s.replace(/[^0-9]/g, "");

export default async function UnitsPage({ searchParams }: { searchParams: Promise<{ q?: string; edit?: string; unit?: string; added?: string; filled?: string }> }) {
  const { complex, member, officer } = await requireMember();
  const { q = "", edit = "", unit = "", added, filled } = await searchParams;
  const db = await getDb();
  const units = await db
    .select({ u: schema.complexUnits, members: sql<number>`(select count(*)::int from ${schema.complexMembers} m where m.unit_id = ${schema.complexUnits.id} and m.status = 'approved')` })
    .from(schema.complexUnits)
    .where(eq(schema.complexUnits.complexId, complex.id))
    .orderBy(asc(sql`nullif(regexp_replace(${schema.complexUnits.lotNo}, '[^0-9]', '', 'g'), '')::int`), asc(schema.complexUnits.lotNo));
  const [map] = await db.select({ data: schema.complexMaps.data }).from(schema.complexMaps).where(eq(schema.complexMaps.complexId, complex.id)).limit(1);
  const mine = units.find(({ u }) => u.id === member.unitId)?.u;
  // 택배 주소처럼 어떤 형태로 넣어도 찾게: 숫자만 비교도 함께
  const qn = q.replace(/\s+/g, "");
  const list = q
    ? units.filter(({ u }) => {
        const hay = [u.lotNo + "번지", u.jibun, u.road, u.alias].join(" ").replace(/\s+/g, "");
        return hay.includes(qn) || (digits(qn).length >= 2 && [u.lotNo, u.jibun, u.road].some((x) => digits(x) && (digits(x) === digits(qn) || digits(x).endsWith(digits(qn)))));
      })
    : unit
      ? units.filter(({ u }) => u.id === unit)
      : units;
  const filtered = Boolean(q || unit);

  return (
    <>
      <Header title="세대·주소 찾기" back="/complex" />
      <main className={cn("reveal space-y-4 p-4", map && "page-wide pc:grid pc:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] pc:grid-rows-[auto_1fr] pc:gap-x-8 pc:gap-y-4 pc:space-y-0")}>
        <div className="space-y-4 empty:hidden">
        {added != null && (
          <Notice>배치도를 저장했어요. 새로 넣은 세대 {Number(added) || 0}곳{Number(filled) > 0 && `, 지번이나 도로명을 채운 세대 ${Number(filled)}곳`}이에요. 이웃이 가입하면 자기 집 정보를 직접 확인할 수 있어요.</Notice>
        )}
        {mine && !mine.confirmedAt && (
          <form action={confirmMyUnit} className="card space-y-3 p-4">
            <p className="font-bold">우리 집 정보가 맞나요?</p>
            <p className="text-[14px] text-mute">{[mine.lotNo && `${mine.lotNo}번지`, mine.jibun && `지번 ${mine.jibun}`].filter(Boolean).join(" · ")}</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="label !mb-0">도로명<input name="road" defaultValue={mine.road} maxLength={40} className="input mt-1" placeholder="예: 솔내길 6" /></label>
              <label className="label !mb-0">별명 (선택)<input name="alias" defaultValue={mine.alias} maxLength={20} className="input mt-1" placeholder="예: 초록이네" /></label>
            </div>
            <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="occupied" defaultChecked={mine.occupied} className="size-5" />지금 살고 있어요</label>
            <SubmitButton className="btn-soft w-full">맞아요, 저장</SubmitButton>
            <p className="text-[12px] text-mute">같은 단지 회원에게 보여요. 번지나 지번이 틀렸으면 운영진에게 알려 주세요.</p>
          </form>
        )}
        {map && <ComplexMap map={map.data} units={units.map(({ u }) => ({ id: u.id, lotNo: u.lotNo, occupied: u.occupied }))} mine={member.unitId} found={filtered ? list.map(({ u }) => u.id) : null} mapKey={process.env.VWORLD_KEY ?? null} />}
        </div>

        {/* PC에서는 오른쪽 칸: 배치도를 보면서 찾아요 */}
        <div className={cn("space-y-4", map && "pc:col-start-2 pc:row-span-2 pc:row-start-1")}>
        <form><SearchField defaultValue={q} placeholder="번지·지번·도로명·○○네 아무거나 (택배 주소 확인)" /></form>
        <p className="text-[12px] text-mute">번지, 지번, 도로명, 별명 가운데 어느 걸 넣어도 같은 집이 나와요.{filtered && <> <a href="?" className="font-semibold text-moss-700 underline">전체 보기</a></>}</p>
        {units.length === 0 ? (
          <Empty icon={MapPinned} title="아직 등록한 필지가 없어요">{officer ? "주소로 배치도를 만들거나, 표를 붙여 넣어 한 번에 등록하세요." : "운영진이 필지를 등록하면 보여요."}</Empty>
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
                    {officer && u.confirmedAt && <Badge>주민 확인</Badge>}
                    {members > 0 && <Badge>앱 가입</Badge>}
                    {officer && <a href={`?edit=${u.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="text-[13px] text-moss-700 underline">고치기</a>}
                  </div>
                )}
                {edit === u.id && officer && <form action={deleteUnit.bind(null, u.id)} className="mt-2 text-right"><ConfirmButton className="text-[12px] text-mute underline" message="이 필지를 지울까요? 되돌릴 수 없어요.">이 필지 지우기</ConfirmButton></form>}
              </li>
            ))}
          </ul>
        )}
        </div>

        {officer && (
        <div className="space-y-4">
        {process.env.VWORLD_KEY && (
          <Link href="/complex/draft" className={units.length === 0 ? "btn-primary w-full" : "btn-soft w-full"}><MapPinned size={18} strokeWidth={1.9} aria-hidden />{map ? "배치도 다시 만들기" : "주소로 배치도 만들기"}</Link>
        )}
          <details className="card p-4" open={units.length === 0 && !process.env.VWORLD_KEY}>
            <summary className="cursor-pointer font-semibold">+ 필지 한 번에 등록 (운영진)</summary>
            <form action={addUnits} className="mt-3 space-y-3">
              <Notice>한 줄에 한 필지씩, 쉼표로 나눠 붙여 넣으세요.<br />번지, 지번, 도로명, 별명, 입주/미입주<br />예: 7, 120-7, 솔내길 6, 초록이네, 입주</Notice>
              <textarea name="lines" className="input min-h-40 font-mono text-[13px]" placeholder={"1, 120-1, 솔내길 1, 첫번째집, 입주\n4, 120-4, , , 미입주"} />
              <SubmitButton className="btn-soft w-full">등록</SubmitButton>
            </form>
            <Link href="/complex/import/sheet" className="mt-3 block text-[14px] font-semibold text-moss-700">엑셀 파일로 넣기 ›</Link>
          </details>
        </div>
        )}
      </main>
    </>
  );
}
