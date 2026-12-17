import type { Provider } from "@/lib/oauth";

/** 구글·카카오 버튼. 서버 경로(/auth/...)로 바로 이동하므로 일반 링크를 씁니다. */
export function SocialButtons({ providers, verb = "시작하기" }: { providers: Provider[]; verb?: string }) {
  if (providers.length === 0) return null;
  return (
    <div className="space-y-2.5">
      {providers.includes("kakao") && (
        // 서버 경로가 외부 로그인 화면으로 보내므로 Link(클라이언트 이동)가 아니라 일반 링크
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a
          href="/auth/kakao"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FEE500] text-[15px] font-semibold text-black/85"
        >
          <KakaoSymbol />
          카카오로 {verb}
        </a>
      )}
      {providers.includes("google") && (
        // 서버 경로가 외부 로그인 화면으로 보내므로 Link(클라이언트 이동)가 아니라 일반 링크
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a
          href="/auth/google"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white text-[15px] font-semibold text-ink"
        >
          <GoogleLogo />
          구글로 {verb}
        </a>
      )}
    </div>
  );
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-[13px] text-mute">
      <span className="h-px flex-1 bg-line" />
      또는 이메일로
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

function KakaoSymbol() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path
        fill="#000"
        d="M12 3C6.48 3 2 6.48 2 10.78c0 2.79 1.88 5.24 4.7 6.62-.2.74-.75 2.7-.86 3.12-.13.52.19.51.4.37.17-.11 2.66-1.8 3.74-2.53.66.1 1.33.15 2.02.15 5.52 0 10-3.48 10-7.73S17.52 3 12 3z"
      />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
