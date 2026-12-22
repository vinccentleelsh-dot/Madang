import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Header } from "@/components/ui";

export const metadata: Metadata = { title: "서비스 이용약관 · 마당" };

const EFFECTIVE = "2026년 12월 17일";

export default async function TermsPage() {
  await connection(); // 문의 이메일을 Vercel 환경 변수에서 요청 때 읽음
  const contact = process.env.CONTACT_EMAIL?.trim();

  return (
    <div className="pc:mx-auto pc:max-w-[720px] pc:pb-16">
      <Header title="서비스 이용약관" back="/" />
      <main className="reveal space-y-6 p-5 text-[15px] leading-relaxed">
        <Section title="제1조 (목적)">
          <p>
            이 약관은 마당(이하 &lsquo;서비스&rsquo;)을 이용하는 데 필요한 운영자와 이용자의 권리·의무와 책임을 정합니다. 서비스는
            단독주택에 사는 분들이 집 기록을 남기고, 집 관리 정보를 받고, 이웃·단지와 소통하도록 돕는 웹 서비스입니다.
          </p>
        </Section>

        <Section title="제2조 (가입과 계정)">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>이메일, 카카오 계정, 구글 계정으로 가입할 수 있습니다. 가입하면 이 약관과 개인정보처리방침에 동의한 것으로 봅니다.</li>
            <li>만 14세 미만은 가입할 수 없습니다.</li>
            <li>계정은 본인만 써야 하며, 비밀번호와 연결한 카카오·구글 계정은 이용자가 관리합니다.</li>
            <li>다른 사람의 정보로 가입하거나 이름을 사칭하면 안 됩니다.</li>
          </ul>
        </Section>

        <Section title="제3조 (서비스 내용)">
          <p>
            서비스는 제품·자재 기록, 계절 할 일과 날씨 알림, 정원 기록, 이웃 글과 공구 나눔, 단지 공지·안건·장부, 기사님용 집 정보
            카드 등을 제공합니다. 서비스는 무료로 제공되며, 기능은 더 나은 서비스를 위해 바뀌거나 추가·중단될 수 있습니다. 중요한
            변경은 서비스 안에서 미리 알립니다.
          </p>
        </Section>

        <Section title="제4조 (이용자가 올린 내용)">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>이용자가 올린 글·사진·기록의 권리는 이용자에게 있습니다.</li>
            <li>운영자는 서비스를 보여 주고 운영하는 데 필요한 범위에서만 그 내용을 저장하고 표시합니다.</li>
            <li>
              이웃·단지에 공개한 내용은 다른 이용자가 볼 수 있습니다. 다른 사람의 개인정보(전화번호, 계좌, 주소 등)나 사진을 올릴
              때는 그 사람의 동의를 받아야 합니다.
            </li>
          </ul>
        </Section>

        <Section title="제5조 (하지 말아야 할 일)">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>법령을 어기거나 다른 사람의 권리·명예를 해치는 글</li>
            <li>욕설, 혐오, 따돌림, 성적인 내용</li>
            <li>허락받지 않은 광고, 같은 글 반복 게시, 영업 목적의 연락처 수집</li>
            <li>서비스를 해킹하거나 자동화 도구로 과도하게 접속해 운영을 방해하는 행위</li>
          </ul>
          <p className="mt-2">
            이런 내용은 알리지 않고 가릴 수 있고, 반복되면 이용을 제한하거나 계정을 정지할 수 있습니다. 단지 공간에서는 그 단지
            운영진도 가입 승인과 글 관리를 할 수 있습니다.
          </p>
        </Section>

        <Section title="제6조 (이웃 간 거래와 공구 나눔)">
          <p>
            공구 나눔, 업체 소개, 단지 안건·장부는 이용자끼리 정보를 나누는 기능입니다. 서비스는 돈을 보내거나 보관하지 않으며,
            이용자 사이의 대여·거래·공사 계약의 당사자가 아닙니다. 빌린 물건의 분실·파손, 업체와의 분쟁은 당사자끼리 해결해야
            합니다. 다만 운영자는 분쟁 해결에 필요한 범위에서 기록 확인 등을 도울 수 있습니다.
          </p>
        </Section>

        <Section title="제7조 (정보의 정확성과 책임)">
          <p>
            계절 할 일, 날씨 알림, 식물 관리 일정, 단지 백과 등은 참고용 정보입니다. 실제 공사·수리·안전 판단은 전문가와 상의해
            주세요. 운영자는 고의나 중대한 과실이 없는 한 이 정보를 따라 생긴 손해, 천재지변·외부 서비스 장애로 인한 서비스 중단에
            대해 책임지지 않습니다.
          </p>
        </Section>

        <Section title="제8조 (탈퇴)">
          <p>
            이용자는 언제든 탈퇴를 요청할 수 있습니다. 탈퇴하면 개인정보는{" "}
            <Link href="/privacy" className="font-semibold text-moss-700 underline">
              개인정보처리방침
            </Link>
            에 따라 삭제됩니다.
          </p>
        </Section>

        <Section title="제9조 (약관 변경과 문의)">
          <p>
            약관이 바뀌면 시행 7일 전부터 서비스 안에서 알립니다. 이 약관은 대한민국 법을 따릅니다. 문의:{" "}
            {contact ? (
              <a href={`mailto:${contact}`} className="font-semibold text-moss-700 underline">
                {contact}
              </a>
            ) : (
              <span className="text-mute">문의 이메일을 준비하고 있어요</span>
            )}
          </p>
          <p className="mt-2 text-mute">시행일: {EFFECTIVE}</p>
        </Section>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[17px] font-bold">{title}</h2>
      {children}
    </section>
  );
}
