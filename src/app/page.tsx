import Link from "next/link";
import { redirect } from "next/navigation";
import { Art, sceneSrc, type ArtName } from "@/components/art";
import { ForgetHouse } from "@/components/ForgetHouse";
import { Scene } from "@/components/Scene";
import { getHome, getUser } from "@/lib/auth";

const FEATURES: { art: ArtName; title: string; body: string }[] = [
  { art: "lamp", title: "산 제품 기록", body: "쇼핑 링크만 붙여넣으면 이름, 가격, 구매처가 채워져요." },
  { art: "pin", title: "계절 할 일", body: "주소와 집 형태에 맞춰 계절마다 할 일을 챙겨 드려요." },
  { art: "drill", title: "이웃과 공구 나눔", body: "2km 안 이웃과 묻고, 자랑하고, 공구를 빌려요." },
  { art: "toolbox", title: "기사님 카드", body: "수리 기사님께 집 정보를 링크 하나로 보내요." },
];

export default async function Landing({ searchParams }: { searchParams: Promise<{ bye?: string }> }) {
  const { bye } = await searchParams;
  const user = await getUser();
  if (user) redirect((await getHome(user.id)) ? "/home" : "/onboarding");
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1160px] flex-col px-5 pb-8 pt-5 pc:px-8 pc:pb-12">
      <ForgetHouse />
      <div className="flex h-11 items-center gap-2.5 pc:h-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-8 rounded-[9px]" />
        <span className="font-display flex-1 text-[22px] font-extrabold">마당</span>
        <Link href="/login" className="chip max-pc:hidden">로그인</Link>
      </div>
      {bye && <p className="mt-3 rounded-2xl bg-sand p-4 text-[14px]">탈퇴가 끝났어요. 계정과 기록을 모두 지웠어요. 그동안 고마웠어요.</p>}

      <Scene src={sceneSrc()} tall="phone" className="mt-4 rounded-[24px] p-6 pb-52 pc:rounded-[32px] pc:px-14 pc:py-20">
        <p className="text-[14px] font-semibold text-white/90 pc:text-[17px]">단독주택 생활 기록</p>
        <h1 className="font-display mt-2 text-[32px] font-extrabold leading-[1.25] pc:mt-3 pc:text-[56px]">
          그때 산 라인등,
          <br />
          이제 바로 찾아요
        </h1>
        <p className="mt-3 max-w-[250px] text-[15px] leading-[1.6] text-white/90 pc:mt-5 pc:max-w-[380px] pc:text-[17px]">산 것을 남기고, 계절을 챙기고, 이웃과 나눠요.</p>
        <div className="mt-8 hidden gap-3 pc:flex">
          <Link href="/signup" className="btn min-h-14 bg-white px-7 text-[16px] text-ink">1분 만에 시작하기</Link>
        </div>
      </Scene>

      <ul className="mt-8 grid gap-5 pc:mt-12 pc:grid-cols-4 pc:gap-8">
        {FEATURES.map((f) => (
          <li key={f.title} className="flex items-center gap-4 pc:block">
            <span className="icon-tile size-[62px] !rounded-[20px] pc:size-[76px] pc:!rounded-[24px]"><Art name={f.art} size={40} /></span>
            <span className="min-w-0 flex-1 pc:mt-4 pc:block">
              <span className="block text-[16px] font-extrabold pc:text-[18px]">{f.title}</span>
              <span className="mt-0.5 block text-[14px] leading-snug text-mute pc:mt-1.5 pc:text-[15px] pc:leading-relaxed">{f.body}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-auto space-y-2.5 pt-10">
        <Link href="/signup" className="btn-primary min-h-14 w-full text-[16px] pc:hidden">1분 만에 시작하기</Link>
        <Link href="/login" className="btn-soft min-h-14 w-full text-[16px] pc:hidden">로그인</Link>
        <p className="pt-2 text-center text-[13px] text-mute">
          <Link href="/terms" className="underline underline-offset-2">이용약관</Link>
          {" · "}
          <Link href="/privacy" className="underline underline-offset-2">개인정보처리방침</Link>
        </p>
      </div>
    </main>
  );
}
