import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { readWithAi } from "@/lib/ai";
import { MAX_SCAN_TEXT, SCAN_SYSTEM, scanSchema } from "@/lib/productScan";

export const maxDuration = 300;

/** 표 한 조각을 AI로 읽습니다. 서버 액션은 하나씩 차례로 실행돼서, 여러 조각을 함께 읽으려고 라우트로 둡니다. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ ok: false, reason: "error", message: "로그인이 필요해요" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = body?.text;
  if (typeof text !== "string" || !text || text.length > MAX_SCAN_TEXT) {
    return NextResponse.json({ ok: false, reason: "error", message: "표를 읽지 못했어요" }, { status: 400 });
  }
  // 표를 옮겨 적는 일이라 깊이 생각할 필요가 적어요
  return NextResponse.json(await readWithAi({ userId: user.id, kind: "sheet", system: SCAN_SYSTEM, content: [{ type: "text", text }], schema: scanSchema, effort: "low" }));
}
