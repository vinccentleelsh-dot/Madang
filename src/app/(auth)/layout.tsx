/** PC: 왼쪽은 옻칠 소개 면, 오른쪽에 로그인·가입 칸 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pc:grid pc:min-h-dvh pc:grid-cols-2">
      <aside className="lacquer hidden flex-col justify-between p-14 pc:flex">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-9 rounded-[10px]" />
          <span className="font-display text-[20px] font-semibold">마당</span>
        </div>
        <div>
          <p className="font-display text-[40px] font-semibold leading-[1.3]">
            그때 산 라인등,<br />
            <span className="text-brass-soft">이제 바로 찾아요.</span>
          </p>
          <p className="mt-5 max-w-[380px] text-[15px] leading-[1.7] text-white/65">단독주택에 사는 사람을 위한 집 기록장. 산 것을 남기고, 계절을 챙기고, 이웃과 나눠요.</p>
        </div>
        <p className="text-[12px] text-white/45">단독주택 생활 기록</p>
      </aside>
      <div className="pc:mx-auto pc:w-full pc:max-w-[460px] pc:self-center pc:py-10">{children}</div>
    </div>
  );
}
