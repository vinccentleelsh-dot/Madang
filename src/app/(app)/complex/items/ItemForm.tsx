import { DOC_STATUS, ITEM_FIELDS, ITEM_KINDS, type ItemKind } from "@/lib/complex";
import { SubmitButton } from "@/components/SubmitButton";
import { PhotoPicker } from "@/components/PhotoPicker";
import { saveItem } from "../actions";

type I = { id: string; kind: string; title: string; body: string; fields: Record<string, string>; status: string | null; dueDate: string | null; imageIds: string[] };

const PH: Record<ItemKind, { title: string; body: string }> = {
  wiki: { title: "예: 관리비 내는 법", body: "한 줄에 하나씩 짧게 적어요" },
  vendor: { title: "업체 이름", body: "맡긴 일, 응대, 주의할 점" },
  equipment: { title: "예: 공용 예초기 (엔진식)", body: "쓰는 법, 고장 이력" },
  doc: { title: "예: 메인 수배전반 도면", body: "무엇이 담겼는지, 실제와 다른 점" },
  todo: { title: "예: 입주민 관리비 400만원 조합 계좌에서 돌려받기", body: "배경, 진행 상황" },
};

export function ItemForm({ kind, item, defaults }: { kind: ItemKind; item?: I; defaults?: Record<string, string> }) {
  const label = ITEM_KINDS.find((k) => k.value === kind)!.label;
  return (
    <form action={saveItem.bind(null, item?.id ?? null)} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <div>
        <label className="label">{label} 제목</label>
        <input name="title" className="input" defaultValue={item?.title} required maxLength={120} placeholder={PH[kind].title} />
      </div>
      {ITEM_FIELDS[kind].map((f) => (
        <div key={f.key}>
          <label className="label">{f.label}</label>
          {f.options ? (
            <select name={`f_${f.key}`} className="input" defaultValue={item?.fields[f.key] ?? defaults?.[f.key] ?? f.options[0]?.value}>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : (
            <input name={`f_${f.key}`} type={f.type ?? "text"} inputMode={f.type === "tel" ? "tel" : undefined} className="input" defaultValue={item?.fields[f.key]} placeholder={f.placeholder} />
          )}
        </div>
      ))}
      {kind === "doc" && (
        <div>
          <label className="label">상태</label>
          <select name="status" className="input" defaultValue={item?.status ?? "have"}>
            {DOC_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      )}
      {kind === "todo" && (
        <>
          <input type="hidden" name="status" value={item?.status ?? "open"} />
          <div>
            <label className="label">기한</label>
            <input type="date" name="dueDate" className="input" defaultValue={item?.dueDate ?? ""} />
          </div>
        </>
      )}
      {kind === "equipment" && <input type="hidden" name="status" value={item?.status ?? "in"} />}
      <div>
        <label className="label">내용</label>
        <textarea name="body" className="input min-h-40" defaultValue={item?.body} placeholder={PH[kind].body} />
      </div>
      <PhotoPicker name="imageIds" label="사진 (위치, 도면, 명함)" max={6} initial={item?.imageIds ?? []} />
      <SubmitButton>{item ? "고치기" : "저장"}</SubmitButton>
    </form>
  );
}
