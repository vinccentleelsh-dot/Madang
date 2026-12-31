/** 심은 때: 아는 만큼만 적는 칸 (해, 달, 날) */
export function PlantedFields({ value }: { value?: string | null }) {
  const [y, m, d] = (value ?? "").split("-");
  const box = "input min-w-0 !px-3";
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[13px] text-mute">심은 때 (선택, 아는 만큼만)</legend>
      <div className="grid grid-cols-3 gap-2">
        <input name="py" inputMode="numeric" pattern="\s*\d{4}\s*년?\s*" title="2021처럼 네 자리로 적어 주세요" className={box} placeholder="2021년" aria-label="심은 해" defaultValue={y ?? ""} />
        <select name="pm" className={box} aria-label="심은 달" defaultValue={m ? String(Number(m)) : ""}>
          <option value="">월</option>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}월</option>)}
        </select>
        <select name="pd" className={box} aria-label="심은 날" defaultValue={d ? String(Number(d)) : ""}>
          <option value="">일</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}일</option>)}
        </select>
      </div>
    </fieldset>
  );
}
