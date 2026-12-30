import { revokeToken } from "@/lib/aiConnect";

/** 앱이 연결을 끊겠다고 알릴 때 (RFC 7009). 모르는 출입증이어도 성공으로 답합니다. */
export async function POST(req: Request) {
  const token = new URLSearchParams((await req.text()).slice(0, 10_000)).get("token");
  if (token) await revokeToken(token);
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
}
