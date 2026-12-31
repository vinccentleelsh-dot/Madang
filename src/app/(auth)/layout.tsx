import { ForgetHouse } from "@/components/ForgetHouse";
import { Scene } from "@/components/Scene";

/** PC: 왼쪽은 마당 풍경, 오른쪽에 로그인·가입 칸 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pc:grid pc:min-h-dvh pc:grid-cols-2 pc:p-5">
      <ForgetHouse />
      <aside className="hidden pc:block">
        <Scene src="/art/scene-summer-day.svg" tall="always" className="flex h-full flex-col justify-between rounded-[28px] p-12">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="size-9 rounded-[10px]" />
            <span className="font-display text-[22px] font-extrabold">마당</span>
          </div>
          <div className="mb-auto mt-14">
            <p className="font-display text-[42px] font-extrabold leading-[1.25]">
              그때 산 라인등,
              <br />
              이제 바로 찾아요
            </p>
            <p className="mt-4 max-w-[340px] text-[16px] leading-[1.7] text-white/90">단독주택에 사는 사람을 위한 집 기록장. 산 것을 남기고, 계절을 챙기고, 이웃과 나눠요.</p>
          </div>
        </Scene>
      </aside>
      <div className="pc:mx-auto pc:w-full pc:max-w-[460px] pc:self-center pc:py-10">{children}</div>
    </div>
  );
}
