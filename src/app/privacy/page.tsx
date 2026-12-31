import type { Metadata } from "next";
import { connection } from "next/server";
import { Header } from "@/components/ui";
import { needsApproval } from "@/lib/operator";
import { sealOn } from "@/lib/seal";

export const metadata: Metadata = { title: "개인정보처리방침 · 마당" };

const EFFECTIVE = "2026년 12월 17일";
const UPDATED = "2026년 12월 30일"; // 데이터베이스 위치를 실제대로 고침

export default async function PrivacyPage() {
  await connection(); // 문의 이메일을 Vercel 환경 변수에서 요청 때 읽음
  const locked = sealOn() && process.env.DATA_KEY_SAVED?.trim() === "yes"; // 예전 기록까지 잠근 뒤에만 잠근다고 적습니다
  const contact = process.env.CONTACT_EMAIL?.trim();

  return (
    <div className="pc:mx-auto pc:max-w-[720px] pc:pb-16">
      <Header title="개인정보처리방침" back="/" />
      <main className="reveal space-y-6 p-5 text-[15px] leading-relaxed">
        <p>
          마당(이하 &lsquo;서비스&rsquo;)은 단독주택에 사는 분들이 집 기록을 남기고 이웃과 나누도록 돕는 서비스입니다. 서비스는
          「개인정보 보호법」에 따라 이용자의 개인정보를 아래와 같이 처리합니다.
        </p>

        <Section title="1. 처리하는 개인정보">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b>이메일로 가입</b>: 이메일, 비밀번호(복원할 수 없게 암호화해 저장), 이웃에게 보일 이름
            </li>
            <li>
              <b>카카오로 가입</b>: 카카오 회원번호, 닉네임. 이용자가 동의한 경우에만 카카오계정 이메일
            </li>
            <li>
              <b>구글로 가입</b>: 구글 계정 고유 번호, 이름, 이메일
            </li>
            <li>
              <b>집 등록</b>: 집 주소, 주소로 계산한 대략적인 위치, 동네 이름, 집 형태·구조·준공연도·면적·난방 방식
            </li>
            <li>
              <b>건축물대장을 올릴 때(선택)</b>: 대장에서 읽은 건물 정보(면적·구조·지붕·층별 용도·사용승인일·변동사항 등). 올린 파일은
              저장하지 않고, 소유자 이름·주민등록번호·주소는 추출하거나 저장하지 않습니다.
            </li>
            <li>
              <b>이용하면서 직접 남기는 정보</b>: 제품·자재 기록, 사진, 할 일, 정원 기록, 이웃 글·댓글, 공구 나눔 요청과 대화, 단지
              가입 정보(세대 위치, 역할)와 단지 공지·안건·장부에 남긴 내용
            </li>
            <li>
              <b>집 도면을 보관할 때(선택)</b>: 도면 파일과 이름·종류·메모. 이용자의 브라우저에서 이용자가 정한 암호로 잠근 뒤 저장하므로,
              서비스는 파일 크기와 올린 날만 알고 내용은 볼 수 없습니다. 도면 암호와 복구 코드는 서버로 보내거나 저장하지 않습니다.
            </li>
            <li>
              <b>우리 집 그림을 만들 때(선택)</b>: 방·벽·문·가구의 위치와 이름, 나무와 꽃을 놓은 자리, 밑에 깐 도면 사진. 도면과 같은 암호로 이용자의 브라우저에서
              잠근 뒤 저장하므로, 서비스는 크기와 고친 날만 알고 내용은 볼 수 없습니다. &lsquo;이 기기에서 암호 없이 보기&rsquo;를 켜면 집 모형을 그
              기기의 브라우저에만 남겨 두고, 끄거나 로그아웃하면 지웁니다.
            </li>
            <li>
              <b>휴대폰·PC 알림을 켤 때(선택)</b>: 그 기기로 알림을 보내는 데 쓰는 주소와 열쇠(브라우저가 만듦), 받기로 고른 알림 갈래. 알림을
              끄거나 로그아웃하면 그 기기의 정보는 지웁니다.
            </li>
            <li>
              <b>자동으로 생기는 정보</b>: 로그인 유지용 쿠키(세션), 접속 기록
            </li>
          </ul>
          <p className="mt-2 text-[14px] text-mute">
            카카오톡 대화 가져오기는 대화 파일을 이용자의 브라우저 안에서만 읽습니다. 대화 원문은 서버로 보내거나 저장하지 않고,
            비밀번호·계좌·전화번호·이름을 가린 정리 결과 중 이용자가 고른 것만 저장합니다.
            엑셀 표로 제품을 등록할 때 파일은 브라우저 안에서 열고, 이용자가 고른 제품만 저장합니다. 서비스 양식과 모양이 다른 표를 AI로 읽을 때는 표의 내용이 Anthropic으로 전달되며, 서비스에는 표 원본을 저장하지 않습니다.
          </p>
        </Section>

        <Section title="2. 이용 목적">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>회원 가입과 로그인, 본인 확인</li>
            <li>집 기록, 계절 할 일, 날씨 알림 등 서비스 제공</li>
            <li>가까운 이웃 범위 계산과 이웃·단지 커뮤니티 운영</li>
            <li>문의 응대와 부정 이용 방지</li>
          </ul>
          <p className="mt-2">광고나 마케팅 목적으로 쓰지 않으며, 개인정보를 팔거나 제3자에게 제공하지 않습니다.</p>
        </Section>

        <Section title="3. 이웃에게 보이는 정보">
          <p>
            이웃에게는 이름(닉네임), 동네 이름, 대략적인 거리, 이용자가 공개로 올린 글·사진, 그리고 &lsquo;이웃 제품 찾기에 보이기&rsquo;를 켜 둔 제품의 이름·모델·규격·구매처·사진만 보입니다. 제품의 가격·설치 위치·메모는 본인만 봅니다. 정확한 주소와 집 도면은 본인만 봅니다.
            {needsApproval()
              ? "새 단지를 신청하면 마당 운영자가 단지 이름과 위치, 세대 수, 신청한 분의 별명과 단지에서 맡은 역할을 보고 확인합니다. "
              : "새 단지를 등록하면 바로 열리고, 등록한 분이 단지 대표가 됩니다. "}
            주소로 단지를 찾는 이용자에게는 그 주소에 있는 단지의 이름만 보입니다.
            단지에 가입하면 같은 단지 회원에게 세대 위치(단지 배치도 포함)와 단지 안에서 남긴 내용이 보입니다. 단지 자료와 영수증 사진은 운영진이
            승인한 회원만 볼 수 있습니다. 운영진이 단지 자료를 엑셀로 올릴 때 파일은 브라우저 안에서만 읽고, 세대 목록의 이름과
            전화번호, 비밀번호 칸은 저장하지 않습니다. 기사님용 집 정보 카드는 이용자가
            링크를 만들어 보낸 경우에만, 7일 동안 링크를 가진 사람이 볼 수 있습니다.
          </p>
        </Section>

        <Section title="4. 보유 기간과 파기">
          <p>
            &lsquo;내 집&rsquo; 화면 아래의 &lsquo;회원 탈퇴&rsquo;에서 바로 탈퇴할 수 있고, 탈퇴하면 지체 없이 개인정보를 삭제합니다. 단지
            공간에 남긴 공지·안건·장부·단지 자료는 단지의 공동 기록이라 작성자 정보를 지운 채 남습니다. 다만 법령에 따라 보관해야 하는 정보는 그 기간 동안 따로 보관한 뒤
            삭제합니다. 로그인 쿠키는 60일이 지나면 만료됩니다.
          </p>
        </Section>

        <Section title="5. 처리 위탁과 외부 서비스">
          <table className="w-full text-[14px]">
            <thead className="text-left text-mute">
              <tr>
                <th className="py-1 pr-3 font-medium">받는 곳</th>
                <th className="py-1 font-medium">하는 일</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <Row who="Vercel Inc." what="웹사이트 운영(서버)" />
              <Row who="Supabase Inc." what="데이터베이스 보관 (싱가포르 리전)" />
              <Row who="카카오" what="카카오 로그인, 주소 검색, 주소 → 좌표와 지번 변환, 집 정보 링크를 카카오톡으로 보내기(버튼을 누를 때만)" />
              <Row who="Google LLC" what="구글 로그인" />
              <Row who="Anthropic, PBC" what="이용자가 AI 읽기를 고른 파일의 내용 읽기 (건축물대장 사진·PDF, AI로 읽는 엑셀 표의 내용)" />
              <Row who="국토교통부 (브이월드, 건축물대장)" what="단지 운영진이 주소로 배치도를 만들 때, 고른 땅의 지번으로 땅 모양과 건물 정보 조회. 내 집에서 건축물대장을 불러올 때, 집 주소의 지번으로 건물 정보 조회(소유자 정보는 받지 않음). 단지 회원이 배치도를 볼 때 배경 지도 불러오기. 땅 모양과 배경 지도는 이용자의 브라우저에서 브이월드에 바로 요청합니다" />
              <Row who="Google, Apple, Mozilla, Microsoft" what="알림을 켠 기기로 알림 전달 (쓰는 브라우저를 만든 회사 한 곳). 알림 내용은 그 기기만 읽을 수 있게 암호화해 보냅니다" />
              <Row who="기상청, Open-Meteo" what="날씨 조회 (대략적인 위치만 전달)" />
            </tbody>
          </table>
          <p className="mt-2 text-[14px] text-mute">
            Vercel과 Supabase는 해외 법인으로, 서비스 운영에 필요한 범위에서 위 정보를 처리합니다.
          </p>
          <p className="mt-2 text-[14px] text-mute">
            Anthropic은 미국 법인입니다. 이용자가 파일을 올려 읽기를 누를 때에만 그 내용이 암호화된 통신으로 미국에 전송되며, 내용을 읽는
            데만 쓰입니다. 전송된 내용은 Anthropic의 정책에 따라 보통 30일 안에 삭제됩니다(법령이나 이용 정책 위반 확인에 필요하면 더 보관될 수
            있습니다). 원하지 않으면 파일을 올리지 않고 직접 입력할 수 있습니다.
          </p>
        </Section>

        <Section title="6. 이용자의 권리">
          <p>
            이용자는 언제든 자신의 개인정보를 보거나 고치거나 지우도록 요청할 수 있고, 처리 정지와 탈퇴를 요청할 수 있습니다. 대부분은
            앱의 &lsquo;내 집&rsquo;과 각 기록 화면에서 직접 고치거나 지울 수 있고, 그 밖의 요청은 아래 문의처로 보내 주세요. 카카오·구글
            연결은 각 서비스의 계정 설정에서도 끊을 수 있습니다.
          </p>
        </Section>

        <Section title="7. 안전하게 지키는 방법">
          <p>
            비밀번호는 복원할 수 없게 암호화해 저장하고, 모든 통신은 HTTPS로 암호화합니다.{" "}
            {locked &&
              "집 주소, 이메일, 제품 가격과 메모, 사진, 단지 계좌처럼 본인이나 단지 안에서만 보는 정보는 데이터베이스 밖에 따로 둔 열쇠로 암호화해, 데이터베이스만 유출되면 읽을 수 없습니다. 집 위치 좌표는 약 1km 단위로만 저장하고, 단지 배치도의 위치는 배치도와 함께 암호화합니다. "}
            사진은 본인과 볼 권한이 있는 이웃·단지 회원만 열 수 있습니다. 로그인 쿠키는 브라우저 스크립트가 읽을 수 없게 설정하고,
            데이터베이스 접근은 운영자로 제한합니다. 집 도면은 이용자의 브라우저에서 이용자가 정한 암호로 잠가, 서비스도 열 수
            없습니다.
          </p>
        </Section>

        <Section title="8. 개인정보 보호책임자와 문의">
          <p>
            서비스 운영자 · 문의:{" "}
            {contact ? (
              <a href={`mailto:${contact}`} className="font-semibold text-ink underline">
                {contact}
              </a>
            ) : (
              <span className="text-mute">문의 이메일을 준비하고 있어요</span>
            )}
          </p>
          <p className="mt-2 text-[14px] text-mute">
            개인정보 침해 신고·상담은 개인정보침해신고센터(privacy.kisa.or.kr, 국번 없이 118)에도 할 수 있습니다.
          </p>
        </Section>

        <Section title="9. 바뀌는 경우">
          <p>이 방침이 바뀌면 시행 7일 전부터 서비스 안에서 알립니다.</p>
          <p className="mt-2 text-mute">시행일: {EFFECTIVE} · 고친 날: {UPDATED}</p>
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

function Row({ who, what }: { who: string; what: string }) {
  return (
    <tr>
      <td className="py-1.5 pr-3 align-top font-medium">{who}</td>
      <td className="py-1.5">{what}</td>
    </tr>
  );
}
