import Link from "next/link";
import { redirect } from "next/navigation";
import { getHome, getUser } from "@/lib/auth";

const FEATURES = [
  ["쇼핑 링크만 붙여넣으면", "산 제품·자재 기록이 끝나요"],
  ["주소와 집 형태로", "계절마다 할 일을 챙겨 드려요"],
  ["2km 안 이웃과", "질문·자랑·공구를 나눠요"],
  ["수리 기사님께", "집 정보 카드를 링크로 보내요"],
] as const;

export default async function Landing({ searchParams }: { searchParams: Promise<{ bye?: string }> }) {
  const { bye } = await searchParams;
  const user = await getUser();
  if (user) redirect((await getHome(user.id)) ? "/home" : "/onboarding");
  return (
    <main className="lacquer relative flex min-h-dvh flex-col overflow-hidden px-6 pb-10 pt-14 pc:grid pc:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_440px] pc:grid-rows-[auto_1fr_auto] pc:gap-x-12 xl:gap-x-20 pc:px-[max(3rem,calc((100vw-1120px)/2))]">
      {/* 위에서 비치는 빛 */}
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[140%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(255_255_255/0.12),rgb(255_255_255/0))]" />
      <div className="relative flex items-center gap-2.5 pc:col-span-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-9 rounded-[10px] shadow-[0_0_0_1px_rgb(255_255_255/0.12),0_6px_16px_-6px_rgb(0_0_0/0.6)]" />
        <span className="font-display text-[20px] font-semibold tracking-[-0.02em]">마당</span>
      </div>
      {bye && (
        <p className="relative mt-6 rounded-2xl bg-white/10 p-4 text-[14px] text-white/85 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]">탈퇴가 끝났어요. 계정과 기록을 모두 지웠어요. 그동안 고마웠어요.</p>
      )}
      <div className="relative pc:self-center">
        <p className="eyebrow mt-14 pc:mt-0 !text-brass-soft motion-safe:animate-[fade-in_600ms_var(--ease-out-soft)_both]">단독주택 생활 기록</p>
        <h1 className="font-display mt-3 text-[34px] font-semibold leading-[1.3] pc:mt-5 pc:text-[44px] xl:text-[56px] motion-safe:animate-[rise-in_620ms_var(--ease-out-soft)_both]">
          그때 산 라인등,<br />
          <span className="text-brass-soft">이제 바로 찾아요.</span>
        </h1>
        <p className="mt-5 text-[15px] leading-[1.7] text-white/65 pc:max-w-[440px] pc:text-[17px] motion-safe:animate-[rise-in_620ms_var(--ease-out-soft)_80ms_both]">
          단독주택에 사는 사람을 위한 집 기록장. 산 것을 남기고, 계절을 챙기고, 이웃과 나눠요.
        </p>
      </div>
      <ol className="relative mt-10 border-t border-white/10 pc:mt-0 pc:self-center">
        {FEATURES.map(([a, b], n) => (
          <li
            key={a}
            className="flex items-baseline gap-4 border-b border-white/10 py-4 pc:py-6 motion-safe:animate-[rise-in_620ms_var(--ease-out-soft)_both]"
            style={{ animationDelay: `${140 + n * 70}ms` }}
          >
            <span className="font-display w-6 shrink-0 text-[13px] text-brass-soft/80">{String(n + 1).padStart(2, "0")}</span>
            <span className="text-[15px] leading-snug pc:text-[17px]">
              <span className="text-white/55">{a} </span>
              <span className="font-medium">{b}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="relative mt-auto space-y-3 pt-12 pc:col-span-2 pc:mt-0 pc:flex pc:items-center pc:gap-3 pc:space-y-0">
        <Link href="/signup" className="btn-ghost w-full !min-h-14 text-[16px] !text-lacquer pc:w-56">1분 만에 시작하기</Link>
        <Link
          href="/login"
          className="btn w-full !min-h-14 pc:w-40 bg-white/[0.06] text-[16px] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_0_0_1px_rgb(255_255_255/0.14)] hover:bg-white/10"
        >
          로그인
        </Link>
        <p className="pt-2 text-center text-[12px] text-white/45 pc:ml-auto pc:pt-0">
          <Link href="/terms" className="underline underline-offset-2">이용약관</Link>
          {" · "}
          <Link href="/privacy" className="underline underline-offset-2">개인정보처리방침</Link>
        </p>
      </div>
    </main>
  );
}
