import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "마당집사 · 단독주택 생활 기록",
  description: "산 제품·자재 기록, 계절 할 일, 동네 이웃과 공구 나눔까지. 단독주택에 사는 사람을 위한 집 관리 서비스.",
  applicationName: "마당집사",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#2F6B4F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh antialiased">
        <div className="mx-auto min-h-dvh max-w-[480px] bg-paper sm:border-x sm:border-line">{children}</div>
      </body>
    </html>
  );
}
