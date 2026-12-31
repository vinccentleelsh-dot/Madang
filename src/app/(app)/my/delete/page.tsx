import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { deletionSummary } from "@/lib/deleteAccount";
import { linkedProviders } from "@/lib/socialAuth";
import { Header } from "@/components/ui";
import { DeleteForm } from "./DeleteForm";

export default async function DeleteAccountPage() {
  const user = await requireUser();
  const [s, linked] = await Promise.all([deletionSummary(user.id), linkedProviders(user.id)]);
  const c = s.counts;
  const gone: [string, number | null][] = [
    ["내 집 정보와 집 그림, 집 기록 타임라인, 할 일·점검 기록", null],
    ["구매 제품·자재 기록", c.products],
    ["집 도면", c.drawings],
    ["정원 사진 기록", c.gardenPhotos],
    ["식물 기록", c.plantLogs],
    ["이웃 게시판 글 (댓글·좋아요 포함)", c.posts],
    ["공구 나눔에 올린 공구와 대여 기록", c.tools],
    ["올린 사진", c.images],
    ["알림, 기사님용 집 정보 카드 링크, 로그인 기록", null],
  ];

  return (
    <>
      <Header title="회원 탈퇴" back="/my" />
      <main className="reveal space-y-5 p-4">
        <section className="card p-4">
          <h2 className="text-[18px] font-display font-extrabold">탈퇴하면 바로 지워져요</h2>
          <p className="mt-1 text-[14px] text-mute">되돌릴 수 없어요. 필요한 기록은 먼저 옮겨 두세요.</p>
          <ul className="mt-3 space-y-1.5 text-[14px]">
            {gone.map(([label, n]) => (
              <li key={label} className="flex gap-2">
                <span className="flex-1">· {label}</span>
                {n !== null && <span className="text-mute">{n}개</span>}
              </li>
            ))}
          </ul>
        </section>

        {s.complexes.map((x) => (
          <section key={x.id} className="card p-4 text-[14px]">
            <h3 className="font-bold">단지 · {x.name}</h3>
            {!x.open ? (
              <p className="mt-1">새 단지 신청이 함께 취소돼요.</p>
            ) : x.status !== "approved" ? (
              <p className="mt-1">가입 요청이 함께 취소돼요.</p>
            ) : x.plan.kind === "deleteComplex" ? (
              <p className="mt-1 text-warn">
                승인된 회원이 나 혼자라서 단지 공간도 함께 지워져요 (공지·안건·장부·백과 모두). 가입을 기다리는 분이 있으면 취소 알림이 가요.
              </p>
            ) : (
              <>
                <p className="mt-1">
                  단지 회원에서 빠지고, 아직 투표 중인 안건에 낸 우리 집 표는 빠져요. 이미 결정된 안건의 결과는 그대로예요. 내가 쓴
                  공지·안건·장부·백과는 단지의 공동 기록이라 작성자 이름 없이 남고, 거기 붙인 사진과 영수증도 남아요.
                </p>
                {x.plan.kind === "handover" && (
                  <p className="mt-2 text-warn">
                    지금 유일한 대표라서, 탈퇴하면 대표가 <b>{x.successorName ?? "다른 회원"}</b>님에게 넘어가요. 다른 분께 넘기려면 먼저{" "}
                    <Link href="/complex/members" className="underline">회원 관리</Link>에서 대표를 바꿔 주세요.
                  </p>
                )}
              </>
            )}
          </section>
        ))}

        {linked.length > 0 && (
          <p className="px-1 text-[13px] text-mute">
            {linked.includes("kakao") && "카카오"}
            {linked.length > 1 && "·"}
            {linked.includes("google") && "구글"} 연결 정보도 지워져요. 각 서비스의 계정 설정(연결된 앱·서비스 관리)에서도 마당 연결을 끊을 수 있어요.
          </p>
        )}

        <DeleteForm needPassword={Boolean(user.passwordHash)} />
        <p className="text-center text-[13px]">
          <Link href="/my" className="text-mute underline">그만두고 돌아가기</Link>
        </p>
      </main>
    </>
  );
}
