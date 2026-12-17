"use client";

import { useActionState, useState } from "react";
import { BOARDS, TOPICS } from "@/lib/constants";
import { PhotoPicker } from "@/components/PhotoPicker";
import { createPost } from "../../actions";

export function PostForm({
  board: initBoard,
  products,
  initialImages = [],
  initialTitle = "",
}: {
  board: string;
  products: { id: string; name: string; place: string | null }[];
  initialImages?: string[];
  initialTitle?: string;
}) {
  const [state, action, pending] = useActionState(createPost, undefined);
  const [board, setBoard] = useState(initBoard || "local");
  const [topic, setTopic] = useState(initialImages.length ? "garden" : "");
  const [picked, setPicked] = useState<string[]>([]);
  const boards = [...BOARDS, { value: "wanted", label: "찾아요 (공구)" }];
  const placeholder =
    board === "qa" ? "예: 데크 오일스테인 겨울에 발라도 되나요?" : board === "brag" ? "예: 3년 만에 잔디 자리 잡았어요" : board === "wanted" ? "예: 이번 주말 전기톱 하루 빌려요" : "예: 제설용 염화칼슘 같이 사실 분";

  return (
    <form action={action} className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {boards.map((b) => (
          <button type="button" key={b.value} onClick={() => setBoard(b.value)} className={board === b.value ? "chip-on" : "chip"}>{b.label}</button>
        ))}
      </div>
      <input type="hidden" name="board" value={board} />
      {board !== "wanted" && (
        <div className="flex flex-wrap gap-1.5">
          {TOPICS.map((t) => (
            <button type="button" key={t.value} onClick={() => setTopic(topic === t.value ? "" : t.value)} className={topic === t.value ? "chip-on !py-1 text-[12px]" : "chip !py-1 text-[12px]"}>
              #{t.label}
            </button>
          ))}
          <input type="hidden" name="topic" value={topic} />
        </div>
      )}
      <input name="title" className="input" placeholder={placeholder} defaultValue={initialTitle} required maxLength={120} />
      <textarea name="body" rows={6} className="input" placeholder={board === "wanted" ? "언제, 얼마나 쓸지 적어 주세요. 가진 이웃에게 보여요." : "자세히 적어 주세요"} required />
      <PhotoPicker name="imageIds" max={6} initial={initialImages} />
      {products.length > 0 && board !== "wanted" && (
        <div>
          <p className="label">내 제품 기록 붙이기 (선택)</p>
          <div className="flex flex-wrap gap-1.5">
            {products.map((p) => {
              const on = picked.includes(p.id);
              return (
                <button type="button" key={p.id} onClick={() => setPicked(on ? picked.filter((x) => x !== p.id) : [...picked, p.id].slice(0, 5))} className={on ? "chip-on" : "chip"}>
                  📦 {p.name.slice(0, 18)}
                </button>
              );
            })}
          </div>
          {picked.map((id) => <input key={id} type="hidden" name="productIds" value={id} />)}
        </div>
      )}
      {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "올리는 중…" : "올리기"}</button>
    </form>
  );
}
