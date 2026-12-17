import Link from "next/link";
import { redirect } from "next/navigation";
import { getHome, getUser } from "@/lib/auth";

export default async function Landing({ searchParams }: { searchParams: Promise<{ bye?: string }> }) {
  const { bye } = await searchParams;
  const user = await getUser();
  if (user) redirect((await getHome(user.id)) ? "/home" : "/onboarding");
  return (
    <main className="flex min-h-dvh flex-col px-6 pb-10 pt-16">
      <div className="flex items-center gap-2 text-moss-700">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-9" />
        <span className="text-lg font-extrabold">마당</span>
      </div>
      {bye && (
        <p className="card mt-6 p-4 text-[14px]">탈퇴가 끝났어요. 계정과 기록을 모두 지웠어요. 그동안 고마웠어요.</p>
      )}
      <h1 className="mt-10 text-[30px] font-extrabold leading-tight">
        그때 산 라인등,<br />
        <span className="text-moss-600">이제 바로 찾아요.</span>
      </h1>
      <p className="mt-4 text-[16px] leading-relaxed text-mute">
        단독주택에 사는 사람을 위한 집 기록장. 산 제품·자재를 링크 하나로 남기고, 계절마다 할 일을 챙기고, 동네 이웃과 공구를 나눠요.
      </p>
      <ul className="mt-8 space-y-3 text-[15px]">
        {[
          ["📦", "쇼핑 링크만 붙여넣으면 제품 기록 끝"],
          ["🗓️", "주소와 집 형태로 만드는 계절 할 일"],
          ["🤝", "2km 안 이웃과 질문·자랑·공구 나눔"],
          ["🔧", "수리 기사님께 보내는 집 정보 카드"],
        ].map(([i, t]) => (
          <li key={t} className="card flex items-center gap-3 px-4 py-3">
            <span className="text-xl">{i}</span>
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-auto space-y-3 pt-10">
        <Link href="/signup" className="btn-primary w-full">1분 만에 시작하기</Link>
        <Link href="/login" className="btn-ghost w-full">로그인</Link>
        <p className="pt-2 text-center text-[13px] text-mute">
          <Link href="/terms" className="underline">이용약관</Link>
          {" · "}
          <Link href="/privacy" className="underline">개인정보처리방침</Link>
        </p>
      </div>
    </main>
  );
}
