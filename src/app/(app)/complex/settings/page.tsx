import { requireOfficer } from "@/lib/complex";
import { Header, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { saveSettings } from "../actions";
import { AddressField } from "./AddressField";

export default async function SettingsPage() {
  const { complex, home } = await requireOfficer();
  return (
    <>
      <Header title="단지 설정" back="/complex" />
      <main className="p-4">
        <form action={saveSettings} className="space-y-4">
          <div>
            <label className="label">단지 이름</label>
            <input name="name" defaultValue={complex.name} className="input" />
          </div>
          <AddressField address={complex.address ?? ""} homeAddress={home.address} />
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">입주 세대 수</label><input name="households" inputMode="numeric" defaultValue={complex.households || ""} className="input" /></div>
            <div><label className="label">전체 필지 수</label><input name="lots" inputMode="numeric" defaultValue={complex.lots || ""} className="input" /></div>
          </div>
          <p className="-mt-2 text-[12px] text-mute">안건의 &lsquo;세대당 얼마&rsquo; 계산에 써요.</p>
          <div>
            <label className="label">통장 (한 줄에 하나)</label>
            <textarea name="funds" defaultValue={complex.funds.map((f) => f.name).join("\n")} className="input min-h-20" />
            <p className="mt-1 text-[12px] text-mute">순서를 바꾸지 말고 이름만 고치세요. 장부 기록이 줄 순서로 연결돼요.</p>
          </div>
          <div>
            <label className="label">관리비 납부 안내</label>
            <textarea name="feeGuide" defaultValue={complex.feeGuide ?? ""} className="input min-h-32" placeholder={"입주 필지: 연 60만원 (입주민 관리비 55만원 + 조합 관리비 5만원, 계좌 2곳)\n미입주 필지: 연 5만원\n기한: 매년 6월 30일"} />
          </div>
          <div className="space-y-2">
            <p className="label">입금 계좌 (승인된 회원만 봐요)</p>
            <Notice>계좌번호를 단톡방에 매번 올리지 않아도 돼요. 회원은 관리비 장부에서 &lsquo;계좌 복사&rsquo;로 바로 복사해요.</Notice>
            {[0, 1, 2].map((i) => {
              const a = complex.accounts[i];
              return (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-line p-2">
                  <input name={`acc${i}label`} defaultValue={a?.label} className="input col-span-2" placeholder="어떤 돈 (예: 입주민 관리비 55만원)" />
                  <input name={`acc${i}bank`} defaultValue={a?.bank} className="input" placeholder="은행" />
                  <input name={`acc${i}holder`} defaultValue={a?.holder} className="input" placeholder="예금주" />
                  <input name={`acc${i}number`} defaultValue={a?.number} className="input col-span-2 font-mono" placeholder="계좌번호" />
                </div>
              );
            })}
          </div>
          <SubmitButton>저장</SubmitButton>
        </form>
      </main>
    </>
  );
}
