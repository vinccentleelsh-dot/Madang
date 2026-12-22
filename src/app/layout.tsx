import type { Metadata, Viewport } from "next";
import { Noto_Serif_KR } from "next/font/google";
import "./globals.css";
import { PageTransition } from "@/components/PageTransition";

// 큰 제목용 명조. 한글은 글자 묶음별로 나뉘어 있어 쓰는 묶음만 받아요.
const serif = Noto_Serif_KR({ weight: ["500", "600", "700"], variable: "--font-serif-kr", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "마당 · 단독주택 생활 기록",
  description: "산 제품·자재 기록, 계절 할 일, 동네 이웃과 공구 나눔까지. 단독주택에 사는 사람을 위한 집 관리 서비스.",
  applicationName: "마당",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#F5F3EE",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={serif.variable}>
      <head>
        {/* Pretendard: 쓰는 글자 묶음만 그때그때 받아요 (public/fonts/pretendard) */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link rel="stylesheet" href="/fonts/pretendard/pretendardvariable-dynamic-subset.css" />
      </head>
      <body className="min-h-dvh antialiased">
        <div className="app-shell mx-auto min-h-dvh max-w-[480px] sm:shadow-[0_0_0_1px_var(--color-line)] pc:max-w-none pc:shadow-none">
          <PageTransition>{children}</PageTransition>
        </div>
      </body>
    </html>
  );
}
