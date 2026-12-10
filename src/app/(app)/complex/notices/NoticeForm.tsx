import { SubmitButton } from "@/components/SubmitButton";
import { RADIO_CHIP } from "@/components/ui";
import { saveNotice } from "../actions";

type N = { id: string; title: string; body: string; audience: string; pinned: boolean; forNewcomers: boolean };

export function NoticeForm({ n }: { n?: N }) {
  return (
    <form action={saveNotice.bind(null, n?.id ?? null)} className="space-y-4">
      <div>
        <label className="label">제목</label>
        <input name="title" className="input" defaultValue={n?.title} required maxLength={120} placeholder="예: 11월 14일(토) 공용 옹벽 발수제 작업" />
      </div>
      <div>
        <label className="label">내용</label>
        <textarea name="body" className="input min-h-48" defaultValue={n?.body} required placeholder="언제, 어디서, 무엇을, 각 세대가 할 일" />
        <p className="mt-1 text-[12px] text-mute">비밀번호·계좌번호는 공지 대신 &lsquo;단지 설정&rsquo;의 납부 안내나 운영진만 보는 자료에 적어 주세요.</p>
      </div>
      <div>
        <p className="label">누구에게</p>
        <div className="flex gap-2">
          <label className={RADIO_CHIP}><input type="radio" name="audience" value="all" defaultChecked={n?.audience !== "residents"} className="sr-only" />모든 회원 (미입주 필지 포함)</label>
          <label className={RADIO_CHIP}><input type="radio" name="audience" value="residents" defaultChecked={n?.audience === "residents"} className="sr-only" />입주 세대만</label>
        </div>
      </div>
      <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="pinned" defaultChecked={n?.pinned} className="size-5" />맨 위에 고정</label>
      <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="forNewcomers" defaultChecked={n?.forNewcomers} className="size-5" />새로 온 세대가 꼭 읽을 공지 (가입하면 첫 화면에 보여요)</label>
      <SubmitButton>{n ? "고치기" : "공지 올리기 (회원에게 알림)"}</SubmitButton>
    </form>
  );
}
