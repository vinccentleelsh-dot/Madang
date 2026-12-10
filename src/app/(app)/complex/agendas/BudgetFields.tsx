import { RADIO_CHIP } from "@/components/ui";

export function BudgetFields({ funds, fundKey, payers, budget }: { funds: { key: string; name: string }[]; fundKey?: string | null; payers?: string; budget?: number | null }) {
  return (
    <>
      <div>
        <label className="label">예상 비용 (원)</label>
        <input name="budget" inputMode="numeric" className="input" defaultValue={budget ?? ""} placeholder="견적을 받으면 자동으로 채워져요" />
      </div>
      <div>
        <p className="label">어느 돈에서 쓰나요</p>
        <div className="flex flex-wrap gap-2">
          {funds.map((f, i) => (
            <label key={f.key} className={RADIO_CHIP}><input type="radio" name="fundKey" value={f.key} defaultChecked={fundKey ? fundKey === f.key : i === 0} className="sr-only" />{f.name}</label>
          ))}
        </div>
      </div>
      <div>
        <p className="label">누가 나누어 내나요 (투표도 이 기준으로 해요)</p>
        <div className="flex flex-wrap gap-2">
          <label className={RADIO_CHIP}><input type="radio" name="payers" value="households" defaultChecked={payers !== "lots"} className="sr-only" />입주 세대</label>
          <label className={RADIO_CHIP}><input type="radio" name="payers" value="lots" defaultChecked={payers === "lots"} className="sr-only" />전체 필지 (미입주 포함)</label>
        </div>
      </div>
    </>
  );
}
