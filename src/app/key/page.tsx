import type { Metadata } from "next";
import { Header } from "@/components/ui";
import { KeyMaker } from "./KeyMaker";

export const metadata: Metadata = { title: "잠금 열쇠 만들기 · 마당", robots: { index: false, follow: false } };

/** 운영자용: DATA_KEY로 쓸 열쇠를 브라우저 안에서 만듭니다. 어디로도 보내지 않습니다. */
export default function KeyPage() {
  return (
    <div className="pc:mx-auto pc:max-w-[560px]">
      <Header title="잠금 열쇠 만들기" back="/" />
      <main className="reveal space-y-5 p-5 text-[15px] leading-relaxed">
        <p>서비스 운영자가 데이터베이스를 잠글 때 쓰는 열쇠예요. 열쇠는 이 화면 안에서만 만들어지고, 서버로 보내거나 저장하지 않아요.</p>
        <KeyMaker />
      </main>
    </div>
  );
}
