import Link from "next/link";
import { redirect } from "next/navigation";
import { getHome, getUser } from "@/lib/auth";
import { CalendarCheck, Package, UsersRound, Wrench } from "lucide-react";

const FEATURES = [
  [Package, "쇼핑 링크만 붙여넣으면 제품 기록 끝"],
  [CalendarCheck, "주소와 집 형태로 만드는 계절 할 일"],
  [UsersRound, "2km 안 이웃과 질문·자랑·공구 나눔"],
  [Wrench, "수리 기사님께 보내는 집 정보 카드"],
] as const;

export default async function Landing({ searchParams }: { searchParams: Promise<{ bye?: string }> }) {
  const { bye } = await searchParams;
  const user = await getUser();
  if (user) redirect((await getHome(user.id)) ? "/home" : "/onboarding");
  return (
    <main className="flex min-h-dvh flex-col px-6 pb-10 pt-16">
      <div className="flex items-center gap-2 text-moss-700">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-9" />
        <span className="text-[19px] font-extrabold tracking-[-0.03em]">마당</span>
      </div>
      {bye && (
        <p className="mt-6 rounded-2xl bg-moss-50 p-4 text-[14px] text-moss-800">탈퇴가 끝났어요. 계정과 기록을 모두 지웠어요. 그동안 고마웠어요.</p>
      )}
      <h1 className="mt-12 text-[32px] font-extrabold leading-[1.25] tracking-[-0.035em] motion-safe:animate-[rise-in_520ms_var(--ease-out-soft)_both]">
        그때 산 라인등,<br />
        <span className="text-moss-600">이제 바로 찾아요.</span>
      </h1>
      <p className="mt-4 text-[16px] leading-relaxed text-mute motion-safe:animate-[rise-in_520ms_var(--ease-out-soft)_60ms_both]">
        단독주택에 사는 사람을 위한 집 기록장. 산 제품·자재를 링크 하나로 남기고, 계절마다 할 일을 챙기고, 동네 이웃과 공구를 나눠요.
      </p>
      <ul className="card mt-9 divide-y divide-line px-1 text-[15px]">
        {FEATURES.map(([Icon, t], n) => (
          <li
            key={t}
            className="flex items-center gap-3.5 px-4 py-3.5 motion-safe:animate-[rise-in_520ms_var(--ease-out-soft)_both]"
            style={{ animationDelay: `${120 + n * 70}ms` }}
          >
            <span className="icon-tile size-10"><Icon size={20} strokeWidth={1.8} aria-hidden /></span>
            <span className="font-medium">{t}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto space-y-3 pt-10">
        <Link href="/signup" className="btn-primary w-full !min-h-14 text-[16px]">1분 만에 시작하기</Link>
        <Link href="/login" className="btn-ghost w-full !min-h-14 text-[16px]">로그인</Link>
        <p className="pt-2 text-center text-[13px] text-mute">
          <Link href="/terms" className="underline">이용약관</Link>
          {" · "}
          <Link href="/privacy" className="underline">개인정보처리방침</Link>
        </p>
      </div>
    </main>
  );
}
