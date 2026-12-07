import { Header } from "@/components/ui";
import { requireHome } from "@/lib/auth";
import { HEATING } from "@/lib/constants";
import { OnboardingForm } from "@/app/onboarding/OnboardingForm";
import { saveDetails } from "../actions";

export default async function EditHomePage() {
  const { home } = await requireHome();
  return (
    <>
      <Header title="내 집 고치기" back="/my" />
      <form action={saveDetails} className="space-y-3 border-b border-line p-5">
        <p className="font-bold">더 알려 주면 좋은 정보 (선택)</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="builtYear">준공연도</label>
            <input id="builtYear" name="builtYear" inputMode="numeric" className="input" defaultValue={home.builtYear ?? ""} placeholder="예: 2019" />
          </div>
          <div>
            <label className="label" htmlFor="areaM2">연면적(㎡)</label>
            <input id="areaM2" name="areaM2" inputMode="numeric" className="input" defaultValue={home.areaM2 ?? ""} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="heating">난방</label>
          <select id="heating" name="heating" className="input" defaultValue={home.heating ?? ""}>
            <option value="">선택 안 함</option>
            {HEATING.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
          </select>
        </div>
        <button className="btn-primary w-full">저장</button>
      </form>
      <p className="px-5 pt-4 text-[13px] font-semibold text-mute">주소·집 형태 바꾸기</p>
      <OnboardingForm
        submitLabel="저장"
        defaults={{ address: home.address, sido: home.sido, sigungu: home.sigungu, village: home.village, houseType: home.houseType, structure: home.structure, name: home.name }}
      />
    </>
  );
}
