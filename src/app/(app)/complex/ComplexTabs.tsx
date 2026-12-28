import Link from "next/link";
import { Plus } from "lucide-react";
import type { Complex, Member } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";
import { switchComplex } from "./actions";

/** 단지 바꿔 보기. 단지가 하나면 '단지 추가'만 보여요 */
export function ComplexTabs({ all, current }: { all: { member: Member; complex: Complex }[]; current: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="단지 바꾸기">
      {all.length > 1 &&
        all.map((m) =>
          m.complex.id === current ? (
            <span key={m.complex.id} className="chip-on" aria-current="true">{m.complex.name}</span>
          ) : (
            <form key={m.complex.id} action={switchComplex.bind(null, m.complex.id, undefined)}>
              <button className="chip">{m.complex.name}{!isUsable(m) && <span className="ml-1 text-[12px] text-mute">확인 중</span>}</button>
            </form>
          ),
        )}
      <Link href="/complex/my" className="chip"><Plus size={15} strokeWidth={2} className="mr-1 inline" aria-hidden />{all.length > 1 ? "추가·관리" : "단지 추가"}</Link>
    </div>
  );
}
