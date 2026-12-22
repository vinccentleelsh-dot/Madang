"use client";

import Script from "next/script";
import { useEffect, useState, useSyncExternalStore } from "react";
import { MessageCircle, Share, UsersRound } from "lucide-react";
import { MESSAGE_BUTTON } from "@/lib/kakaoMessage";
import { CopyButton } from "./CopyButton";

const SDK = "https://t1.kakaocdn.net/kakao_js_sdk/2.8.4/kakao.min.js";

type KakaoSdk = {
  init: (key: string) => void;
  isInitialized: () => boolean;
  Share: { sendDefault: (o: object) => void };
};
declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

/** 휴대폰·태블릿에서만 기기 공유 창을 씁니다. PC 공유 창은 카카오톡을 골라도 전송까지 이어지지 않을 수 있습니다. */
const canShare = () => typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
const noSubscribe = () => () => {};

const KAKAO_BTN = "btn w-full bg-[#FEE500] text-black/85 hover:brightness-[0.97]";

/** 집 정보 링크 보내기: 카카오톡 나에게 / 대화방 골라 / 링크 복사 */
export function SendCard({ url, message, memoHref, kakaoJsKey }: { url: string; message: string; memoHref: string | null; kakaoJsKey: string | null }) {
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState(false);
  const share = useSyncExternalStore(noSubscribe, canShare, () => false);

  // 카카오 화면에서 '뒤로'로 돌아오면 브라우저가 '보내는 중' 상태 그대로 되살리므로 풀어 줍니다.
  useEffect(() => {
    const reset = () => setLeaving(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  function pickRoom() {
    setError(false);
    try {
      const k = window.Kakao;
      if (!k || !kakaoJsKey) throw new Error("Kakao SDK not loaded");
      if (!k.isInitialized()) k.init(kakaoJsKey);
      k.Share.sendDefault({ objectType: "text", text: message, link: { webUrl: url, mobileWebUrl: url }, buttonTitle: MESSAGE_BUTTON });
    } catch (e) {
      console.error("[kakao] share", e);
      setError(true);
    }
  }

  return (
    <div className="space-y-2.5">
      {memoHref && (
        // 서버 경로가 카카오로 보내므로 Link가 아니라 일반 링크
        <a href={memoHref} className={KAKAO_BTN} aria-disabled={leaving} onClick={(e) => (leaving ? e.preventDefault() : setLeaving(true))}>
          <MessageCircle size={18} strokeWidth={1.8} aria-hidden />
          {leaving ? "보내는 중…" : "카카오톡 나에게 보내기"}
        </a>
      )}
      {kakaoJsKey && (
        <>
          <Script src={SDK} strategy="afterInteractive" />
          <button type="button" className={memoHref ? "btn-ghost w-full" : KAKAO_BTN} onClick={pickRoom}>
            <UsersRound size={18} strokeWidth={1.8} aria-hidden />
            카카오톡 대화방 골라 보내기
          </button>
        </>
      )}
      {error && <p role="alert" className="text-[13px] text-warn">카카오톡 창을 열지 못했어요. 새로고침한 뒤 다시 누르거나 링크를 복사해 보내 주세요.</p>}
      {share && (
        <button type="button" className="btn-ghost w-full" onClick={() => navigator.share({ url, title: "우리 집 정보" }).catch(() => {})}>
          <Share size={18} strokeWidth={1.8} aria-hidden />
          다른 앱으로 보내기
        </button>
      )}
      <CopyButton text={url} className="btn-ghost w-full" />
    </div>
  );
}
