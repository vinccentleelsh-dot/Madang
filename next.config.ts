import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + data files that must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // 첫 DB 접속 때 실행하는 마이그레이션 SQL을 서버 함수 번들에 함께 넣습니다 (Vercel).
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
  },
  // 정원은 '관리'에서 '내 집'으로 옮겼어요. 예전 주소로 저장해 둔 링크도 열리게
  async redirects() {
    return [{ source: "/care/:page(spots|plants)/:rest*", destination: "/my/garden/:page/:rest*", permanent: false }];
  },
  // 다른 사이트가 마당을 투명하게 겹쳐 놓고 'AI 연결하기' 같은 버튼을 누르게 하지 못하도록
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
