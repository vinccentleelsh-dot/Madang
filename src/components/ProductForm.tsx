"use client";

import { useActionState, useState } from "react";
import { PLACES, PRODUCT_CATEGORIES } from "@/lib/constants";
import { PhotoPicker } from "@/components/PhotoPicker";
import { Thumb } from "@/components/ui";

export type ProductInit = {
  name?: string | null;
  brand?: string | null;
  model?: string | null;
  spec?: string | null;
  category?: string | null;
  place?: string | null;
  shop?: string | null;
  url?: string | null;
  price?: number | null;
  qty?: string | null;
  purchasedAt?: string | null;
  memo?: string | null;
  barcode?: string | null;
  imageUrl?: string | null;
  imageIds?: string[];
};

type Action = (s: { error?: string } | undefined, fd: FormData) => Promise<{ error?: string } | undefined>;

export function ProductForm({ init = {}, action, filledNote, submitLabel = "저장하기", compact = false }: { init?: ProductInit; action: Action; filledNote?: string; submitLabel?: string; compact?: boolean }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [category, setCategory] = useState(init.category ?? guessCategory(init.name ?? ""));
  const [catTouched, setCatTouched] = useState(Boolean(init.category));
  const [place, setPlace] = useState(init.place ?? "");
  const [more, setMore] = useState(!compact);

  return (
    <form action={formAction} className="space-y-4">
      {filledNote && (
        <div className="card flex gap-3 p-3">
          <Thumb src={init.imageUrl} />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-moss-600">{filledNote}</p>
            <p className="line-clamp-2 font-semibold">{init.name || "제품명을 적어 주세요"}</p>
            <p className="text-[13px] text-mute">{[init.price && init.price.toLocaleString() + "원", init.shop].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
      )}
      <div>
        <label className="label" htmlFor="name">제품명 (필수)</label>
        <input
          id="name"
          name="name"
          className="input"
          defaultValue={init.name ?? ""}
          required
          placeholder="예: LED 라인등 5m 주광색"
          onBlur={(e) => !catTouched && setCategory(guessCategory(e.target.value))}
        />
      </div>
      <div>
        <label className="label" htmlFor="spec">규격·색상 (선택)</label>
        <input id="spec" name="spec" className="input" defaultValue={init.spec ?? ""} placeholder="예: 5m · 6500K · 12W · IP65" />
      </div>
      <div>
        <p className="label">설치 위치</p>
        <div className="flex flex-wrap gap-1.5">
          {PLACES.map((p) => (
            <button type="button" key={p} onClick={() => setPlace(place === p ? "" : p)} className={place === p ? "chip-on" : "chip"}>{p}</button>
          ))}
        </div>
        <input name="place" className="input mt-2" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="직접 적기 (예: 2층 베란다 처마 밑)" />
      </div>
      <div>
        <p className="label">분류</p>
        <div className="flex flex-wrap gap-1.5">
          {PRODUCT_CATEGORIES.map((c) => (
            <button type="button" key={c.value} onClick={() => { setCategory(c.value); setCatTouched(true); }} className={category === c.value ? "chip-on" : "chip"}>{c.label}</button>
          ))}
        </div>
        <input type="hidden" name="category" value={category} />
      </div>
      <div>
        <p className="label">제품·설치 사진 (선택)</p>
        <PhotoPicker name="imageIds" initial={init.imageIds ?? []} />
      </div>

      {!more ? (
        <button type="button" className="text-[14px] font-semibold text-moss-700" onClick={() => setMore(true)}>
          + 가격·구매처·메모 더 적기
        </button>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="brand">브랜드</label>
              <input id="brand" name="brand" className="input" defaultValue={init.brand ?? ""} />
            </div>
            <div>
              <label className="label" htmlFor="model">모델명</label>
              <input id="model" name="model" className="input" defaultValue={init.model ?? ""} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="price">가격(원)</label>
              <input id="price" name="price" inputMode="numeric" className="input" defaultValue={init.price ?? ""} />
            </div>
            <div>
              <label className="label" htmlFor="qty">수량</label>
              <input id="qty" name="qty" className="input" defaultValue={init.qty ?? ""} placeholder="예: 3롤" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="purchasedAt">구매일</label>
              <input id="purchasedAt" name="purchasedAt" type="date" className="input" defaultValue={init.purchasedAt ?? new Date().toISOString().slice(0, 10)} />
            </div>
            <div>
              <label className="label" htmlFor="shop">구매처</label>
              <input id="shop" name="shop" className="input" defaultValue={init.shop ?? ""} placeholder="예: 동네 철물점" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="url">상품 링크 (재구매용)</label>
            <input id="url" name="url" type="url" className="input" defaultValue={init.url ?? ""} placeholder="https://" />
          </div>
          <div>
            <label className="label" htmlFor="memo">메모</label>
            <textarea id="memo" name="memo" rows={3} className="input" defaultValue={init.memo ?? ""} placeholder="예: 2개 남음, 창고 선반 위" />
          </div>
        </div>
      )}
      {!more && (
        <>
          {["brand", "model", "price", "qty", "purchasedAt", "shop", "url", "memo"].map((k) => {
            const v = (init as Record<string, unknown>)[k];
            return v != null && v !== "" ? <input key={k} type="hidden" name={k} value={String(v)} /> : null;
          })}
        </>
      )}
      {init.barcode && <input type="hidden" name="barcode" value={init.barcode} />}
      {init.imageUrl && <input type="hidden" name="imageUrl" value={init.imageUrl} />}
      {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "저장 중…" : submitLabel}</button>
    </form>
  );
}

function guessCategory(name: string) {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/등|조명|led|전구|콘센트|스위치|멀티탭|센서등|투광/, "light"],
    [/수도|배관|밸브|호스|수전|부동전|배수|펌프/, "water"],
    [/보일러|난로|히터|에어컨|열선|온수/, "heat"],
    [/스테인|페인트|오일|실리콘|코킹|방수/, "paint"],
    [/지붕|슁글|기와|물받이|우수|외벽|사이딩/, "exterior"],
    [/잔디|비료|퇴비|씨앗|모종|화분|전정|예초|멀칭|흙/, "garden"],
    [/드릴|그라인더|톱|사다리|공구|고압세척|송풍/, "tool"],
    [/그릴|바베큐|숯|화로|캠핑|파라솔/, "bbq"],
  ];
  return rules.find(([re]) => re.test(n))?.[1] ?? "etc";
}
