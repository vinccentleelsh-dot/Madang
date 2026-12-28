import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ROLES, requireOfficer, unitLabel } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { Badge, Header } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { ago } from "@/lib/util";
import { approveMember, removeMember, updateMember } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function MembersPage() {
  const { complex, member: me } = await requireOfficer();
  const db = await getDb();
  const [rows, units] = await Promise.all([
    db.select({ m: schema.complexMembers, nickname: schema.users.nickname }).from(schema.complexMembers).innerJoin(schema.users, eq(schema.users.id, schema.complexMembers.userId)).where(eq(schema.complexMembers.complexId, complex.id)).orderBy(asc(schema.complexMembers.createdAt)),
    db.select().from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complex.id)).orderBy(asc(schema.complexUnits.lotNo)),
  ]);
  const pending = rows.filter((r) => r.m.status === "pending");
  const approved = rows.filter((r) => r.m.status === "approved");
  const UnitSelect = ({ value }: { value?: string | null }) => (
    <select name="unitId" defaultValue={value ?? ""} className="input">
      <option value="">필지 선택 안 함</option>
      {units.map((u) => <option key={u.id} value={u.id}>{unitLabel(u)}{u.jibun && ` (${u.jibun})`}</option>)}
    </select>
  );

  return (
    <>
      <Header title="회원·역할" back="/complex" />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] pc:items-start pc:gap-8 pc:space-y-0">
        <section className="space-y-2 pc:col-start-2">
          <h3 className="section-title">가입 요청 {pending.length}</h3>
          {pending.length === 0 && <p className="card p-4 text-[14px] text-mute">기다리는 요청이 없어요.</p>}
          {pending.map(({ m, nickname }) => (
            <div key={m.id} className="card space-y-2 p-4">
              <p className="font-semibold">{nickname} <span className="text-[13px] font-normal text-mute">· {ago(m.createdAt)} · {m.resident ? "살고 있음" : "미입주 필지 소유"}</span></p>
              {m.note && <p className="text-[14px]">&ldquo;{m.note}&rdquo;</p>}
              <form action={approveMember.bind(null, m.id)} className="space-y-2">
                <UnitSelect />
                <SubmitButton className="btn-primary w-full">승인</SubmitButton>
              </form>
              <form action={removeMember.bind(null, m.id)} className="text-right"><ConfirmButton className="text-[13px] text-mute underline" message="이 가입 요청을 거절할까요?" pendingText="거절하는 중…">거절</ConfirmButton></form>
            </div>
          ))}
        </section>

        <section className="space-y-2 pc:col-start-1 pc:row-start-1">
          <h3 className="section-title">회원 {approved.length}</h3>
          {approved.map(({ m, nickname }) => (
            <details key={m.id} className="card p-4">
              <summary className="flex cursor-pointer items-center gap-2">
                <span className="flex-1 font-semibold">{nickname} <span className="text-[13px] font-normal text-mute">{unitLabel(units.find((u) => u.id === m.unitId))}</span></span>
                {m.role !== "member" && <Badge>{m.title ?? labelOf(ROLES, m.role)}</Badge>}
                {!m.resident && <Badge className="bg-sand text-mute">미입주</Badge>}
              </summary>
              <form action={updateMember.bind(null, m.id)} className="mt-3 space-y-2">
                <select name="role" defaultValue={m.role} className="input">
                  {ROLES.filter((r) => r.value !== "leader" || me.role === "leader").map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
                <input name="title" defaultValue={m.title ?? ""} className="input" placeholder="역할 이름 (회장, 총무, 시설관리인)" />
                <UnitSelect value={m.unitId} />
                <select name="resident" defaultValue={m.resident ? "yes" : "no"} className="input">
                  <option value="yes">살고 있음</option>
                  <option value="no">미입주 필지 소유</option>
                </select>
                <SubmitButton className="btn-soft w-full">저장</SubmitButton>
              </form>
              {m.id !== me.id && <form action={removeMember.bind(null, m.id)} className="mt-2 text-right"><ConfirmButton message={"이 세대를 단지에서 내보낼까요?\n다시 들어오려면 초대 코드로 새로 가입 요청을 해야 해요."} pendingText="내보내는 중…">단지에서 내보내기</ConfirmButton></form>}
            </details>
          ))}
        </section>
      </main>
    </>
  );
}
